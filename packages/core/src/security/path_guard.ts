import { dirname, join } from 'node:path'
import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import type { WorkspaceManager } from '../workspace/workspace_manager.js'
import { inspectWorkspaceRoot } from '../workspace/directory_validator.js'
import type { DirectoryGrant } from './permission_registry.js'
import { parseRelativePath, isPathWithinRoot, resolveWorkspacePath } from './path_policy.js'
import { getFileIdentity, sameFileIdentity, type FileIdentity } from './filesystem_identity.js'
import { inspectEntry, lstatOrNull } from './filesystem_inspector.js'
import { profileAsync } from '../observability/performance_profiler.js'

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

type AuthorizationSource = Pick<WorkspaceManager, 'getAuthorization'>

/**
 * FileFlow 文件系统路径安全检查器。
 */
export class PathGuard {
  constructor(
    private readonly authorization: AuthorizationSource,
    private readonly protectedRoots: readonly string[] = []
  ) {}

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

    // 7. 异步检查结束后重新确认授权。
    this.assertGrantCurrent(grant)

    return Object.freeze({
      workspaceId,
      relativePath,
      absolutePath,
      intent,
      exists: !creating,
      identity: verificationIdentity,
      grant
    })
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
