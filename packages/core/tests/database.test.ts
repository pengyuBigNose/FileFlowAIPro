import { describe, expect, it, beforeEach, afterEach } from 'vitest'

import { mkdtemp, rm } from 'node:fs/promises'

import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { DatabaseManager, DATABASE_SCHEMA_VERSION } from '@fileflow/core'

describe('Database Manager', () => {
  let root: string

  let filePath: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'fileflow-database-'))

    filePath = join(root, 'fileflow.db')
  })

  afterEach(async () => {
    await rm(root, {
      recursive: true,
      force: true
    })
  })

  it('initializes database schema', () => {
    const database = new DatabaseManager(filePath)

    try {
      const version = database.connection.prepare('PRAGMA user_version').get()

      expect(version?.user_version).toBe(DATABASE_SCHEMA_VERSION)

      const tables = database.connection
        .prepare(
          `
          SELECT name
          FROM sqlite_master
          WHERE type = 'table'
        `
        )
        .all()
        .map((row) => row.name)

      expect(tables).toEqual(
        expect.arrayContaining(['workspaces', 'workspace_state', 'app_settings'])
      )
    } finally {
      database.close()
    }
  })

  it('rolls back failed transactions', () => {
    const database = new DatabaseManager(filePath)

    try {
      expect(() => {
        database.transaction(() => {
          database.connection
            .prepare(
              `
              INSERT INTO app_settings (
                key,
                value
              )
              VALUES (?, ?)
            `
            )
            .run('test-key', 'test-value')

          throw new Error('Simulated failure')
        })
      }).toThrow('Simulated failure')

      const row = database.connection
        .prepare(
          `
          SELECT value
          FROM app_settings
          WHERE key = ?
        `
        )
        .get('test-key')

      expect(row).toBeUndefined()
    } finally {
      database.close()
    }
  })

  it('preserves data when reopening the database', () => {
    const first = new DatabaseManager(filePath)

    try {
      first.connection
        .prepare(
          `
          INSERT INTO app_settings (
            key,
            value
          )
          VALUES (?, ?)
        `
        )
        .run('test-key', 'test-value')
    } finally {
      first.close()
    }

    const second = new DatabaseManager(filePath)

    try {
      const row = second.connection
        .prepare(
          `
          SELECT value
          FROM app_settings
          WHERE key = ?
        `
        )
        .get('test-key')

      expect(row?.value).toBe('test-value')
    } finally {
      second.close()
    }
  })

  it('rejects a newer unsupported schema', () => {
    const database = new DatabaseManager(filePath)

    try {
      database.connection.exec('PRAGMA user_version = 999')
    } finally {
      database.close()
    }

    expect(() => {
      new DatabaseManager(filePath)
    }).toThrow('Database schema is newer')
  })
})
