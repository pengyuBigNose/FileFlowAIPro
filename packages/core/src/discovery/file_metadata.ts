import {
  ErrorCode,
  FileEntrySchema,
  type FileEntry,
  type FileKind,
  type FileMetadata
} from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import type { CheckedPath, PathGuard, VerifiedMetadata } from '../security/path_guard.js'
import { parseRelativePath } from '../security/path_policy.js'
import { classifyFile, getFileExtension, isHiddenName } from './file_classifier.js'
import type { DirectoryGrant } from '../security/permission_registry.js'
import { profileAsync } from '../observability/performance_profiler.js'
import { assertFilesystemScopeActive } from '../concurrency/filesystem_scope.js'

/**
 * 将 BigInt 文件大小转换为安全的 JS number。
 */
function normalizeFileSize(size: bigint): number {
  if (size < 0n || size > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'File size exceeds the supported range')
  }
  return Number(size)
}

/**
 * 提取文件与目录的公共元数据。
 */
function extractMetadata(name: string, metadata: VerifiedMetadata): FileMetadata {
  const modifiedAt = new Date(metadata.modifiedAtMs)
  if (!Number.isFinite(modifiedAt.getTime())) {
    throw new CoreError(ErrorCode.INTERNAL_ERROR, 'Invalid file modification time')
  }
  const createdAt =
    metadata.createdAtMs === null ? null : new Date(metadata.createdAtMs).toISOString()
  return {
    createdAt,
    modifiedAt: modifiedAt.toISOString(),
    hidden: isHiddenName(name)
  }
}

/**
 * 文件元数据读取器。
 *
 * 只读取文件系统元数据，不读取文件内容。
 */
export class FileMetadataReader {
  constructor(private readonly pathGuard: PathGuard) {}

  async read(
    workspaceId: string,
    relativePath: string,
    kind: FileKind,
    expectedGrant?: DirectoryGrant
  ): Promise<FileEntry> {
    return profileAsync('metadata.read', () =>
      this.readInternal(workspaceId, relativePath, kind, expectedGrant)
    )
  }

  /**
   * 读取一个经过授权的文件或目录。
   *
   * 工作空间根目录不属于普通 FileEntry，
   * 因此这里不允许使用 "."。
   */
  async readInternal(
    workspaceId: string,
    relativePath: string,
    kind: FileKind,
    expectedGrant?: DirectoryGrant
  ): Promise<FileEntry> {
    if (kind !== 'file' && kind !== 'directory') {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Unsupported file entry kind')
    }

    // 统一将路径转换为协议使用的正斜杠格式。
    const segments = parseRelativePath(relativePath)
    const normalizedPath = segments.join('/')
    const name = segments.at(-1)
    if (!name) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'File name is required')
    }

    // 1. 检查文件访问授权与安全边界。
    const checked = await this.pathGuard.check(
      workspaceId,
      normalizedPath,
      kind === 'file' ? 'read-file' : 'list-directory',
      expectedGrant
    )

    // 2. 保留完整路径复检及身份比较，复用复检最后一次
    // inspectEntry 的结果。不返回第一次 check 时的旧快照。
    const metadata = await this.pathGuard.revalidateWithMetadata(checked)

    // 3. 确认授权在最后一次异步操作结束后仍然有效。
    this.pathGuard.assertAuthorization(checked.grant)

    if (metadata.kind !== kind) {
      throw new CoreError(ErrorCode.CONFLICT, 'File entry type has changed')
    }
    return this.buildEntry(workspaceId, normalizedPath, name, kind, metadata)
  }

  /** Metadata-only batch. A parent validation failure rejects the entire batch. */
  async readDirectoryBatch(
    parent: CheckedPath,
    candidates: readonly { name: string; kind: FileKind | null }[],
    signal?: AbortSignal
  ): Promise<PromiseSettledResult<FileEntry>[]> {
    const batch = candidates.map(({ name, kind }) => ({ name, kind }))
    const results = await this.pathGuard.readDirectoryBatchMetadata(parent, batch, signal)
    const prefix = parseRelativePath(parent.relativePath, true)
    const entries = results.map((result, index): PromiseSettledResult<FileEntry> => {
      if (result.status === 'rejected') return result
      const candidate = batch[index]!
      try {
        const value = this.buildEntry(
          parent.workspaceId,
          [...prefix, candidate.name].join('/'),
          candidate.name,
          result.value.kind,
          result.value
        )
        return { status: 'fulfilled', value }
      } catch (reason) {
        return { status: 'rejected', reason }
      }
    })
    assertFilesystemScopeActive()
    this.pathGuard.assertAuthorization(parent.grant)
    if (signal?.aborted) throw new CoreError(ErrorCode.CANCELLED, 'Directory context was cancelled')
    return entries
  }

  private buildEntry(
    workspaceId: string,
    normalizedPath: string,
    name: string,
    kind: FileKind,
    metadata: VerifiedMetadata
  ): FileEntry {
    // 4. 构造业务层元数据。
    const common = {
      workspaceId,
      relativePath: normalizedPath,
      name,
      ...extractMetadata(name, metadata)
    }

    const entry: FileEntry =
      kind === 'directory'
        ? {
            ...common,
            kind: 'directory',
            category: 'directory',
            extension: '',
            size: null
          }
        : {
            ...common,
            kind: 'file',
            category: classifyFile(name),
            extension: getFileExtension(name),
            size: normalizeFileSize(metadata.size)
          }

    // 5. 校验公共数据契约。
    const result = FileEntrySchema.safeParse(entry)

    if (!result.success) {
      throw new CoreError(ErrorCode.INTERNAL_ERROR, 'Invalid file metadata result')
    }

    return result.data
  }
}
