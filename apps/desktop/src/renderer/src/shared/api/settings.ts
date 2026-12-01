import type { AppSettings, Result, SettingsSnapshot } from '@fileflow/protocol'

type SettingsAPI = Window['fileflow']['settings']

async function invoke<T>(request: (api: SettingsAPI) => Promise<Result<T>>): Promise<Result<T>> {
  try {
    const api = window.fileflow?.settings

    if (!api) {
      return {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Settings IPC bridge is unavailable'
        }
      }
    }

    return await request(api)
  } catch {
    return {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Settings request failed'
      }
    }
  }
}

export function getSettings(): Promise<Result<SettingsSnapshot>> {
  return invoke((api) => api.get())
}

export function updateSettings(preferences: AppSettings): Promise<Result<SettingsSnapshot>> {
  return invoke((api) => api.update(preferences))
}
