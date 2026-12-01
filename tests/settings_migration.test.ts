import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'

import { mkdtemp, writeFile, rm } from 'node:fs/promises'

import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { DatabaseManager, SettingsRepository } from '../packages/core/dist/index.js'

import { DEFAULT_SETTINGS } from '../packages/protocol/dist/index.js'

import { readLegacySettings } from '../apps/desktop/src/main/settings/settings_storage'

describe('Settings Migration', () => {
  let root: string

  let database: DatabaseManager

  let repository: SettingsRepository

  let legacyPath: string

  let databasePath: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'fileflow-migration-'))

    legacyPath = join(root, 'settings.json')

    databasePath = join(root, 'fileflow.db')

    database = new DatabaseManager(databasePath)

    repository = new SettingsRepository(database)
  })

  afterEach(async () => {
    database.close()

    await rm(root, {
      recursive: true,
      force: true
    })
  })

  it('migrates existing JSON preferences', async () => {
    const preferences = {
      language: 'en-US',
      theme: 'dark'
    }

    await writeFile(legacyPath, JSON.stringify(preferences))

    const result = repository.getOrInitialize(() => readLegacySettings(legacyPath))

    expect(result).toEqual(preferences)

    expect(repository.get()).toEqual(preferences)
  })

  it('does not import old JSON settings again', async () => {
    await writeFile(
      legacyPath,

      JSON.stringify({
        language: 'en-US',
        theme: 'dark'
      })
    )

    repository.getOrInitialize(() => readLegacySettings(legacyPath))

    repository.save({
      language: 'zh-CN',
      theme: 'light'
    })

    database.close()

    database = new DatabaseManager(databasePath)

    repository = new SettingsRepository(database)

    const readLegacy = vi.fn(() => readLegacySettings(legacyPath))

    const restored = repository.getOrInitialize(readLegacy)

    expect(restored).toEqual({
      language: 'zh-CN',
      theme: 'light'
    })

    expect(readLegacy).not.toHaveBeenCalled()
  })

  it('uses defaults when no JSON settings exist', () => {
    const result = repository.getOrInitialize(() => readLegacySettings(legacyPath))

    expect(result).toEqual(DEFAULT_SETTINGS)

    expect(repository.get()).toEqual(DEFAULT_SETTINGS)
  })

  it('does not commit a corrupted JSON migration', async () => {
    await writeFile(legacyPath, '{invalid-json')

    expect(() => {
      repository.getOrInitialize(() => readLegacySettings(legacyPath))
    }).toThrow()

    expect(repository.get()).toBeNull()

    // 修复旧设置后，可以重新迁移。
    await writeFile(
      legacyPath,

      JSON.stringify({
        language: 'en-US',
        theme: 'dark'
      })
    )

    const result = repository.getOrInitialize(() => readLegacySettings(legacyPath))

    expect(result).toEqual({
      language: 'en-US',
      theme: 'dark'
    })
  })
})
