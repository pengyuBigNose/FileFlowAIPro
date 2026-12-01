import { describe, expect, it, beforeEach, afterEach } from 'vitest'

import { mkdtemp, writeFile, rm } from 'node:fs/promises'

import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { SettingsStorage } from '../apps/desktop/src/main/settings/settings_storage'

import {
  AppSettingsSchema,
  SettingsUpdateRequestSchema,
  DEFAULT_SETTINGS
} from '../packages/protocol/dist/index.js'

describe('Settings Storage', () => {
  let root: string

  let filePath: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'fileflow-settings-'))

    filePath = join(root, 'settings.json')
  })

  afterEach(async () => {
    await rm(root, {
      recursive: true,
      force: true
    })
  })

  it('returns defaults when settings do not exist', () => {
    const storage = new SettingsStorage(filePath)

    expect(storage.read()).toEqual(DEFAULT_SETTINGS)
  })

  it('persists language and theme preferences', () => {
    const storage = new SettingsStorage(filePath)

    storage.write({
      language: 'en-US',
      theme: 'dark'
    })

    expect(storage.read()).toEqual({
      language: 'en-US',
      theme: 'dark'
    })
  })

  it('restores preferences across storage instances', () => {
    const first = new SettingsStorage(filePath)

    first.write({
      language: 'zh-CN',
      theme: 'light'
    })

    const second = new SettingsStorage(filePath)

    expect(second.read()).toEqual({
      language: 'zh-CN',
      theme: 'light'
    })
  })

  it('falls back when settings are corrupted', async () => {
    await writeFile(filePath, '{invalid-json')

    const storage = new SettingsStorage(filePath)

    expect(storage.read()).toEqual(DEFAULT_SETTINGS)
  })

  it('replaces previously saved preferences', () => {
    const storage = new SettingsStorage(filePath)

    storage.write({
      language: 'en-US',
      theme: 'dark'
    })

    storage.write({
      language: 'system',
      theme: 'system'
    })

    expect(storage.read()).toEqual(DEFAULT_SETTINGS)
  })
})

describe('Settings Protocol', () => {
  it('rejects unsupported languages', () => {
    expect(
      AppSettingsSchema.safeParse({
        language: 'invalid-language',
        theme: 'dark'
      }).success
    ).toBe(false)
  })

  it('rejects unsupported themes', () => {
    expect(
      AppSettingsSchema.safeParse({
        language: 'en-US',
        theme: 'invalid-theme'
      }).success
    ).toBe(false)
  })

  it('rejects unexpected settings fields', () => {
    expect(
      SettingsUpdateRequestSchema.safeParse([
        {
          language: 'en-US',
          theme: 'dark',
          rootPath: 'C:/Windows'
        }
      ]).success
    ).toBe(false)
  })
})
