import { z } from 'zod'
import { createResultSchema } from './common.js'

export const LanguagePreferenceSchema = z.enum(['system', 'zh-CN', 'en-US'])
export type LanguagePreference = z.infer<typeof LanguagePreferenceSchema>
export const ThemeModeSchema = z.enum(['system', 'light', 'dark'])
export type ThemeMode = z.infer<typeof ThemeModeSchema>
export const AppSettingsSchema = z.strictObject({
  language: LanguagePreferenceSchema,
  theme: ThemeModeSchema
})

export type AppSettings = z.infer<typeof AppSettingsSchema>

export const DEFAULT_SETTINGS: Readonly<AppSettings> = {
  language: 'system',
  theme: 'system'
}

export const SettingsSnapshotSchema = z.strictObject({
  preferences: AppSettingsSchema,

  resolvedLanguage: z.enum(['zh-CN', 'en-US'])
})

export type SettingsSnapshot = z.infer<typeof SettingsSnapshotSchema>
export const SettingsGetRequestSchema = z.tuple([])
export const SettingsUpdateRequestSchema = z.tuple([AppSettingsSchema])
export const SettingsResultSchema = createResultSchema(SettingsSnapshotSchema)
