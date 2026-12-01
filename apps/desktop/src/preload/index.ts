import { contextBridge, ipcRenderer } from 'electron'
import type {
  Result,
  RuntimeInfo,
  WorkspaceSelection,
  WorkspaceSnapshot,
  AppSettings,
  SettingsSnapshot
} from '@fileflow/protocol'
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
  },

  workspace: {
    selectDirectory(): Promise<Result<WorkspaceSelection>> {
      return ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.SELECT_DIRECTORY) as Promise<
        Result<WorkspaceSelection>
      >
    },
    openRecent(id: string): Promise<Result<WorkspaceSelection>> {
      return ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.OPEN_RECENT, id) as Promise<
        Result<WorkspaceSelection>
      >
    },
    getCurrent(): Promise<Result<WorkspaceSnapshot>> {
      return ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.GET_CURRENT) as Promise<
        Result<WorkspaceSnapshot>
      >
    },
    close(): Promise<Result<WorkspaceSnapshot>> {
      return ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.CLOSE) as Promise<Result<WorkspaceSnapshot>>
    }
  },

  settings: {
    get(): Promise<Result<SettingsSnapshot>> {
      return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS.GET) as Promise<Result<SettingsSnapshot>>
    },
    update(preferences: AppSettings): Promise<Result<SettingsSnapshot>> {
      return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS.UPDATE, preferences) as Promise<
        Result<SettingsSnapshot>
      >
    }
  }
}

/**
 * 将受限 API 暴露给 Renderer。
 */
contextBridge.exposeInMainWorld('fileflow', desktopAPI)
