import { dirname, join } from 'node:path'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { Worker } from 'node:worker_threads'
import { setImmediate as yieldTurn } from 'node:timers/promises'
import type { DatabaseSync } from 'node:sqlite'
import type { DatabaseManager } from '../storage/database.js'

export const CATALOG_BATCH_SIZE = 256
export type CatalogRow = [string, string, number, string, string, string, string, string, number | null, number, string]
export type CatalogBatchCommand =
  | { kind: 'insert'; taskId: string; rows: CatalogRow[] }
  | { kind: 'prune'; taskId: string }
  | { kind: 'close' }

/** Only trusted Core supplies rows. This module never receives a grant or filesystem path to scan. */
function mutateCatalogBatch(db: DatabaseSync, command: Exclude<CatalogBatchCommand, { kind: 'close' }>): number {
    const row = db.prepare('SELECT state FROM ff_catalog_v2_snapshots WHERE task_id=?').get(command.taskId)
    let changes = 0
    if (command.kind === 'insert') {
      if (row?.state !== 'staging' || command.rows.length > CATALOG_BATCH_SIZE) throw new Error('Invalid catalog staging batch')
      const insert = db.prepare(`INSERT INTO ff_catalog_v2_entries
        (task_id,path_key,ordinal,name_key,search_path,kind,category,extension_key,size,modified_ms,entry_json)
        VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(task_id,path_key) DO NOTHING`)
      for (const entry of command.rows) {
        if (entry[0] !== command.taskId || insert.run(...entry).changes !== 1) throw new Error('Duplicate relative path in scan result')
        changes++
      }
    } else if (row) {
      if (row.state === 'published') throw new Error('Cannot prune published catalog')
      changes = Number(db.prepare(`DELETE FROM ff_catalog_v2_entries WHERE task_id=? AND path_key IN
        (SELECT path_key FROM ff_catalog_v2_entries WHERE task_id=? LIMIT ?)`).run(command.taskId, command.taskId, CATALOG_BATCH_SIZE).changes)
      if (changes === 0) db.prepare("DELETE FROM ff_catalog_v2_snapshots WHERE task_id=? AND state!='published'").run(command.taskId)
    }
    return changes
}

export function executeCatalogBatch(db: DatabaseSync, command: Exclude<CatalogBatchCommand, { kind: 'close' }>): number {
  db.exec('BEGIN IMMEDIATE')
  try {
    const changes = mutateCatalogBatch(db, command)
    db.exec('COMMIT')
    return changes
  } catch (error) {
    try { db.exec('ROLLBACK') } catch (rollback) {
      throw new AggregateError([error, rollback], 'Catalog batch rollback failed')
    }
    throw error
  }
}

/** Locate the compiled sibling, including when Electron bundles its Main entry. */
function resolveWorkerPath(): string {
  const sibling = join(__dirname, 'catalog_writer_worker.js')
  if (existsSync(sibling)) return sibling
  const coreEntry = createRequire(__filename).resolve('@fileflow/core')
  const installed = join(dirname(coreEntry), 'discovery', 'catalog_writer_worker.js')
  if (!existsSync(installed)) throw new Error('Compiled catalog writer worker is missing')
  return installed
}

/** One in-flight request, one worker per publication. :memory: cannot share a connection. */
export class CatalogBatchWriter {
  private worker: Worker | undefined
  private pending: { resolve(value: number): void; reject(error: Error): void } | undefined
  private failure: Error | undefined
  private closed = false
  private busy = false

  constructor(private readonly database: DatabaseManager) {
    if (database.filePath === ':memory:') return
    const worker = new Worker(resolveWorkerPath(), { workerData: database.filePath, execArgv: [] })
    this.worker = worker
    const fail = (error: Error): void => {
      this.failure = error
      this.pending?.reject(error)
      this.pending = undefined
    }
    worker.on('message', (message: { ok: boolean; changes?: number; error?: string }) => {
      const pending = this.pending
      this.pending = undefined
      if (!pending) return
      if (message.ok && Number.isSafeInteger(message.changes)) pending.resolve(message.changes!)
      else pending.reject(new Error(message.error ?? 'Catalog writer failed'))
    })
    worker.on('error', fail)
    worker.on('exit', (code) => { if (!this.closed) fail(new Error(`Catalog writer exited (${code})`)) })
  }

  async run(command: Exclude<CatalogBatchCommand, { kind: 'close' }>): Promise<number> {
    if (this.closed) throw new Error('Catalog writer closed')
    if (this.busy) throw new Error('Concurrent catalog writer request')
    this.busy = true
    try {
      if (!this.worker) {
        await yieldTurn()
        return this.database.transaction(() => mutateCatalogBatch(this.database.connection, command))
      }
      return await this.send(command)
    } finally { this.busy = false }
  }

  private send(command: CatalogBatchCommand): Promise<number> {
    if (this.failure) return Promise.reject(this.failure)
    if (this.pending) return Promise.reject(new Error('Concurrent catalog writer request'))
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject }
      try { this.worker!.postMessage(command) } catch (error) {
        this.pending = undefined
        reject(error)
      }
    })
  }

  async close(): Promise<void> {
    if (this.closed) return
    if (this.busy) throw new Error('Catalog writer is busy')
    try {
      if (this.worker && !this.failure) await this.send({ kind: 'close' })
    } finally {
      this.closed = true
      if (this.worker) await this.worker.terminate()
    }
  }
}
