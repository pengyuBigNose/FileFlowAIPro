import { ipcMain } from 'electron'

import {
  SettingsGetRequestSchema,
  SettingsUpdateRequestSchema,
  SettingsResultSchema,
  type AppSettings,
  type SettingsSnapshot
} from '@fileflow/protocol'

import { IPC_CHANNELS } from '../../shared/channels'
import { createIpcHandler } from './handler'

import {
  initializeSettings,
  getSettingsSnapshot,
  updateSettings
} from '../settings/settings_service'

export function registerSettingsHandlers(): void {
  initializeSettings()

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS.GET,

    createIpcHandler<[], SettingsSnapshot>(
      SettingsGetRequestSchema,
      SettingsResultSchema,
      getSettingsSnapshot
    )
  )

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS.UPDATE,

    createIpcHandler<[AppSettings], SettingsSnapshot>(
      SettingsUpdateRequestSchema,
      SettingsResultSchema,

      (_event, preferences): SettingsSnapshot => {
        return updateSettings(preferences)
      }
    )
  )
}
