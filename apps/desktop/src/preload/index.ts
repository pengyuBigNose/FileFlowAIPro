import { contextBridge, ipcRenderer } from 'electron'
import type { Result, RuntimeInfo } from '@fileflow/protocol'
import type { DesktopAPI } from '../shared/desktop_api'
import { IPC_CHANNELS } from '../shared/channels'

/**
 * Renderer 可访问的 Desktop API。
 */
const desktopAPI: DesktopAPI = {
  apiVersion: 1,

  app: {
    getRuntimeInfo(): Promise<Result<RuntimeInfo>> {
      return ipcRenderer.invoke(IPC_CHANNELS.APP.GET_RUNTIME_INFO) as Promise<Result<RuntimeInfo>>
    }
  }
}

/**
 * 将受限 API 暴露给 Renderer。
 */
contextBridge.exposeInMainWorld('fileflow', desktopAPI)
