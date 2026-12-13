import { parentPort, workerData } from 'node:worker_threads'
import { DatabaseSync } from 'node:sqlite'
import { executeCatalogBatch, type CatalogBatchCommand } from './catalog_batch_writer.js'

if (!parentPort || typeof workerData !== 'string' || workerData === ':memory:') throw new Error('Invalid catalog writer startup')
const port = parentPort
const db = new DatabaseSync(workerData)
db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;')
port.on('message', (command: CatalogBatchCommand) => {
  try {
    if (command.kind === 'close') {
      db.close()
      port.postMessage({ ok: true, changes: 0 })
      port.close()
      return
    }
    const changes = executeCatalogBatch(db, command)
    port.postMessage({ ok: true, changes })
  } catch (error) {
    port.postMessage({ ok: false, error: error instanceof Error ? error.message : 'Catalog writer failed' })
    // Never reuse a connection after an uncertain rollback.
    if (error instanceof AggregateError) {
      try { db.close() } finally { port.close() }
    }
  }
})
