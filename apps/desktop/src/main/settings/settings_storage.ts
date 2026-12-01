import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync } from 'node:fs'

import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'

import { AppSettingsSchema, DEFAULT_SETTINGS, type AppSettings } from '@fileflow/protocol'

export class SettingsStorage {
  constructor(private readonly filePath: string) {}

  read(): AppSettings {
    try {
      const content = readFileSync(this.filePath, 'utf8')
      const result = AppSettingsSchema.safeParse(JSON.parse(content))
      if (result.success) {
        return result.data
      }
      console.warn('[Settings] Invalid settings data')
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code
      if (code !== 'ENOENT') {
        console.warn('[Settings] Failed to read settings')
      }
    }
    return { ...DEFAULT_SETTINGS }
  }

  write(settings: AppSettings): void {
    const validated = AppSettingsSchema.parse(settings)
    mkdirSync(dirname(this.filePath), {
      recursive: true
    })
    const temporaryPath = `${this.filePath}.${randomUUID()}.tmp`
    try {
      writeFileSync(temporaryPath, JSON.stringify(validated, null, 2) + '\n', {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600
      })
      renameSync(temporaryPath, this.filePath)
    } finally {
      try {
        rmSync(temporaryPath, { force: true })
      } catch {
        console.warn('[Settings] Temporary cleanup failed')
      }
    }
  }
}

/**
 * 专门用于 SQLite 首次迁移的严格读取接口。
 */
export function readLegacySettings(filePath: string): AppSettings {
  try {
    const content = readFileSync(filePath, 'utf8')
    return AppSettingsSchema.parse(JSON.parse(content))
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code
    if (code === 'ENOENT') {
      return { ...DEFAULT_SETTINGS }
    }
    // 配置损坏或读取失败时不静默迁移默认值。
    throw error
  }
}
