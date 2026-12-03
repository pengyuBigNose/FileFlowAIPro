'目录路径安全校验'

import { isAbsolute, relative, resolve, sep } from 'node:path'
import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'

const MAX_PATH_LENGTH = 4096
const MAX_SEGMENT_LENGTH = 255
const MAX_PATH_DEPTH = 128

/**
 * Windows 保留设备名称。
 *
 * 包括带扩展名的设备名称，例如 CON.txt。
 */
const RESERVED_DEVICE_NAME = /^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[0-9¹²³]|LPT[0-9¹²³])$/i

/**
 * Windows 非法文件名字符、控制字符及 ADS 分隔符。
 */
const INVALID_SEGMENT_CHARS = /[<>:"|?*\u0000-\u001f]/

/**
 * 验证单个路径组件。
 */
function validateSegment(segment: string): void {
  if (!segment || segment === '.' || segment === '..') {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid path segment')
  }

  if (segment.length > MAX_SEGMENT_LENGTH) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Path segment is too long')
  }

  if (INVALID_SEGMENT_CHARS.test(segment)) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Path contains unsupported characters')
  }

  if (/[. ]$/.test(segment)) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Trailing periods or spaces are not allowed')
  }

  const deviceBase = segment.split('.')[0]?.trimEnd()

  if (deviceBase && RESERVED_DEVICE_NAME.test(deviceBase)) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Reserved device names are not allowed')
  }
}

/**
 * 解析工作空间相对路径。
 *
 * "." 仅在明确允许访问根目录时使用。
 */
export function parseRelativePath(input: string, allowRoot = false): string[] {
  if (typeof input !== 'string' || input.length === 0 || input.length > MAX_PATH_LENGTH) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid relative path')
  }

  if (allowRoot && input === '.') {
    return []
  }

  // 同时拒绝 POSIX、Windows、UNC 以及设备路径。
  if (/^[\\/]/.test(input) || /^[a-zA-Z]:/.test(input) || isAbsolute(input)) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Absolute paths are not allowed')
  }

  const segments = input.split(/[\\/]/)

  if (segments.length > MAX_PATH_DEPTH) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Path nesting is too deep')
  }

  for (const segment of segments) {
    validateSegment(segment)
  }

  return segments
}

/**
 * 检查候选路径是否位于授权根目录内。
 *
 * 这只是词法边界检查，不能代替真实文件系统检查。
 */
export function isPathWithinRoot(rootPath: string, targetPath: string): boolean {
  if (!isAbsolute(rootPath) || !isAbsolute(targetPath)) {
    return false
  }

  const difference = relative(rootPath, targetPath)

  return (
    difference === '' ||
    (difference !== '..' && !difference.startsWith(`..${sep}`) && !isAbsolute(difference))
  )
}

/**
 * 从已校验的相对路径构造绝对路径。
 */
export function resolveWorkspacePath(
  rootPath: string,
  relativePath: string,
  allowRoot = false
): string {
  if (!isAbsolute(rootPath)) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Workspace root must be absolute')
  }

  const segments = parseRelativePath(relativePath, allowRoot)

  const candidate = resolve(rootPath, ...segments)

  if (!isPathWithinRoot(rootPath, candidate)) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Path escapes the workspace boundary')
  }

  return candidate
}
