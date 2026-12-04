import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import { parseRelativePath } from '../security/path_policy.js'

/**
 * 校验文件系统枚举得到的原始名称。
 *
 * 防止将 POSIX 文件名中的反斜杠
 * 错误解释为目录分隔符。
 */
export function validateEntryName(name: string): void {
  if (/[\\/\uFFFD]/.test(name)) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Unsupported directory entry name')
  }
  const segments = parseRelativePath(name)
  if (segments.length !== 1 || segments[0] !== name) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid directory entry name')
  }
}

/**
 * 构造统一使用正斜杠的工作空间相对路径。
 */
export function buildChildPath(parent: string, name: string): string {
  validateEntryName(name)
  return parent === '.' ? name : `${parent}/${name}`
}
