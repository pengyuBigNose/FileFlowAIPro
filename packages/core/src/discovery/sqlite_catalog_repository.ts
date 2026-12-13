import { randomUUID } from 'node:crypto'
import { ErrorCode, FileEntrySchema, type FileEntry, type ScanCoverage } from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import { parseRelativePath } from '../security/path_policy.js'
import type { DirectoryGrant } from '../security/permission_registry.js'

// Structural port for synchronous SQLite drivers. The caller owns the connection.
export type CatalogSqlValue = string | number | null
export interface CatalogSqliteConnection {
  exec(sql: string): unknown
  prepare(sql: string): {
    run(...params: CatalogSqlValue[]): unknown
    get(...params: CatalogSqlValue[]): unknown
    all(...params: CatalogSqlValue[]): unknown[]
  }
}

export interface CatalogStatistics {
  totalEntries: number
  totalFiles: number
  totalDirectories: number
  totalBytes: string
  hiddenEntries: number
  categories: Array<{ category: string; count: number; totalBytes: string }>
}
export interface CatalogSnapshot {
  workspaceId: string
  taskId: string
  snapshotId: string
  coverage: ScanCoverage
  createdAt: string
  statistics: CatalogStatistics
}
export interface CatalogSnapshotTicket {
  readonly workspaceId: string
  readonly taskId: string
  readonly snapshotId: string
}
export interface SqliteCatalogQuery {
  snapshotId: string
  kind?: 'file' | 'directory'
  category?: string
  parentPath?: string
  search?: string
  includeHidden?: boolean
  sortBy?: 'name' | 'relativePath' | 'size' | 'modifiedAt' | 'createdAt' | 'category'
  sortDirection?: 'asc' | 'desc'
  directoriesFirst?: boolean
  offset: number
  limit: number
}
export interface SqliteCatalogPage {
  snapshotId: string
  taskId: string
  total: number
  offset: number
  limit: number
  entries: FileEntry[]
}
export interface CatalogPublishOptions {
  signal?: AbortSignal
  /** Partial outcomes are not published by default. Never merge unseen old rows. */
  allowPartial?: boolean
}

const MAX_ENTRIES = 100_000
const SORT_COLUMNS = Object.freeze({
  name: 'name', relativePath: 'relative_path', size: 'size',
  modifiedAt: 'modified_at', createdAt: 'created_at', category: 'category'
})
const SCHEMA = `
CREATE TABLE IF NOT EXISTS ff_catalog_v1_snapshots (
  workspace_id TEXT PRIMARY KEY NOT NULL,
  snapshot_id TEXT UNIQUE NOT NULL,
  task_id TEXT NOT NULL,
  coverage TEXT NOT NULL CHECK (coverage IN ('complete','partial')),
  created_at TEXT NOT NULL,
  statistics_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ff_catalog_v1_entries (
  snapshot_id TEXT NOT NULL REFERENCES ff_catalog_v1_snapshots(snapshot_id) ON DELETE CASCADE,
  relative_path TEXT NOT NULL,
  parent_path TEXT NOT NULL,
  name TEXT NOT NULL,
  search_name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('file','directory')),
  category TEXT NOT NULL,
  hidden INTEGER NOT NULL CHECK (hidden IN (0,1)),
  size INTEGER,
  modified_at TEXT NOT NULL,
  created_at TEXT,
  entry_json TEXT NOT NULL,
  PRIMARY KEY (snapshot_id, relative_path)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ff_catalog_v1_name ON ff_catalog_v1_entries(snapshot_id, name, relative_path);
CREATE INDEX IF NOT EXISTS ff_catalog_v1_kind_name ON ff_catalog_v1_entries(snapshot_id, kind, name, relative_path);
CREATE INDEX IF NOT EXISTS ff_catalog_v1_category_name ON ff_catalog_v1_entries(snapshot_id, category, name, relative_path);
CREATE INDEX IF NOT EXISTS ff_catalog_v1_parent_name ON ff_catalog_v1_entries(snapshot_id, parent_path, name, relative_path);
CREATE INDEX IF NOT EXISTS ff_catalog_v1_size ON ff_catalog_v1_entries(snapshot_id, size, relative_path);
CREATE INDEX IF NOT EXISTS ff_catalog_v1_modified ON ff_catalog_v1_entries(snapshot_id, modified_at, relative_path);
`
function invalid(message: string): never { throw new CoreError(ErrorCode.INVALID_ARGUMENT, message) }
function conflict(message: string): never { throw new CoreError(ErrorCode.CONFLICT, message) }
function boundedText(value: unknown, maximum: number, name: string): asserts value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > maximum || value.includes('\0')) {
    invalid(`Invalid catalog ${name}`)
  }
}
function integer(value: unknown, min: number, max: number, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) invalid(`Invalid catalog ${name}`)
}
function normalizedPath(value: string, allowRoot = false): string {
  const parts = parseRelativePath(value, allowRoot)
  return parts.length ? parts.join('/') : '.'
}
function checkedEntry(value: unknown, workspaceId: string): FileEntry {
  const result = FileEntrySchema.safeParse(value)
  if (!result.success) invalid('Invalid catalog FileEntry')
  const entry = result.data
  if (entry.workspaceId !== workspaceId) invalid('Catalog entry belongs to another workspace')
  if (normalizedPath(entry.relativePath) !== entry.relativePath || entry.name !== entry.relativePath.split('/').at(-1)) {
    invalid('Catalog entry path/name mismatch')
  }
  if (entry.kind === 'file') integer(entry.size, 0, Number.MAX_SAFE_INTEGER, 'file size')
  else if (entry.kind !== 'directory' || entry.size !== null) invalid('Invalid catalog directory metadata')
  return entry
}
function rowObject(row: unknown): Record<string, unknown> {
  if (!row || typeof row !== 'object') throw new Error('Invalid SQLite catalog row')
  return row as Record<string, unknown>
}
function rowText(row: Record<string, unknown>, key: string): string {
  const value = row[key]
  if (typeof value !== 'string') throw new Error(`Invalid SQLite catalog column: ${key}`)
  return value
}

/**
 * Trusted Core-only repository. One owner per connection; no IPC exposure.
 * Persistent rows are NOT authorization. Only a publication made under the
 * same live grant object is visible in this repository instance.
 * No transaction spans an await; the caller must not nest these operations
 * inside another transaction or call back into the repository from the guard.
 */
export class SqliteCatalogRepository {
  private pending: { ticket: CatalogSnapshotTicket; grant: DirectoryGrant } | undefined
  private readonly visible = new WeakMap<DirectoryGrant, string>()
  private poisoned = false

  constructor(
    private readonly db: CatalogSqliteConnection,
    private readonly guard: { assertAuthorization(grant: DirectoryGrant): void }
  ) {
    this.transaction(() => { this.db.exec(SCHEMA) })
  }

  private assertHealthy(): void {
    if (this.poisoned) throw new Error('Catalog connection is unusable after rollback failure')
  }

  private transaction<T>(execute: () => T): T {
    this.assertHealthy()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = execute()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      try { this.db.exec('ROLLBACK') } catch (rollback) {
        this.poisoned = true
        throw new AggregateError([error, rollback], 'Catalog transaction and rollback failed')
      }
      throw error
    }
  }

  begin(grant: DirectoryGrant, taskId: string): CatalogSnapshotTicket {
    this.assertHealthy()
    this.guard.assertAuthorization(grant)
    boundedText(grant.workspaceId, 256, 'workspace id')
    boundedText(taskId, 256, 'task id')
    const ticket = Object.freeze({ workspaceId: grant.workspaceId, taskId, snapshotId: randomUUID() })
    // A newer task supersedes the previous unpublished task, even for the same grant.
    this.pending = { grant, ticket }
    return ticket
  }

  abort(ticket: CatalogSnapshotTicket): void {
    if (this.pending?.ticket === ticket) this.pending = undefined
  }

  publish(ticket: CatalogSnapshotTicket, outcome: { entries: readonly FileEntry[]; coverage: ScanCoverage }, options: CatalogPublishOptions = {}): CatalogSnapshot {
    this.assertHealthy()
    const pending = this.pending
    if (!pending || pending.ticket !== ticket) conflict('Catalog publication ticket is stale')
    const grant = pending.grant
    const assertActive = (): void => {
      options.signal?.throwIfAborted()
      this.guard.assertAuthorization(grant)
      if (this.pending !== pending) conflict('Catalog publication ticket is stale')
    }
    try {
      assertActive()
      if (outcome.coverage !== 'complete' && outcome.coverage !== 'partial') invalid('Invalid catalog coverage')
      if (outcome.coverage === 'partial' && options.allowPartial !== true) conflict('Partial catalog publication requires explicit approval')
      if (!Array.isArray(outcome.entries) || outcome.entries.length > MAX_ENTRIES) invalid('Catalog entry capacity exceeded')
      const summary = this.transaction(() => {
        // Delete/replace inside the SAME transaction. No FK pragma dependency.
        this.deleteRows(grant.workspaceId)
        const createdAt = new Date().toISOString()
        this.db.prepare(`INSERT INTO ff_catalog_v1_snapshots
          (workspace_id,snapshot_id,task_id,coverage,created_at,statistics_json) VALUES (?,?,?,?,?,?)`)
          .run(grant.workspaceId, ticket.snapshotId, ticket.taskId, outcome.coverage, createdAt, '{}')
        const insert = this.db.prepare(`INSERT INTO ff_catalog_v1_entries
          (snapshot_id,relative_path,parent_path,name,search_name,kind,category,hidden,size,modified_at,created_at,entry_json)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
        let files = 0, directories = 0, hidden = 0, totalBytes = 0n
        const categories = new Map<string, { count: number; bytes: bigint }>()
        for (const value of outcome.entries) {
          assertActive()
          const entry = checkedEntry(value, grant.workspaceId)
          const slash = entry.relativePath.lastIndexOf('/')
          const parent = slash === -1 ? '.' : entry.relativePath.slice(0, slash)
          const bytes = BigInt(entry.size ?? 0)
          if (entry.kind === 'file') files++; else directories++
          if (entry.hidden) hidden++
          totalBytes += bytes
          const category = categories.get(entry.category) ?? { count: 0, bytes: 0n }
          category.count++
          category.bytes += bytes
          categories.set(entry.category, category)
          insert.run(ticket.snapshotId, entry.relativePath, parent, entry.name, entry.name.toLowerCase(),
            entry.kind, entry.category, entry.hidden ? 1 : 0, entry.size, entry.modifiedAt, entry.createdAt, JSON.stringify(entry))
        }
        const statistics: CatalogStatistics = {
          totalEntries: files + directories, totalFiles: files, totalDirectories: directories,
          totalBytes: totalBytes.toString(), hiddenEntries: hidden,
          categories: [...categories].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
            .map(([category, v]) => ({ category, count: v.count, totalBytes: v.bytes.toString() }))
        }
        this.db.prepare('UPDATE ff_catalog_v1_snapshots SET statistics_json=? WHERE snapshot_id=?')
          .run(JSON.stringify(statistics), ticket.snapshotId)
        assertActive()
        return { ...ticket, coverage: outcome.coverage, createdAt, statistics }
      })
      this.visible.set(grant, ticket.snapshotId)
      return summary
    } finally {
      this.abort(ticket)
    }
  }

  private deleteRows(workspaceId: string): void {
    this.db.prepare(`DELETE FROM ff_catalog_v1_entries WHERE snapshot_id IN
      (SELECT snapshot_id FROM ff_catalog_v1_snapshots WHERE workspace_id=?)`).run(workspaceId)
    this.db.prepare('DELETE FROM ff_catalog_v1_snapshots WHERE workspace_id=?').run(workspaceId)
  }

  /** Explicit trusted deletion. No filesystem objects are changed. */
  remove(grant: DirectoryGrant): void {
    this.assertHealthy()
    this.guard.assertAuthorization(grant)
    this.transaction(() => { this.deleteRows(grant.workspaceId); this.guard.assertAuthorization(grant) })
    this.visible.delete(grant)
    if (this.pending?.grant.workspaceId === grant.workspaceId) this.pending = undefined
  }

  getSummary(grant: DirectoryGrant): CatalogSnapshot | null {
    this.assertHealthy()
    this.guard.assertAuthorization(grant)
    const snapshotId = this.visible.get(grant)
    if (!snapshotId) return null
    const raw = this.db.prepare('SELECT * FROM ff_catalog_v1_snapshots WHERE workspace_id=? AND snapshot_id=?')
      .get(grant.workspaceId, snapshotId)
    if (!raw) return null
    const row = rowObject(raw)
    const coverage = rowText(row, 'coverage')
    if (coverage !== 'complete' && coverage !== 'partial') throw new Error('Invalid SQLite catalog coverage')
    const result: CatalogSnapshot = {
      workspaceId: grant.workspaceId, snapshotId, taskId: rowText(row, 'task_id'),
      coverage, createdAt: rowText(row, 'created_at'),
      statistics: JSON.parse(rowText(row, 'statistics_json')) as CatalogStatistics
    }
    this.guard.assertAuthorization(grant)
    return result
  }

  query(grant: DirectoryGrant, input: SqliteCatalogQuery): SqliteCatalogPage {
    const snapshot = this.getSummary(grant)
    if (!snapshot || snapshot.snapshotId !== input.snapshotId) conflict('Catalog snapshot is unavailable or stale')
    integer(input.offset, 0, MAX_ENTRIES, 'offset')
    integer(input.limit, 1, 1000, 'limit')
    const sortBy = input.sortBy === undefined ? 'name' : input.sortBy
    const direction = input.sortDirection === undefined ? 'asc' : input.sortDirection
    if (typeof sortBy !== 'string' || !Object.prototype.hasOwnProperty.call(SORT_COLUMNS, sortBy) || (direction !== 'asc' && direction !== 'desc')) invalid('Invalid catalog sort')
    if (input.includeHidden !== undefined && typeof input.includeHidden !== 'boolean') invalid('Invalid catalog hidden filter')
    if (input.directoriesFirst !== undefined && typeof input.directoriesFirst !== 'boolean') invalid('Invalid catalog directoriesFirst')
    const filters = ['snapshot_id=?']
    const params: CatalogSqlValue[] = [snapshot.snapshotId]
    if (input.kind !== undefined) {
      if (input.kind !== 'file' && input.kind !== 'directory') invalid('Invalid catalog kind')
      filters.push('kind=?'); params.push(input.kind)
    }
    if (input.category !== undefined) {
      boundedText(input.category, 128, 'category')
      filters.push('category=?'); params.push(input.category)
    }
    if (input.parentPath !== undefined) {
      filters.push('parent_path=?'); params.push(normalizedPath(input.parentPath, true))
    }
    if (input.search !== undefined && input.search !== '') {
      boundedText(input.search, 255, 'search')
      filters.push('instr(search_name,?)>0'); params.push(input.search.toLowerCase())
    }
    if (input.includeHidden === false) filters.push('hidden=0')
    const where = filters.join(' AND ')
    const order = `${input.directoriesFirst ? 'kind ASC, ' : ''}${SORT_COLUMNS[sortBy]} ${direction === 'asc' ? 'ASC' : 'DESC'}, relative_path ASC`
    // Single owner synchronous access guarantees count + page use the same snapshot.
    const count = rowObject(this.db.prepare(`SELECT count(*) AS total FROM ff_catalog_v1_entries WHERE ${where}`).get(...params)).total
    integer(count, 0, MAX_ENTRIES, 'result count')
    const entries = this.db.prepare(`SELECT entry_json FROM ff_catalog_v1_entries WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .all(...params, input.limit, input.offset)
      .map(row => checkedEntry(JSON.parse(rowText(rowObject(row), 'entry_json')), grant.workspaceId))
    this.guard.assertAuthorization(grant)
    return { snapshotId: snapshot.snapshotId, taskId: snapshot.taskId, total: count, offset: input.offset, limit: input.limit, entries }
  }
}
