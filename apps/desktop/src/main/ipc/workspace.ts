import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { CoreError, WorkspaceManager } from '@fileflow/core'
import {
  ErrorCode,
  WorkspaceRequestSchema,
  WorkspaceResultSchema,
  WorkspaceCloseResultSchema,
  type Workspace
} from '@fileflow/protocol'
import { translateNative } from '@fileflow/i18n'

import { IPC_CHANNELS } from '../../shared/channels'
import { createIpcHandler } from './handler'
import { isTrustedSender } from './security'
import { getSettingsSnapshot } from '../settings/settings_service'

/**
 * 当前 Main Process 唯一的 Workspace Manager。
 */
const workspaceManager = new WorkspaceManager()

let selecting = false

/**
 * 通过原生目录选择器建立工作空间。
 */
async function selectDirectory(event: IpcMainInvokeEvent): Promise<Workspace | null> {
  if (selecting) {
    throw new CoreError(ErrorCode.CONFLICT, 'A directory selection is already in progress')
  }

  const owner = BrowserWindow.fromWebContents(event.sender)

  if (!owner || owner.isDestroyed()) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace window is unavailable')
  }

  selecting = true

  try {
    const current = workspaceManager.getCurrent()
    const language = getSettingsSnapshot().resolvedLanguage

    const result = await dialog.showOpenDialog(owner, {
      title: translateNative(language, 'selectDirectory'),
      buttonLabel: translateNative(language, 'selectButton'),
      properties: ['openDirectory'],
      defaultPath: current?.rootPath
    })

    // 用户取消选择，不修改已有工作空间。
    if (result.canceled) {
      return null
    }

    // 对话框关闭后重新确认请求来源。
    if (owner.isDestroyed() || !isTrustedSender(event)) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace request is no longer trusted')
    }

    const selectedPath = result.filePaths[0]

    if (!selectedPath) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'No directory was selected')
    }

    return await workspaceManager.openDirectory(selectedPath)
  } finally {
    selecting = false
  }
}

/**
 * 注册 Workspace 领域的全部 IPC Handler。
 */
export function registerWorkspaceHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.SELECT_DIRECTORY,

    createIpcHandler<[], Workspace | null>(
      WorkspaceRequestSchema,
      WorkspaceResultSchema,
      selectDirectory
    )
  )

  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.GET_CURRENT,

    createIpcHandler<[], Workspace | null>(
      WorkspaceRequestSchema,
      WorkspaceResultSchema,

      (): Workspace | null => workspaceManager.getCurrent()
    )
  )

  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.CLOSE,

    createIpcHandler<[], null>(
      WorkspaceRequestSchema,
      WorkspaceCloseResultSchema,

      (): null => {
        if (selecting) {
          throw new CoreError(ErrorCode.CONFLICT, 'A directory selection is in progress')
        }

        return workspaceManager.close()
      }
    )
  )
}
