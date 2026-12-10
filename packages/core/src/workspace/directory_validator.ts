'目录验证'

import { realpath } from 'node:fs/promises'
import { isAbsolute, resolve, parse } from 'node:path'
import { ErrorCode } from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import { parseRelativePath } from '../security/path_policy.js'
import {
  getFileIdentity,
  sameFileIdentity,
  type FileIdentity
} from '../security/filesystem_identity.js'
import {
  inspectDirectoryChain,
  inspectEntry,
  normalizeFilesystemError
} from '../security/filesystem_inspector.js'
import { profileAsync } from '../observability/performance_profiler.js'
import { runFilesystemIO, openBudgetedDirectory } from '../concurrency/filesystem_io.js'

export interface ValidatedDirectory {
  readonly rootPath: string
  readonly identity: FileIdentity
}

/**
 * 验证工作空间根目录的输入格式。
 */
export function validateRootPath(path: string): string {
  if (
    typeof path !== 'string' ||
    path.trim().length === 0 ||
    path.includes('\0') ||
    !isAbsolute(path)
  ) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'An absolute directory path is required')
  }

  // Windows 暂时仅支持普通盘符绝对路径。
  if (process.platform === 'win32' && !/^[a-zA-Z]:[\\/]/.test(path)) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Only drive-letter paths are supported')
  }
  if (process.platform !== 'win32' && path.includes('\\')) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Unsupported directory path')
  }

  const root = parse(path).root
  const remainder = path.slice(root.length).replace(/[\\/]$/, '')
  if (!remainder) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Filesystem roots are not allowed')
  }

  // 在 resolve 之前拒绝危险路径组件。
  parseRelativePath(remainder)
  const normalized = resolve(path)
  if (normalized === parse(normalized).root) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Filesystem roots are not allowed')
  }

  return normalized
}

/**
 * 验证目录并采集文件系统身份。
 */
export async function inspectWorkspaceRoot(path: string): Promise<ValidatedDirectory> {
  return profileAsync('workspace.root.inspect', () => inspectWorkspaceRootInternal(path))
}

async function inspectWorkspaceRootInternal(path: string): Promise<ValidatedDirectory> {
  const normalizedPath = validateRootPath(path)
  try {
    // 检查用户选择路径的所有祖先目录。
    const originalMetadata = await profileAsync('workspace.root.chain', () =>
      inspectDirectoryChain(normalizedPath)
    )
    const canonicalPath = validateRootPath(
      await runFilesystemIO('filesystem.realpath', () => realpath(normalizedPath))
    )
    // 再检查规范化路径上的目录链。
    const canonicalMetadata = await profileAsync('workspace.root.chain', () =>
      inspectDirectoryChain(canonicalPath)
    )
    const identity = getFileIdentity(canonicalMetadata)
    if (!sameFileIdentity(getFileIdentity(originalMetadata), identity)) {
      throw new CoreError(ErrorCode.CONFLICT, 'Directory identity changed during validation')
    }

    // 验证目录是否能够实际打开。
    const directory = await openBudgetedDirectory(canonicalPath, 'validation')
    await directory.close()
    // 目录打开之后再次检查祖先及最终对象。
    await profileAsync('workspace.root.chain', () => inspectDirectoryChain(canonicalPath))
    const verified = await inspectEntry(canonicalPath)
    if (!verified.isDirectory() || !sameFileIdentity(identity, getFileIdentity(verified))) {
      throw new CoreError(ErrorCode.CONFLICT, 'Workspace root changed during validation')
    }
    return {
      rootPath: canonicalPath,
      identity
    }
  } catch (error) {
    return normalizeFilesystemError(error)
  }
}

/**
 * 保留之前的公共目录验证接口。
 *
 * Workspace restore 等现有代码可以继续调用。
 */
export async function validateDirectory(path: string): Promise<string> {
  const result = await inspectWorkspaceRoot(path)

  return result.rootPath
}
