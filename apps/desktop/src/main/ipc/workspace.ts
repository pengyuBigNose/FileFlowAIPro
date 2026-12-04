import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { CoreError } from '@fileflow/core'
import {
  ErrorCode,
  WorkspaceRequestSchema,
  WorkspaceRecentRequestSchema,
  WorkspaceSelectionResultSchema,
  WorkspaceSnapshotResultSchema,
  type WorkspaceSnapshot,
  type WorkspaceSelection
} from '@fileflow/protocol'
import { translateNative } from '@fileflow/i18n'

import { IPC_CHANNELS } from '../../shared/channels'
import { getSettingsSnapshot } from '../settings/settings_service'
import { getStorage } from '../storage'
import { createIpcHandler } from './handler'
import { isTrustedSender } from './security'

let selecting = false

/**
 * 通过原生目录选择器建立或恢复授权。
 *
 * recentId 仅用于确定目录选择器的初始位置。
 */
async function selectDirectory(
  event: IpcMainInvokeEvent,
  recentId?: string
): Promise<WorkspaceSelection> {
  if (selecting) {
    throw new CoreError(ErrorCode.CONFLICT, 'A directory selection is already in progress')
  }
  const owner = BrowserWindow.fromWebContents(event.sender)
  if (!owner || owner.isDestroyed()) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace window is unavailable')
  }
  const manager = getStorage().workspace
  const previous = recentId ? manager.getSavedWorkspace(recentId) : manager.getSnapshot().workspace
  if (recentId && !previous) {
    throw new CoreError(ErrorCode.NOT_FOUND, 'Workspace record does not exist')
  }
  selecting = true
  try {
    const language = getSettingsSnapshot().resolvedLanguage
    const result = await dialog.showOpenDialog(owner, {
      title: translateNative(language, 'selectDirectory'),
      buttonLabel: translateNative(language, 'selectButton'),
      properties: ['openDirectory'],
      defaultPath: previous?.rootPath
    })
    const canCommit = (): boolean => {
      return !owner.isDestroyed() && isTrustedSender(event)
    }
    if (!canCommit()) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace request is no longer trusted')
    }
    if (result.canceled) {
      return {
        selected: false,
        snapshot: manager.getSnapshot()
      }
    }
    const selectedPath = result.filePaths[0]
    if (!selectedPath) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'No directory was selected')
    }
    await manager.openDirectory(selectedPath, canCommit)
    const storage = getStorage()
    // 新的工作空间授权建立后，使旧授权对应的扫描任务失效。
    storage.scanManager.invalidateStale()
    storage.catalogService.invalidateStale() // 清除缓存索引
    return {
      selected: true,
      snapshot: manager.getSnapshot()
    }
  } finally {
    selecting = false
  }
}

export function registerWorkspaceHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.SELECT_DIRECTORY,
    createIpcHandler<[], WorkspaceSelection>(
      WorkspaceRequestSchema,
      WorkspaceSelectionResultSchema,
      selectDirectory
    )
  )
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.OPEN_RECENT,
    createIpcHandler<[string], WorkspaceSelection>(
      WorkspaceRecentRequestSchema,
      WorkspaceSelectionResultSchema,
      selectDirectory
    )
  )
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.GET_CURRENT,
    createIpcHandler<[], WorkspaceSnapshot>(
      WorkspaceRequestSchema,
      WorkspaceSnapshotResultSchema,
      (): WorkspaceSnapshot => getStorage().workspace.getSnapshot()
    )
  )
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.CLOSE,
    createIpcHandler<[], WorkspaceSnapshot>(
      WorkspaceRequestSchema,
      WorkspaceSnapshotResultSchema,
      (): WorkspaceSnapshot => {
        if (selecting) {
          throw new CoreError(ErrorCode.CONFLICT, 'A directory selection is in progress')
        }
        const storage = getStorage()
        const manager = storage.workspace
        try {
          manager.close()
        } finally {
          storage.scanManager.invalidateStale()
          storage.catalogService.invalidateStale()
        }
        return manager.getSnapshot()
      }
    )
  )
}
