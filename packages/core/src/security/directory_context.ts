import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'

import { profileAsync } from '../observability/performance_profiler.js'

/**
 * 单个有界目录批次。
 *
 * 不是长期授权凭证，也不是路径缓存。
 */
export async function runDirectoryContextBatch<T, R>(
  candidates: readonly T[],

  assertActive: () => void,

  revalidateParent: () => Promise<unknown>,

  readChild: (candidate: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  return profileAsync('directory.context.batch', async () => {
    assertActive()
    if (candidates.length < 1 || candidates.length > 16) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid directory context batch size')
    }

    // 1. 批次开始前完整复检父目录。
    await revalidateParent()

    assertActive()

    // 2. 有界并发读取子项。
    const results = await Promise.allSettled(
      candidates.map(async (candidate) => {
        assertActive()

        const result = await readChild(candidate)

        assertActive()

        return result
      })
    )

    // 3. 等待所有在途任务结束，
    // 再处理取消或授权撤销。
    assertActive()

    // 4. 批次结束后完整复检父目录。
    await revalidateParent()

    assertActive()

    // 5. 所有批次级检查通过后才能返回。
    return results
  })
}
