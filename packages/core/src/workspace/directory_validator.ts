'目录验证'

import { lstat, realpath, opendir } from 'node:fs/promises'
import { isAbsolute, resolve, parse } from 'node:path'
import { ErrorCode } from '@fileflow/protocol'
import { CoreError } from '../errors.js'

/**
 * 验证当前版本支持的工作空间路径。
 */
function validatePath(path: string): void {
  if (
    typeof path !== 'string' ||
    path.trim().length === 0 ||
    path.includes('\0') ||
    !isAbsolute(path)
  ) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'An absolute directory path is required')
  }

  // Windows 下暂不接受 UNC、设备路径或无盘符路径。
  if (process.platform === 'win32' && !/^[a-zA-Z]:[\\/]/.test(path)) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Only drive-letter paths are supported')
  }

  const normalizedPath = resolve(path)

  // 避免直接将整个磁盘作为工作空间。
  if (normalizedPath === parse(normalizedPath).root) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Filesystem roots are not allowed')
  }
}

/**
 * 将文件系统异常转换为 Core 业务异常。
 */
function normalizeDirectoryError(error: unknown): never {
  if (error instanceof CoreError) {
    throw error
  }

  const code = (error as NodeJS.ErrnoException | null)?.code

  switch (code) {
    case 'ENOENT':
      throw new CoreError(ErrorCode.NOT_FOUND, 'Directory does not exist')

    case 'ENOTDIR':
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'The selected path is not a directory')

    case 'EACCES':
    case 'EPERM':
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Directory access is denied')

    default:
      throw error
  }
}

/**
 * 验证用户选择的目录，并返回规范化真实路径。
 */
export async function validateDirectory(path: string): Promise<string> {
  validatePath(path)

  try {
    const normalizedPath = resolve(path)

    const metadata = await lstat(normalizedPath)

    if (metadata.isSymbolicLink()) {
      throw new CoreError(
        ErrorCode.PERMISSION_DENIED,
        'Symbolic links are not allowed as workspace roots'
      )
    }

    if (!metadata.isDirectory()) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'The selected path is not a directory')
    }

    const canonicalPath = await realpath(normalizedPath)

    validatePath(canonicalPath)

    // 尝试实际打开目录，而不只是判断路径是否存在。
    const directory = await opendir(canonicalPath)

    await directory.close()

    return canonicalPath
  } catch (error) {
    return normalizeDirectoryError(error)
  }
}
