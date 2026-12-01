import { app, nativeTheme, Menu } from 'electron'
import { join } from 'node:path'
import {
  AppSettingsSchema,
  DEFAULT_SETTINGS,
  type AppSettings,
  type SettingsSnapshot
} from '@fileflow/protocol'
import { DEFAULT_LANGUAGE, resolveLanguage, translateNative } from '@fileflow/i18n'
// import { SettingsStorage } from './settings_storage'
import { readLegacySettings } from './settings_storage'

import { getStorage } from '../storage'

let snapshot: SettingsSnapshot = {
  preferences: { ...DEFAULT_SETTINGS },
  resolvedLanguage: DEFAULT_LANGUAGE
}

function createSnapshot(preferences: AppSettings): SettingsSnapshot {
  return {
    preferences: { ...preferences },
    resolvedLanguage: resolveLanguage(preferences.language, app.getPreferredSystemLanguages())
  }
}

/**
 * 同步 Electron 原生主题和应用菜单。
 */
function applyNativeSettings(settings: SettingsSnapshot): void {
  nativeTheme.themeSource = settings.preferences.theme
  const language = settings.resolvedLanguage
  const menu = Menu.buildFromTemplate([
    {
      label: translateNative(language, 'file'),
      submenu: [
        {
          label: translateNative(language, 'quit'),
          role: 'quit'
        }
      ]
    },
    {
      label: translateNative(language, 'edit'),
      submenu: [
        {
          label: translateNative(language, 'cut'),
          role: 'cut'
        },
        {
          label: translateNative(language, 'copy'),
          role: 'copy'
        },
        {
          label: translateNative(language, 'paste'),
          role: 'paste'
        },
        {
          label: translateNative(language, 'selectAll'),
          role: 'selectAll'
        }
      ]
    },
    {
      label: translateNative(language, 'view'),

      submenu: app.isPackaged
        ? []
        : [
            {
              label: translateNative(language, 'reload'),
              role: 'reload'
            },
            {
              label: translateNative(language, 'developerTools'),
              role: 'toggleDevTools'
            }
          ]
    }
  ])

  Menu.setApplicationMenu(menu)
}

export function initializeSettings(): void {
  const repository = getStorage().settings
  const legacyPath = join(app.getPath('userData'), 'settings.json')
  const preferences = repository.getOrInitialize(() => readLegacySettings(legacyPath))
  snapshot = createSnapshot(preferences)
  applyNativeSettings(snapshot)
}

export function getSettingsSnapshot(): SettingsSnapshot {
  return {
    preferences: { ...snapshot.preferences },
    resolvedLanguage: snapshot.resolvedLanguage
  }
}

export function updateSettings(preferences: AppSettings): SettingsSnapshot {
  const validated = AppSettingsSchema.parse(preferences)
  const next = createSnapshot(validated)
  // 先保存，写入失败时不提交新的内存状态。
  getStorage().settings.save(validated)
  snapshot = next
  applyNativeSettings(snapshot)
  return getSettingsSnapshot()
}
