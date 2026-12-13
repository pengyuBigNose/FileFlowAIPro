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
  },
  {
    version: 2,
    sql: `
      CREATE TABLE ff_catalog_v2_snapshots (
        task_id TEXT PRIMARY KEY NOT NULL,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        coverage TEXT NOT NULL CHECK (coverage IN ('complete', 'partial')),
        summary_json TEXT NOT NULL,
        UNIQUE (workspace_id, coverage)
      ) STRICT;

      CREATE TABLE ff_catalog_v2_entries (
        task_id TEXT NOT NULL REFERENCES ff_catalog_v2_snapshots(task_id) ON DELETE CASCADE,
        path_key TEXT NOT NULL,
        ordinal INTEGER NOT NULL,
        name_key TEXT NOT NULL,
        search_path TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'directory')),
        category TEXT NOT NULL,
        extension_key TEXT NOT NULL,
        size INTEGER,
        modified_ms INTEGER NOT NULL,
        entry_json TEXT NOT NULL,
        PRIMARY KEY (task_id, path_key)
      ) STRICT, WITHOUT ROWID;

      CREATE INDEX ff_catalog_v2_name ON ff_catalog_v2_entries(task_id, name_key, path_key);
      CREATE INDEX ff_catalog_v2_path ON ff_catalog_v2_entries(task_id, search_path, path_key);
      CREATE INDEX ff_catalog_v2_kind ON ff_catalog_v2_entries(task_id, kind, name_key, path_key);
      CREATE INDEX ff_catalog_v2_category ON ff_catalog_v2_entries(task_id, category, name_key, path_key);
      CREATE INDEX ff_catalog_v2_extension ON ff_catalog_v2_entries(task_id, extension_key, name_key, path_key);
      CREATE INDEX ff_catalog_v2_size ON ff_catalog_v2_entries(task_id, size, path_key);
      CREATE INDEX ff_catalog_v2_modified ON ff_catalog_v2_entries(task_id, modified_ms, path_key);
    `
  },
  {
    version: 3,
    sql: `
      ALTER TABLE ff_catalog_v2_entries RENAME TO ff_catalog_old_entries;
      ALTER TABLE ff_catalog_v2_snapshots RENAME TO ff_catalog_old_snapshots;
      CREATE TABLE ff_catalog_v2_snapshots (
        task_id TEXT PRIMARY KEY NOT NULL,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        coverage TEXT NOT NULL CHECK (coverage IN ('complete', 'partial')),
        summary_json TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'published' CHECK (state IN ('staging', 'published', 'retired'))
      ) STRICT;
      CREATE TABLE ff_catalog_v2_entries (
        task_id TEXT NOT NULL REFERENCES ff_catalog_v2_snapshots(task_id) ON DELETE CASCADE,
        path_key TEXT NOT NULL, ordinal INTEGER NOT NULL, name_key TEXT NOT NULL,
        search_path TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('file', 'directory')),
        category TEXT NOT NULL, extension_key TEXT NOT NULL, size INTEGER,
        modified_ms INTEGER NOT NULL, entry_json TEXT NOT NULL,
        PRIMARY KEY (task_id, path_key)
      ) STRICT, WITHOUT ROWID;
      INSERT INTO ff_catalog_v2_snapshots(task_id,workspace_id,coverage,summary_json)
        SELECT task_id,workspace_id,coverage,summary_json FROM ff_catalog_old_snapshots;
      INSERT INTO ff_catalog_v2_entries SELECT * FROM ff_catalog_old_entries;
      DROP TABLE ff_catalog_old_entries;
      DROP TABLE ff_catalog_old_snapshots;
      CREATE UNIQUE INDEX ff_catalog_published_slot ON ff_catalog_v2_snapshots(workspace_id,coverage) WHERE state='published';
      CREATE INDEX ff_catalog_state ON ff_catalog_v2_snapshots(workspace_id,state);
      CREATE INDEX ff_catalog_v2_name ON ff_catalog_v2_entries(task_id,name_key,path_key);
      CREATE INDEX ff_catalog_v2_path ON ff_catalog_v2_entries(task_id,search_path,path_key);
      CREATE INDEX ff_catalog_v2_kind ON ff_catalog_v2_entries(task_id,kind,name_key,path_key);
      CREATE INDEX ff_catalog_v2_category ON ff_catalog_v2_entries(task_id,category,name_key,path_key);
      CREATE INDEX ff_catalog_v2_extension ON ff_catalog_v2_entries(task_id,extension_key,kind,name_key,path_key);
      CREATE INDEX ff_catalog_v2_size ON ff_catalog_v2_entries(task_id,(size IS NULL),size DESC,path_key);
      CREATE INDEX ff_catalog_v2_modified ON ff_catalog_v2_entries(task_id,modified_ms,path_key);
    `
  }
]

export const DATABASE_SCHEMA_VERSION = 3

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
