import {
  ErrorCode,
  FileEntrySchema,
  ScanSnapshotSchema,
  CatalogSummarySchema,
  CatalogQuerySchema,
  CatalogLookupSchema,
  CatalogPageSchema,
  MAX_CATALOG_ENTRIES,
  type FileEntry,
  type CatalogSummary,
  type CatalogQuery,
  type CatalogLookup,
  type CatalogPage,
  type RegularFileCategory,
  REGULAR_FILE_CATEGORIES
} from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import type { DirectoryGrant } from '../security/permission_registry.js'
import type { DatabaseManager } from '../storage/database.js'
import type { ScanResult } from './scan_manager.js'
import { normalizeSearchText } from './file_search.js'
import { calculateFileStatistics } from './file_statistics.js'
import { CatalogBatchWriter, CATALOG_BATCH_SIZE, type CatalogRow } from './catalog_batch_writer.js'

export interface PublishedCatalog {
  readonly workspaceId: string
  readonly taskId: string
  getSummary(): CatalogSummary
  query(input: CatalogQuery): CatalogPage
  lookup(input: CatalogLookup): FileEntry | null
  /** Explicit compatibility escape hatch; not used by ordinary paging. */
  readAll(): FileEntry[]
}

// ASCII encoding preserves JS UTF-16 code-unit comparison, even for lone
// surrogates and supplementary characters. The # delimiter makes instr()
// match only at code-unit boundaries. Never use normalized keys as identity.
function textKey(value: string): string {
  return Buffer.from(value, 'utf16le').swap16().toString('hex').replace(/.{4}/g, '#$&')
}

function conflict(message: string): never {
  throw new CoreError(ErrorCode.CONFLICT, message)
}

function invalid(message: string): never {
  throw new CoreError(ErrorCode.INVALID_ARGUMENT, message)
}

function rowJson(row: Record<string, unknown>, field: string): unknown {
  const value = row[field]
  if (typeof value !== 'string') throw new Error('Invalid catalog database row')
  return JSON.parse(value) as unknown
}

const SORT_COLUMNS = {
  name: 'name_key',
  relativePath: 'search_path',
  size: 'size',
  modifiedAt: 'modified_ms'
} as const

type SqlValue = string | number

/**
 * Protocol-compatible production store (schema v2). The earlier standalone
 * v1 prototype is deliberately unchanged. One store/ScanManager per desktop.
 * No public API opens a persisted snapshot by ID: live publication is required.
 */
const publishing = new WeakSet<DatabaseManager>()

/** Cleanup failed: do not report successful cancellation with uncertain staging state. */
export class CatalogPublicationCleanupError extends AggregateError {
  constructor(errors: unknown[]) {
    super(errors, 'Catalog publication and cleanup failed')
    this.name = 'CatalogPublicationCleanupError'
  }
}

export class SqliteCatalogStore {
  private readonly latest = new WeakMap<DirectoryGrant, string>()

  constructor(
    private readonly database: DatabaseManager,
    private readonly guard: { assertAuthorization(grant: DirectoryGrant): void }
  ) {}

  /** Synchronous commit; caller owns scan cancellation and task lifetime. */
  publish(grant: DirectoryGrant, result: ScanResult, assertCurrent: () => void): PublishedCatalog {
    if (publishing.has(this.database)) conflict('Catalog publication is already running')
    const active = (): void => {
      assertCurrent()
      this.guard.assertAuthorization(grant)
    }
    active()
    const snapshot = ScanSnapshotSchema.parse(result.snapshot)
    if (
      snapshot.status !== 'completed' ||
      snapshot.coverage === null ||
      snapshot.finishedAt === null
    ) {
      conflict('Scan result is not ready for indexing')
    }
    if (snapshot.workspaceId !== grant.workspaceId) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Catalog belongs to another workspace')
    }
    if (result.entries.length > MAX_CATALOG_ENTRIES) conflict('Catalog entry limit exceeded')
    const { workspaceId, taskId, coverage, includeHidden, finishedAt } = snapshot
    this.database.transaction(() => {
      const db = this.database.connection
      // A partial scan replaces only the previous partial snapshot. A full
      // scan replaces both. Old rows are never merged into a new result.
      if (coverage === 'complete') {
        db.prepare('DELETE FROM ff_catalog_v2_snapshots WHERE workspace_id=?').run(workspaceId)
      } else {
        db.prepare(
          "DELETE FROM ff_catalog_v2_snapshots WHERE workspace_id=? AND coverage='partial'"
        ).run(workspaceId)
      }
      db.prepare(
        'INSERT INTO ff_catalog_v2_snapshots(task_id,workspace_id,coverage,summary_json) VALUES (?,?,?,?)'
      ).run(taskId, workspaceId, coverage, '{}')
      const insert = db.prepare(`INSERT INTO ff_catalog_v2_entries
        (task_id,path_key,ordinal,name_key,search_path,kind,category,extension_key,size,modified_ms,entry_json)
        VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(task_id,path_key) DO NOTHING`)
      let ordinal = 0
      for (const input of result.entries) {
        active()
        const parsed = FileEntrySchema.safeParse(input)
        if (!parsed.success)
          throw new CoreError(ErrorCode.INTERNAL_ERROR, 'Invalid file entry in scan result')
        const entry = parsed.data
        if (entry.workspaceId !== workspaceId) {
          throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Catalog contains a different workspace')
        }
        const modified = Date.parse(entry.modifiedAt)
        if (!Number.isSafeInteger(modified)) invalid('Invalid catalog modified time')
        // Detect duplicates with the database primary key, without an extra Map.
        const change = insert.run(
          taskId,
          textKey(entry.relativePath),
          ordinal++,
          textKey(normalizeSearchText(entry.name)),
          textKey(normalizeSearchText(entry.relativePath)),
          entry.kind,
          entry.category,
          textKey(entry.extension),
          entry.size,
          modified,
          JSON.stringify(entry)
        )
        if (change.changes !== 1) conflict('Duplicate relative path in scan result')
      }
      const statistics = calculateFileStatistics(result.entries)
      if (
        statistics.totalFiles !== snapshot.progress.files ||
        statistics.totalDirectories !== snapshot.progress.directories
      ) {
        conflict('Scan counters do not match catalog entries')
      }
      const summary = CatalogSummarySchema.parse({
        workspaceId,
        taskId,
        coverage,
        includeHidden,
        scannedAt: finishedAt,
        statistics
      })
      db.prepare('UPDATE ff_catalog_v2_snapshots SET summary_json=? WHERE task_id=?').run(
        JSON.stringify(summary),
        taskId
      )
      active()
    })
    this.latest.set(grant, taskId)
    return this.bind(grant, taskId, assertCurrent)
  }

  /** Asynchronous staged publication. The caller transfers ownership of result.entries
   * until the returned promise settles. No staged/retired snapshot can be queried.
   * One writer per managed database; application single-instance lock is required.
   */
  async publishAsync(
    grant: DirectoryGrant,
    result: ScanResult,
    assertCurrent: () => void,
    beforeCommit?: () => Promise<void>
  ): Promise<PublishedCatalog> {
    const active = (): void => {
      assertCurrent()
      this.guard.assertAuthorization(grant)
    }
    active()
    const snapshot = ScanSnapshotSchema.parse(result.snapshot)
    if (
      snapshot.status !== 'completed' ||
      snapshot.coverage === null ||
      snapshot.finishedAt === null
    ) {
      conflict('Scan result is not ready for indexing')
    }
    if (snapshot.workspaceId !== grant.workspaceId) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Catalog belongs to another workspace')
    }
    const length = result.entries.length
    if (length > MAX_CATALOG_ENTRIES) conflict('Catalog entry limit exceeded')
    const { workspaceId, taskId, coverage, includeHidden, finishedAt } = snapshot
    if (publishing.has(this.database)) conflict('Catalog publication is already running')
    publishing.add(this.database)
    let writer: CatalogBatchWriter | undefined
    let staged = false
    try {
      writer = new CatalogBatchWriter(this.database)
      // Recover abandoned staging and retire old generations before allocating
      // another one. Bounded transactions, no cascade of 100k rows on Main.
      const obsolete = this.database.connection
        .prepare(
          "SELECT task_id FROM ff_catalog_v2_snapshots WHERE workspace_id=? AND state!='published'"
        )
        .all(workspaceId)
      for (const row of obsolete) {
        if (typeof row.task_id !== 'string') throw new Error('Invalid obsolete task ID')
        do {
          active()
        } while ((await writer.run({ kind: 'prune', taskId: row.task_id })) > 0)
      }
      active()
      this.database.transaction(() => {
        this.database.connection
          .prepare(
            "INSERT INTO ff_catalog_v2_snapshots(task_id,workspace_id,coverage,summary_json,state) VALUES (?,?,?,?,'staging')"
          )
          .run(taskId, workspaceId, coverage, '{}')
      })
      staged = true
      let totalFiles = 0,
        totalDirectories = 0,
        hiddenEntries = 0,
        totalBytes = 0n
      const categories = new Map<RegularFileCategory, { count: number; bytes: bigint }>(
        REGULAR_FILE_CATEGORIES.map((category) => [category, { count: 0, bytes: 0n }])
      )
      for (let offset = 0; offset < length; offset += CATALOG_BATCH_SIZE) {
        active()
        const rows: CatalogRow[] = []
        const end = Math.min(length, offset + CATALOG_BATCH_SIZE)
        for (let ordinal = offset; ordinal < end; ordinal++) {
          const parsed = FileEntrySchema.safeParse(result.entries[ordinal])
          if (!parsed.success)
            throw new CoreError(ErrorCode.INTERNAL_ERROR, 'Invalid file entry in scan result')
          const entry = parsed.data
          if (entry.workspaceId !== workspaceId)
            throw new CoreError(
              ErrorCode.PERMISSION_DENIED,
              'Catalog contains a different workspace'
            )
          const modified = Date.parse(entry.modifiedAt)
          if (!Number.isSafeInteger(modified)) invalid('Invalid catalog modified time')
          if (entry.hidden) hiddenEntries++
          if (entry.kind === 'directory') totalDirectories++
          else {
            totalFiles++
            const bytes = BigInt(entry.size)
            totalBytes += bytes
            const category = categories.get(entry.category)!
            category.count++
            category.bytes += bytes
          }
          rows.push([
            taskId,
            textKey(entry.relativePath),
            ordinal,
            textKey(normalizeSearchText(entry.name)),
            textKey(normalizeSearchText(entry.relativePath)),
            entry.kind,
            entry.category,
            textKey(entry.extension),
            entry.size,
            modified,
            JSON.stringify(entry)
          ])
        }
        const inserted = await writer.run({ kind: 'insert', taskId, rows })
        if (inserted !== rows.length) throw new Error('Catalog batch count mismatch')
        active()
      }
      if (
        result.entries.length !== length ||
        totalFiles !== snapshot.progress.files ||
        totalDirectories !== snapshot.progress.directories
      ) {
        conflict('Scan counters do not match catalog entries')
      }
      const statistics = {
        totalEntries: length,
        totalFiles,
        totalDirectories,
        hiddenEntries,
        totalBytes: totalBytes.toString(),
        categories: Array.from(categories, ([category, value]) => ({
          category,
          count: value.count,
          totalBytes: value.bytes.toString()
        }))
      }
      const summary = CatalogSummarySchema.parse({
        workspaceId,
        taskId,
        coverage,
        includeHidden,
        scannedAt: finishedAt,
        statistics
      })
      await writer.close()
      writer = undefined
      await beforeCommit?.()
      // No await between the last authorization check and COMMIT. Retiring
      // previous snapshots changes only metadata rows, not their entries.
      this.database.transaction(() => {
        active()
        const db = this.database.connection
        const old =
          coverage === 'complete'
            ? "UPDATE ff_catalog_v2_snapshots SET state='retired' WHERE workspace_id=? AND state='published'"
            : "UPDATE ff_catalog_v2_snapshots SET state='retired' WHERE workspace_id=? AND state='published' AND coverage='partial'"
        db.prepare(old).run(workspaceId)
        const changed = db
          .prepare(
            "UPDATE ff_catalog_v2_snapshots SET state='published',summary_json=? WHERE task_id=? AND workspace_id=? AND state='staging'"
          )
          .run(JSON.stringify(summary), taskId, workspaceId)
        if (changed.changes !== 1) conflict('Catalog staging snapshot is unavailable')
        active()
      })
      staged = false
      this.latest.set(grant, taskId)
      return this.bind(grant, taskId, assertCurrent)
    } catch (error) {
      // Do not wait indefinitely for a failed worker to accept new work. Its
      // connection is closed first; abandoned staging is recoverable on retry.
      const failures: unknown[] = [error]
      if (writer) {
        try {
          await writer.close()
        } catch (closeError) {
          failures.push(closeError)
        }
        writer = undefined
      }
      if (staged) {
        let cleanup: CatalogBatchWriter | undefined
        try {
          cleanup = new CatalogBatchWriter(this.database)
          while ((await cleanup.run({ kind: 'prune', taskId })) > 0) {
            /* bounded cleanup */
          }
        } catch (cleanupError) {
          failures.push(cleanupError)
        } finally {
          try {
            await cleanup?.close()
          } catch (closeError) {
            failures.push(closeError)
          }
        }
      }
      if (failures.length > 1) throw new CatalogPublicationCleanupError(failures)
      throw error
    } finally {
      publishing.delete(this.database)
    }
  }

  private bind(grant: DirectoryGrant, taskId: string, assertCurrent: () => void): PublishedCatalog {
    const check = (): void => {
      assertCurrent()
      this.guard.assertAuthorization(grant)
      if (this.latest.get(grant) !== taskId) conflict('Catalog version has changed')
    }
    return new SqliteCatalogView(this.database, grant.workspaceId, taskId, check)
  }
}

class SqliteCatalogView implements PublishedCatalog {
  constructor(
    private readonly database: DatabaseManager,
    readonly workspaceId: string,
    readonly taskId: string,
    private readonly check: () => void
  ) {}

  private assertScope(workspaceId: string, taskId: string): void {
    this.check()
    if (workspaceId !== this.workspaceId) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Catalog belongs to another workspace')
    }
    if (taskId !== this.taskId) conflict('Catalog version has changed')
  }

  private decode(row: Record<string, unknown>): FileEntry {
    const entry = FileEntrySchema.parse(rowJson(row, 'entry_json'))
    if (entry.workspaceId !== this.workspaceId) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Catalog contains a different workspace')
    }
    return entry
  }

  getSummary(): CatalogSummary {
    this.check()
    const row = this.database.connection
      .prepare(
        "SELECT summary_json FROM ff_catalog_v2_snapshots WHERE task_id=? AND workspace_id=? AND state='published'"
      )
      .get(this.taskId, this.workspaceId)
    if (!row) conflict('Catalog snapshot is unavailable')
    const summary = CatalogSummarySchema.parse(rowJson(row, 'summary_json'))
    this.assertScope(summary.workspaceId, summary.taskId)
    return summary
  }

  lookup(input: CatalogLookup): FileEntry | null {
    const parsed = CatalogLookupSchema.safeParse(input)
    if (!parsed.success) invalid('Invalid catalog lookup')
    this.assertScope(parsed.data.workspaceId, parsed.data.taskId)
    this.getSummary()
    const row = this.database.connection
      .prepare('SELECT entry_json FROM ff_catalog_v2_entries WHERE task_id=? AND path_key=?')
      .get(this.taskId, textKey(parsed.data.relativePath))
    const result = row ? this.decode(row) : null
    this.check()
    return result
  }

  query(input: CatalogQuery): CatalogPage {
    const parsed = CatalogQuerySchema.safeParse(input)
    if (!parsed.success) invalid('Invalid catalog query')
    const q = parsed.data
    this.assertScope(q.workspaceId, q.taskId)
    const summary = this.getSummary()
    const filters = ['task_id=?']
    const params: SqlValue[] = [this.taskId]
    if (q.kind !== undefined) {
      filters.push('kind=?')
      params.push(q.kind)
    }
    if (q.category !== undefined) {
      filters.push('category=?')
      params.push(q.category)
    }
    if (q.extension !== undefined) {
      filters.push("kind='file' AND extension_key=?")
      params.push(textKey(q.extension.toLowerCase()))
    }
    if (q.minSize !== undefined) {
      filters.push("kind='file' AND size>=?")
      params.push(q.minSize)
    }
    if (q.maxSize !== undefined) {
      filters.push("kind='file' AND size<=?")
      params.push(q.maxSize)
    }
    const search = normalizeSearchText(q.search?.trim() ?? '')
    if (search) {
      const key = textKey(search)
      filters.push('(instr(name_key,?)>0 OR instr(search_path,?)>0)')
      params.push(key, key)
    }
    const where = filters.join(' AND ')
    const direction = q.sortDirection === 'asc' ? 'ASC' : 'DESC'
    const order = `${q.directoriesFirst ? 'kind ASC, ' : ''}${q.sortBy === 'size' ? 'size IS NULL ASC, ' : ''}${SORT_COLUMNS[q.sortBy]} ${direction}, path_key ASC`
    const db = this.database.connection
    const count =
      filters.length === 1
        ? summary.statistics.totalEntries
        : db
            .prepare(`SELECT count(*) AS total FROM ff_catalog_v2_entries WHERE ${where}`)
            .get(...params)?.total
    if (
      typeof count !== 'number' ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      count > MAX_CATALOG_ENTRIES
    ) {
      throw new Error('Invalid catalog count')
    }
    // Materialize only page keys before fetching the larger JSON payloads.
    // A row number is unnecessary: the same deterministic order is reapplied
    // to at most one page, including the raw-path tie breaker.
    const entries = db
      .prepare(
        `WITH page_keys AS MATERIALIZED (
        SELECT task_id,path_key FROM ff_catalog_v2_entries WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?
      ) SELECT e.entry_json FROM page_keys AS p CROSS JOIN ff_catalog_v2_entries AS e
        ON e.task_id=p.task_id AND e.path_key=p.path_key ORDER BY ${order.replace(/\b(kind|size|name_key|search_path|modified_ms|path_key)\b/g, 'e.$1')}`
      )
      .all(...params, q.limit, q.offset)
      .map((row) => this.decode(row))
    const consumed = q.offset + entries.length
    const page = CatalogPageSchema.parse({
      workspaceId: this.workspaceId,
      taskId: this.taskId,
      coverage: summary.coverage,
      entries,
      total: count,
      offset: q.offset,
      limit: q.limit,
      nextOffset: consumed < count ? consumed : null
    })
    this.check()
    return page
  }

  readAll(): FileEntry[] {
    const summary = this.getSummary()
    const entries = this.database.connection
      .prepare('SELECT entry_json FROM ff_catalog_v2_entries WHERE task_id=? ORDER BY ordinal ASC')
      .all(this.taskId)
      .map((row) => this.decode(row))
    if (entries.length !== summary.statistics.totalEntries)
      throw new Error('Catalog count mismatch')
    this.check()
    return entries
  }
}
