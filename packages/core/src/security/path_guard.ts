import { dirname, join } from 'node:path'
import type { BigIntStats } from 'node:fs'
import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import type { WorkspaceManager } from '../workspace/workspace_manager.js'
import { inspectWorkspaceRoot } from '../workspace/directory_validator.js'
import type { DirectoryGrant } from './permission_registry.js'
import { verifyGrantedRootForDiscovery } from './root_identity_guard.js'
import { parseRelativePath, isPathWithinRoot, resolveWorkspacePath } from './path_policy.js'
import { getFileIdentity, sameFileIdentity, type FileIdentity } from './filesystem_identity.js'
import { inspectEntry, lstatOrNull } from './filesystem_inspector.js'
import { runDirectoryContextBatch } from './directory_context.js'
import { inspectContextChild } from './child_entry_guard.js'
import { profileAsync } from '../observability/performance_profiler.js'
import { assertFilesystemScopeActive } from '../concurrency/filesystem_scope.js'

export type PathIntent = 'read-file' | 'list-directory' | 'create-preview'

/**
 * 已完成安全检查的路径信息。
 *
 * 只在 Core 和受信任宿主内部使用，
 * 禁止作为 Renderer IPC 响应直接返回。
 */
export interface CheckedPath {
  readonly workspaceId: string
  readonly relativePath: string
  readonly absolutePath: string
  readonly intent: PathIntent
  readonly exists: boolean
  /**
   * 已存在对象的身份；
   * 对于 create-preview，则是父目录的身份。
   */
  readonly identity: FileIdentity
  readonly grant: DirectoryGrant
}

/**
 * 当前次安全检查的元数据快照。
 * 不包含可变的 BigIntStats / Date 对象，不是长期可信凭证。
 */
export interface VerifiedMetadata {
  readonly kind: 'file' | 'directory'
  readonly size: bigint
  readonly modifiedAtMs: number
  readonly createdAtMs: number | null
}

type AuthorizationSource = Pick<WorkspaceManager, 'getAuthorization'>

export type RootValidationMode = 'strict' | 'discovery-metadata' | 'directory-context'

/**
 * FileFlow 文件系统路径安全检查器。
 */
export class PathGuard {
  // 以本实例签发的 CheckedPath 为键；不按字符串路径缓存。
  // CheckedPath 不再被引用时，快照可以被 GC 回收。
  private readonly metadataByCheck = new WeakMap<CheckedPath, BigIntStats>()

  constructor(
    private readonly authorization: AuthorizationSource,
    private readonly protectedRoots: readonly string[] = [],
    private readonly rootValidation: RootValidationMode = 'strict'
  ) {
    if (
      rootValidation !== 'strict' &&
      rootValidation !== 'discovery-metadata' &&
      rootValidation !== 'directory-context'
    ) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Unsupported root validation mode')
    }
  }

  /**
   * 捕获当前会话的授权对象。
   *
   * 扫描任务创建时同步调用，
   * 整个任务始终绑定该对象。
   */
  captureAuthorization(workspaceId: string): DirectoryGrant {
    return this.authorization.getAuthorization(workspaceId)
  }

  /**
   * 防止访问 FileFlow 自己的数据库、
   * 设置及其他受保护目录。
   */
  private assertNotProtected(path: string): void {
    for (const protectedRoot of this.protectedRoots) {
      if (isPathWithinRoot(protectedRoot, path)) {
        throw new CoreError(
          ErrorCode.PERMISSION_DENIED,
          'Access to protected application data is denied'
        )
      }
    }
  }

  async check(
    workspaceId: string,
    relativePath: string,
    intent: PathIntent,
    expectedGrant?: DirectoryGrant
  ): Promise<CheckedPath> {
    return profileAsync('path.check', () =>
      this.checkInternal(workspaceId, relativePath, intent, expectedGrant)
    )
  }

  async revalidate(checked: CheckedPath): Promise<CheckedPath> {
    return profileAsync('path.revalidate', () => this.revalidateInternal(checked))
  }

  /**
   * 执行原有完整复检，并返回此次复检产生的最终元数据。
   * 不提供按路径缓存或直接读取旧快照的公共入口。
   */
  async revalidateWithMetadata(checked: CheckedPath): Promise<VerifiedMetadata> {
    this.assertGrantCurrent(checked.grant)

    if (!checked.exists || checked.intent === 'create-preview') {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Expected an existing checked entry')
    }

    if (!this.metadataByCheck.has(checked)) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Path was not validated by this guard')
    }

    const latest = await this.revalidate(checked)
    this.assertGrantCurrent(latest.grant)

    const metadata = this.metadataByCheck.get(latest)
    if (!metadata) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Path was not validated by this guard')
    }

    const birthtimeMs = metadata.birthtime.getTime()

    return Object.freeze({
      kind: metadata.isDirectory() ? 'directory' : 'file',
      size: metadata.size,
      modifiedAtMs: metadata.mtime.getTime(),
      createdAtMs: metadata.birthtimeMs > 0n && Number.isFinite(birthtimeMs) ? birthtimeMs : null
    })
  }

  /** Explicitly opt in to metadata-only batch discovery. */
  usesDirectoryContext(): boolean {
    return this.rootValidation === 'directory-context'
  }

  async readDirectoryBatchMetadata(
    parent: CheckedPath,
    candidates: readonly { name: string; kind: 'file' | 'directory' | null }[],
    signal?: AbortSignal
  ): Promise<PromiseSettledResult<VerifiedMetadata>[]> {
    if (!this.usesDirectoryContext()) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Directory context mode is not enabled')
    }
    const assertActive = (): void => {
      assertFilesystemScopeActive()
      if (signal?.aborted) {
        throw new CoreError(ErrorCode.CANCELLED, 'Directory context was cancelled')
      }
      this.assertGrantCurrent(parent.grant)
    }
    assertActive()
    if (!this.metadataByCheck.has(parent) || !parent.exists || parent.intent !== 'list-directory') {
      throw new CoreError(
        ErrorCode.PERMISSION_DENIED,
        'Expected a checked directory from this guard'
      )
    }
    if (candidates.length < 1 || candidates.length > 16) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid directory context batch size')
    }
    const batch = candidates.map(({ name, kind }) => ({ name, kind }))
    const segments = parseRelativePath(parent.relativePath, true)
    return runDirectoryContextBatch(
      batch,
      assertActive,
      () => this.revalidate(parent),
      async (candidate) => {
        if (candidate.kind !== 'file' && candidate.kind !== 'directory') {
          throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Unsupported directory entry type')
        }
        const childSegments = parseRelativePath(candidate.name)
        if (childSegments.length !== 1) {
          throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Expected a direct child name')
        }
        const relativePath = [...segments, candidate.name].join('/')
        const absolutePath = resolveWorkspacePath(parent.grant.rootPath, relativePath)
        if (dirname(absolutePath) !== parent.absolutePath) {
          throw new CoreError(
            ErrorCode.PERMISSION_DENIED,
            'Child path escapes the directory context'
          )
        }
        this.assertNotProtected(absolutePath)
        assertActive()
        return inspectContextChild(parent, absolutePath, candidate.kind, assertActive)
      }
    )
  }

  /**
   * 确认当前请求所属的授权仍然有效。
   */
  private assertGrantCurrent(grant: DirectoryGrant): void {
    const current = this.authorization.getAuthorization(grant.workspaceId)
    if (current !== grant) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace authorization has changed')
    }
  }

  assertAuthorization(grant: DirectoryGrant): void {
    this.assertGrantCurrent(grant)
  }

  /**
   * 重新验证工作空间根目录。
   */
  private async verifyRoot(grant: DirectoryGrant): Promise<void> {
    if (this.rootValidation !== 'strict') {
      await verifyGrantedRootForDiscovery(grant, () => this.assertGrantCurrent(grant))
      return
    }
    const root = await inspectWorkspaceRoot(grant.rootPath)
    if (root.rootPath !== grant.rootPath || !sameFileIdentity(root.identity, grant.identity)) {
      throw new CoreError(ErrorCode.CONFLICT, 'Workspace root identity has changed')
    }
  }

  /**
   * 检查目标是否仍在根目录所在的设备上。
   */
  private assertSameDevice(grant: DirectoryGrant, identity: FileIdentity): void {
    if (identity.dev !== grant.identity.dev) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Cross-device paths are not allowed')
    }
  }

  /**
   * 执行完整路径检查。
   */
  private async checkInternal(
    workspaceId: string,
    relativePath: string,
    intent: PathIntent,
    expectedGrant?: DirectoryGrant
  ): Promise<CheckedPath> {
    // 1. 优先检查授权，未授权时不访问目标文件。
    const grant = this.authorization.getAuthorization(workspaceId)
    if (expectedGrant !== undefined && grant !== expectedGrant) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace authorization has changed')
    }
    if (intent !== 'read-file' && intent !== 'list-directory' && intent !== 'create-preview') {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Unsupported path intent')
    }
    // This experimental guard is reserved for metadata discovery, not execution.
    if (this.rootValidation !== 'strict' && intent === 'create-preview') {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Discovery guard cannot authorize creation')
    }
    const allowRoot = intent === 'list-directory'

    // 2. 校验路径格式。
    const segments = parseRelativePath(relativePath, allowRoot)
    const absolutePath = resolveWorkspacePath(grant.rootPath, relativePath, allowRoot)
    this.assertNotProtected(grant.rootPath)
    this.assertNotProtected(absolutePath)

    // 3. 验证当前工作空间根目录。
    await this.verifyRoot(grant)
    this.assertGrantCurrent(grant)
    let currentPath = grant.rootPath
    let identity = grant.identity
    const creating = intent === 'create-preview'

    // 4. 逐级检查每一个现有路径组件。
    for (let index = 0; index < segments.length; index++) {
      const segment = segments[index]!
      const isLast = index === segments.length - 1
      const candidate = join(currentPath, segment)
      if (!isPathWithinRoot(grant.rootPath, candidate)) {
        throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Path escapes the workspace boundary')
      }
      this.assertNotProtected(candidate)
      this.assertGrantCurrent(grant)
      // 创建预检：目标必须不存在。
      if (creating && isLast) {
        const existing = await lstatOrNull(candidate)
        if (existing !== null) {
          throw new CoreError(ErrorCode.ALREADY_EXISTS, 'Destination already exists')
        }
        currentPath = candidate
        // identity 保留为父目录身份。
        break
      }

      const metadata = await inspectEntry(candidate)
      const entryIdentity = getFileIdentity(metadata)
      this.assertSameDevice(grant, entryIdentity)
      if (!isLast && !metadata.isDirectory()) {
        throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Intermediate path must be a directory')
      }
      if (isLast && intent === 'read-file' && !metadata.isFile()) {
        throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Expected a regular file')
      }
      if (isLast && intent === 'list-directory' && !metadata.isDirectory()) {
        throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Expected a directory')
      }

      currentPath = candidate
      identity = entryIdentity
    }

    // 5. 再次验证根目录。
    await this.verifyRoot(grant)

    // 6. 再次验证最终对象或创建目标的父目录。
    const verificationPath = creating ? dirname(absolutePath) : absolutePath
    this.assertNotProtected(verificationPath)
    const verificationMetadata = await inspectEntry(verificationPath)
    const verificationIdentity = getFileIdentity(verificationMetadata)
    this.assertSameDevice(grant, verificationIdentity)
    if (!sameFileIdentity(identity, verificationIdentity)) {
      throw new CoreError(ErrorCode.CONFLICT, 'Target identity has changed')
    }

    if (creating) {
      if (!verificationMetadata.isDirectory()) {
        throw new CoreError(ErrorCode.CONFLICT, 'Destination parent has changed')
      }

      if ((await lstatOrNull(absolutePath)) !== null) {
        throw new CoreError(ErrorCode.ALREADY_EXISTS, 'Destination already exists')
      }
    }

    // 确保最终快照仍然与本次读取意图匹配。
    if (
      (intent === 'read-file' && !verificationMetadata.isFile()) ||
      (intent === 'list-directory' && !verificationMetadata.isDirectory())
    ) {
      throw new CoreError(ErrorCode.CONFLICT, 'Target type has changed')
    }

    // 7. 异步检查结束后重新确认授权。
    this.assertGrantCurrent(grant)

    const checked: CheckedPath = Object.freeze({
      workspaceId,
      relativePath,
      absolutePath,
      intent,
      exists: !creating,
      identity: verificationIdentity,
      grant
    })

    if (!creating) {
      this.metadataByCheck.set(checked, verificationMetadata)
    }

    return checked
  }

  /**
   * 在后续实际执行操作之前，
   * 对已检查的路径重新进行完整检查。
   */
  async revalidateInternal(checked: CheckedPath): Promise<CheckedPath> {
    this.assertGrantCurrent(checked.grant)
    const latest = await this.check(
      checked.workspaceId,
      checked.relativePath,
      checked.intent,
      checked.grant
    )

    if (
      latest.grant !== checked.grant ||
      latest.absolutePath !== checked.absolutePath ||
      !sameFileIdentity(latest.identity, checked.identity)
    ) {
      throw new CoreError(ErrorCode.CONFLICT, 'Previously validated path has changed')
    }

    return latest
  }
}
