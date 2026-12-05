import type { BigIntStats } from 'node:fs'

import {
  ErrorCode,
  FileEntrySchema,
  type FileEntry,
  type FileKind,
  type FileMetadata
} from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import type { PathGuard } from '../security/path_guard.js'
import { parseRelativePath } from '../security/path_policy.js'
import { inspectEntry } from '../security/filesystem_inspector.js'
import { getFileIdentity, sameFileIdentity } from '../security/filesystem_identity.js'
import { classifyFile, getFileExtension, isHiddenName } from './file_classifier.js'
import type { DirectoryGrant } from '../security/permission_registry.js'
import { profileAsync } from '../observability/performance_profiler.js'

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
function extractMetadata(name: string, metadata: BigIntStats): FileMetadata {
  const modifiedAt = metadata.mtime

  if (!Number.isFinite(modifiedAt.getTime())) {
    throw new CoreError(ErrorCode.INTERNAL_ERROR, 'Invalid file modification time')
  }

  const birthtime = metadata.birthtime

  const createdAt =
    metadata.birthtimeMs > 0n && Number.isFinite(birthtime.getTime())
      ? birthtime.toISOString()
      : null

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

    // 2. 读取真实文件系统元数据。
    const metadata = await inspectEntry(checked.absolutePath)

    // 3. 检查元数据是否来自原来的文件对象。
    const identity = getFileIdentity(metadata)

    if (!sameFileIdentity(checked.identity, identity)) {
      throw new CoreError(ErrorCode.CONFLICT, 'File identity changed during metadata extraction')
    }

    if (
      (kind === 'file' && !metadata.isFile()) ||
      (kind === 'directory' && !metadata.isDirectory())
    ) {
      throw new CoreError(ErrorCode.CONFLICT, 'File entry type has changed')
    }

    // 4. 再次检查路径与会话授权。
    const verified = await this.pathGuard.revalidate(checked)

    if (!sameFileIdentity(verified.identity, identity)) {
      throw new CoreError(ErrorCode.CONFLICT, 'File identity changed during revalidation')
    }

    // 5. 构造业务层元数据。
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

    // 6. 校验公共数据契约。
    const result = FileEntrySchema.safeParse(entry)

    if (!result.success) {
      throw new CoreError(ErrorCode.INTERNAL_ERROR, 'Invalid file metadata result')
    }

    return result.data
  }
}
