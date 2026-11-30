'前端统一 API 客户端'

import type { Result, RuntimeInfo } from '@fileflow/protocol'

/**
 * 获取 Core 运行时信息。
 */
export async function getRuntimeInfo(): Promise<Result<RuntimeInfo>> {
  const appAPI = window.fileflow?.app

  if (!appAPI) {
    return {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Desktop IPC bridge is unavailable'
      }
    }
  }

  return appAPI.getRuntimeInfo()
}
