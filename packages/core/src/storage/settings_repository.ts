import { AppSettingsSchema, type AppSettings } from '@fileflow/protocol'

import type { DatabaseManager } from './database.js'

const PREFERENCES_KEY = 'preferences'

export class SettingsRepository {
  constructor(private readonly database: DatabaseManager) {}

  /**
   * 查询已持久化的应用设置。
   */
  get(): AppSettings | null {
    const row = this.database.connection
      .prepare(
        `
        SELECT value
        FROM app_settings
        WHERE key = ?
      `
      )
      .get(PREFERENCES_KEY)

    if (!row) {
      return null
    }

    if (typeof row.value !== 'string') {
      throw new Error('Invalid stored application settings')
    }

    return AppSettingsSchema.parse(JSON.parse(row.value))
  }

  /**
   * 更新应用设置。
   */
  save(settings: AppSettings): void {
    const validated = AppSettingsSchema.parse(settings)

    this.database.connection
      .prepare(
        `
        INSERT INTO app_settings (
          key,
          value
        )
        VALUES (?, ?)

        ON CONFLICT(key)
        DO UPDATE SET
          value = excluded.value
      `
      )
      .run(PREFERENCES_KEY, JSON.stringify(validated))
  }

  /**
   * 首次启动时导入旧设置。
   *
   * 如果 SQLite 中已有设置，则不再读取 JSON。
   */
  getOrInitialize(readInitialSettings: () => AppSettings): AppSettings {
    return this.database.transaction(() => {
      const existing = this.get()

      if (existing) {
        return existing
      }

      const initial = AppSettingsSchema.parse(readInitialSettings())

      this.save(initial)

      return initial
    })
  }
}
