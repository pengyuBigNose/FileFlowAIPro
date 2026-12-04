import { contextBridge, ipcRenderer } from 'electron'
import type { Result } from '@fileflow/protocol'
import type { DesktopAPI } from '../shared/desktop_api'
import { IPC_CHANNELS } from '../shared/channels'

/**
 * 仅在 Preload 内部使用的调用辅助函数。
 *
 * 不将 invoke 暴露到 window.fileflow。
 */
function invoke<T>(channel: string, ...args: unknown[]): Promise<Result<T>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<Result<T>>
}

/**
 * Renderer 可访问的 Desktop API。
 */
const desktopAPI: DesktopAPI = {
  apiVersion: 1,

  app: {
    getRuntimeInfo: () => invoke(IPC_CHANNELS.APP.GET_RUNTIME_INFO)
  },

  workspace: {
    selectDirectory: () => invoke(IPC_CHANNELS.WORKSPACE.SELECT_DIRECTORY),
    openRecent: (id) => invoke(IPC_CHANNELS.WORKSPACE.OPEN_RECENT, id),
    getCurrent: () => invoke(IPC_CHANNELS.WORKSPACE.GET_CURRENT),
    close: () => invoke(IPC_CHANNELS.WORKSPACE.CLOSE)
  },

  settings: {
    get: () => invoke(IPC_CHANNELS.SETTINGS.GET),
    update: (preferences) => invoke(IPC_CHANNELS.SETTINGS.UPDATE, preferences)
  },

  files: {
    listDirectory: (query) => invoke(IPC_CHANNELS.FILES.LIST_DIRECTORY, query)
  },

  scan: {
    start: (options) => invoke(IPC_CHANNELS.SCAN.START, options),
    getCurrent: (workspaceId) => invoke(IPC_CHANNELS.SCAN.GET_CURRENT, workspaceId),
    getSnapshot: (taskId) => invoke(IPC_CHANNELS.SCAN.GET_SNAPSHOT, taskId),
    cancel: (taskId) => invoke(IPC_CHANNELS.SCAN.CANCEL, taskId)
  },

  catalog: {
    getSummary: (workspaceId) => invoke(IPC_CHANNELS.CATALOG.GET_SUMMARY, workspaceId),
    query: (query) => invoke(IPC_CHANNELS.CATALOG.QUERY, query),
    lookup: (query) => invoke(IPC_CHANNELS.CATALOG.LOOKUP, query)
  }
}

/**
 * 将受限 API 暴露给 Renderer。
 */
contextBridge.exposeInMainWorld('fileflow', desktopAPI)
