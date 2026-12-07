'这一层负责实际访问文件系统元数据，统一处理目录、符号链接、硬链接和异常情况。'

import { lstat, realpath } from 'node:fs/promises'
import type { BigIntStats } from 'node:fs'
import { join, parse, sep } from 'node:path'
import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import { getFileIdentity, sameFileIdentity } from './filesystem_identity.js'
import { profileAsync } from '../observability/performance_profiler.js'

/**
 * 将文件系统异常转换为标准 CoreError。
 */
export function normalizeFilesystemError(error: unknown): never {
  if (error instanceof CoreError) {
    throw error
  }
  const code = (error as NodeJS.ErrnoException | null)?.code
  switch (code) {
    case 'ENOENT':
      throw new CoreError(ErrorCode.NOT_FOUND, 'Filesystem entry does not exist')
    case 'ENOTDIR':
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Path component is not a directory')
    case 'EACCES':
    case 'EPERM':
    case 'ELOOP':
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Filesystem access is denied')
    default:
      throw error
  }
}

/**
 * 查询文件元数据。
 *
 * 只把 ENOENT 识别为不存在，
 * 权限不足等错误不会被当成空路径。
 */
export async function lstatOrNull(path: string): Promise<BigIntStats | null> {
  try {
    return await profileAsync('filesystem.lstat', () => lstat(path, { bigint: true }))
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code

    if (code === 'ENOENT') {
      return null
    }

    return normalizeFilesystemError(error)
  }
}

/**
 * 检查一个已存在的对象。
 */
export async function inspectEntry(path: string): Promise<BigIntStats> {
  try {
    // const before = await lstat(path, {
    //   bigint: true
    // })
    const before = await profileAsync('filesystem.lstat', () => lstat(path, { bigint: true }))

    if (before.isSymbolicLink()) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Symbolic links are not allowed')
    }

    // 拒绝设备、管道、Socket 等特殊对象。
    if (!before.isDirectory() && !before.isFile()) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Unsupported filesystem entry type')
    }

    // 保守策略：不允许具有多个硬链接的文件。
    if (before.isFile() && before.nlink !== 1n) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Hard-linked files are not allowed')
    }

    const canonicalPath = await profileAsync('filesystem.realpath', () => realpath(path))

    // 要求使用规范化后的实际路径名称。
    if (canonicalPath !== path) {
      throw new CoreError(
        ErrorCode.PERMISSION_DENIED,
        'Filesystem path resolves to a different location'
      )
    }

    // 再次采集元数据，检查验证期间的对象变化。
    const after = await profileAsync('filesystem.lstat', () => lstat(path, { bigint: true }))

    if (
      after.isSymbolicLink() ||
      before.isDirectory() !== after.isDirectory() ||
      before.isFile() !== after.isFile() ||
      (after.isFile() && after.nlink !== 1n) ||
      !sameFileIdentity(getFileIdentity(before), getFileIdentity(after))
    ) {
      throw new CoreError(ErrorCode.CONFLICT, 'Filesystem entry changed during validation')
    }

    return after
  } catch (error) {
    return normalizeFilesystemError(error)
  }
}

/**
 * 检查一个绝对目录路径的所有祖先目录。
 *
 * 用于防止仅检查工作空间根目录，
 * 却遗漏其父级目录中的符号链接。
 */
export async function inspectDirectoryChain(absolutePath: string): Promise<BigIntStats> {
  const root = parse(absolutePath).root

  if (!root) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Directory path must be absolute')
  }

  try {
    let current = root
    let metadata = await profileAsync('filesystem.lstat', () => lstat(current, { bigint: true }))
    if (metadata.isSymbolicLink() || !metadata.isDirectory()) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Invalid filesystem root')
    }
    const segments = absolutePath.slice(root.length).split(sep).filter(Boolean)
    for (const segment of segments) {
      current = join(current, segment)
      metadata = await profileAsync('filesystem.lstat', () => lstat(current, { bigint: true }))
      if (metadata.isSymbolicLink()) {
        throw new CoreError(
          ErrorCode.PERMISSION_DENIED,
          'Linked directory ancestors are not allowed'
        )
      }
      if (!metadata.isDirectory()) {
        throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Path component is not a directory')
      }
    }
    return metadata
  } catch (error) {
    return normalizeFilesystemError(error)
  }
}
