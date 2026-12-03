'文件系统身份校验'

import type { BigIntStats } from 'node:fs'
import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'

export interface FileIdentity {
  readonly dev: bigint

  readonly ino: bigint
}

/**
 * 从文件系统元数据提取对象身份。
 */
export function getFileIdentity(metadata: BigIntStats): FileIdentity {
  if (metadata.ino <= 0n || metadata.dev < 0n) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Filesystem identity is unavailable')
  }

  return Object.freeze({
    dev: metadata.dev,

    ino: metadata.ino
  })
}

/**
 * 比较两个文件系统对象的身份。
 */
export function sameFileIdentity(first: FileIdentity, second: FileIdentity): boolean {
  return first.dev === second.dev && first.ino === second.ino
}
