import { create } from 'zustand'

import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type AppError,
  type SettingsSnapshot
} from '@fileflow/protocol'

import { DEFAULT_LANGUAGE } from '@fileflow/i18n'

import * as settingsAPI from '../../shared/api/settings'

import { initI18n } from '../../i18n'

interface SettingsStore {
  snapshot: SettingsSnapshot

  busy: boolean

  error: AppError | null

  load: () => Promise<void>

  save: (preferences: AppSettings) => Promise<void>

  reset: () => Promise<void>
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  snapshot: {
    preferences: { ...DEFAULT_SETTINGS },

    resolvedLanguage: DEFAULT_LANGUAGE
  },

  busy: false,

  error: null,

  load: async (): Promise<void> => {
    if (get().busy) {
      return
    }

    set({
      busy: true,
      error: null
    })

    try {
      const result = await settingsAPI.getSettings()

      if (result.success) {
        await initI18n(result.data.resolvedLanguage)

        set({
          snapshot: result.data
        })
      } else {
        await initI18n(get().snapshot.resolvedLanguage)

        set({
          error: result.error
        })
      }
    } finally {
      set({
        busy: false
      })
    }
  },

  save: async (preferences: AppSettings): Promise<void> => {
    if (get().busy) {
      return
    }

    set({
      busy: true,
      error: null
    })

    try {
      const result = await settingsAPI.updateSettings(preferences)

      if (!result.success) {
        set({
          error: result.error
        })

        return
      }

      await initI18n(result.data.resolvedLanguage)

      set({
        snapshot: result.data
      })
    } catch {
      set({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to apply settings'
        }
      })
    } finally {
      set({
        busy: false
      })
    }
  },

  reset: async (): Promise<void> => {
    await get().save({
      ...DEFAULT_SETTINGS
    })
  }
}))
