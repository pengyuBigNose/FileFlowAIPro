import type { BigIntStats } from 'node:fs'
import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import { profileAsync } from '../observability/performance_profiler.js'
import { inspectEntry } from './filesystem_inspector.js'
import { getFileIdentity, sameFileIdentity } from './filesystem_identity.js'
import type { CheckedPath, VerifiedMetadata } from './path_guard.js'

/**
 * Directory Context 内部子项元数据检查。
 *
 * 路径策略及批次边界由调用者负责。
 * 不允许用于文件内容读取或写入。
 */
export async function inspectContextChild(
  parent: CheckedPath,
  absolutePath: string,
  kind: 'file' | 'directory',
  assertActive: () => void
): Promise<VerifiedMetadata> {
  return profileAsync('directory.context.child', async () => {
    /**
     * 检查直接父目录仍然是此前验证的对象。
     */
    async function inspectParent(): Promise<void> {
      assertActive()

      const metadata = await inspectEntry(parent.absolutePath)

      assertActive()

      if (
        !metadata.isDirectory() ||
        !sameFileIdentity(getFileIdentity(metadata), parent.identity)
      ) {
        throw new CoreError(ErrorCode.CONFLICT, 'Directory context parent has changed')
      }
    }

    /**
     * 检查子项设备及类型。
     */
    function checkChild(metadata: BigIntStats): void {
      if (getFileIdentity(metadata).dev !== parent.grant.identity.dev) {
        throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Cross-device paths are not allowed')
      }

      if (kind === 'file' ? !metadata.isFile() : !metadata.isDirectory()) {
        throw new CoreError(ErrorCode.CONFLICT, 'File entry type has changed')
      }
    }

    // 1. 检查直接父目录。
    await inspectParent()

    assertActive()

    // 2. 第一次检查子项。
    const before = await inspectEntry(absolutePath)

    assertActive()

    checkChild(before)

    // 3. 再次检查子项。
    const after = await inspectEntry(absolutePath)

    assertActive()

    checkChild(after)

    if (!sameFileIdentity(getFileIdentity(before), getFileIdentity(after))) {
      throw new CoreError(ErrorCode.CONFLICT, 'Context child identity has changed')
    }

    // 4. 再次确认直接父目录身份。
    await inspectParent()

    assertActive()

    // 5. 返回最终元数据快照。
    const birthtimeMs = after.birthtime.getTime()

    return Object.freeze({
      kind,

      size: after.size,

      modifiedAtMs: after.mtime.getTime(),

      createdAtMs: after.birthtimeMs > 0n && Number.isFinite(birthtimeMs) ? birthtimeMs : null
    })
  })
}
