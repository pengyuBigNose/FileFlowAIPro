'这个模块将底层 Electron IPC 调用集中封装起来。'

import type { Result, WorkspaceSnapshot, WorkspaceSelection } from '@fileflow/protocol'

type WorkspaceAPI = Window['fileflow']['workspace']

/**
 * 统一处理 Workspace IPC 通信异常。
 */
async function invoke<T>(request: (api: WorkspaceAPI) => Promise<Result<T>>): Promise<Result<T>> {
  try {
    const api = window.fileflow?.workspace

    if (!api) {
      return {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Workspace IPC bridge is unavailable'
        }
      }
    }

    return await request(api)
  } catch {
    return {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Workspace IPC request failed'
      }
    }
  }
}

export function selectDirectory(): Promise<Result<WorkspaceSelection>> {
  return invoke((api) => api.selectDirectory())
}

export function openRecentWorkspace(id: string): Promise<Result<WorkspaceSelection>> {
  return invoke((api) => api.openRecent(id))
}

export function getCurrentWorkspace(): Promise<Result<WorkspaceSnapshot>> {
  return invoke((api) => api.getCurrent())
}

export function closeWorkspace(): Promise<Result<WorkspaceSnapshot>> {
  return invoke((api) => api.close())
}
