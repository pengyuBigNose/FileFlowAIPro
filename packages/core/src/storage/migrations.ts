import type { DatabaseSync } from 'node:sqlite'

interface Migration {
  version: number
  sql: string
}

const migrations: readonly Migration[] = [
  {
    version: 1,

    sql: `
      CREATE TABLE workspaces (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        root_path TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        last_opened_at TEXT NOT NULL
      ) STRICT;

      CREATE INDEX idx_workspaces_last_opened
      ON workspaces(last_opened_at DESC);

      CREATE TABLE workspace_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        active_workspace_id TEXT,
        FOREIGN KEY (active_workspace_id)
          REFERENCES workspaces(id)
          ON DELETE SET NULL
      ) STRICT;

      INSERT INTO workspace_state (
        id,
        active_workspace_id
      )
      VALUES (1, NULL);

      CREATE TABLE app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      ) STRICT;
    `
  }
]

export const DATABASE_SCHEMA_VERSION = 1

/**
 * 读取当前数据库结构版本。
 */
function getSchemaVersion(database: DatabaseSync): number {
  const row = database.prepare('PRAGMA user_version').get()
  const version = row?.user_version
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) {
    throw new Error('Invalid database schema version')
  }
  return version
}

/**
 * 执行所有尚未应用的数据库迁移。
 */
export function runMigrations(database: DatabaseSync): void {
  database.exec('BEGIN IMMEDIATE')
  try {
    const currentVersion = getSchemaVersion(database)
    if (currentVersion > DATABASE_SCHEMA_VERSION) {
      throw new Error('Database schema is newer than this application')
    }
    let version = currentVersion
    for (const migration of migrations) {
      if (migration.version <= version) {
        continue
      }

      if (migration.version !== version + 1) {
        throw new Error('Invalid database migration sequence')
      }
      database.exec(migration.sql)
      database.exec(`PRAGMA user_version = ${migration.version}`)
      version = migration.version
    }

    if (version !== DATABASE_SCHEMA_VERSION) {
      throw new Error('Database migration is incomplete')
    }
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')

    throw error
  }
}
