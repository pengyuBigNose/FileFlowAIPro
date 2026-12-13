// Synthetic metadata only; no scanning, hashing, or production database access.
const assert = require('node:assert/strict')
const { DatabaseSync } = require('node:sqlite')
const { randomUUID } = require('node:crypto')
const { mkdtempSync, rmSync, statSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { performance } = require('node:perf_hooks')
const { SqliteCatalogRepository } = require('../../packages/core/dist/discovery/sqlite_catalog_repository.js')
const count = Number(process.argv[2] ?? 100000)
assert.ok(Number.isSafeInteger(count) && count >= 1 && count <= 100000)
const dir = mkdtempSync(join(tmpdir(), 'ff-catalog-bench-'))
let db
try {
  const path = join(dir, 'catalog.sqlite')
  db = new DatabaseSync(path)
  const grant = Object.freeze({ workspaceId: randomUUID(), rootPath: dir, identity: { dev: 1n, ino: 1n } })
  const repo = new SqliteCatalogRepository(db, { assertAuthorization(g) { assert.equal(g, grant) } })
  const entries = Array.from({ length: count }, (_, i) => ({
    workspaceId: grant.workspaceId, relativePath: `folder-${Math.floor(i / 1000)}/file-${String(i).padStart(6, '0')}.txt`,
    name: `file-${String(i).padStart(6, '0')}.txt`, kind: 'file', category: 'document', extension: 'txt',
    size: 128, hidden: false, createdAt: null, modifiedAt: '2026-01-01T00:00:00.000Z'
  }))
  const rssBefore = process.memoryUsage().rss
  const started = performance.now()
  const summary = repo.publish(repo.begin(grant, randomUUID()), { entries, coverage: 'complete' })
  const publishMs = performance.now() - started
  assert.equal(summary.statistics.totalEntries, count)
  assert.equal(summary.statistics.totalBytes, String(BigInt(count) * 128n))
  const cases = [
    ['first-page', {}, count],
    ['deep-offset', { offset: Math.max(0, count - 100) }, count],
    ['category', { category: 'document' }, count],
    ['substring', { search: 'file-000' }, Math.min(1000, count)],
    ['parent', { parentPath: 'folder-0' }, Math.min(1000, count)]
  ]
  const queries = cases.map(([name, options, expected]) => {
    const samples = []
    for (let i = 0; i < 5; i++) {
      const start = performance.now()
      const result = repo.query(grant, { snapshotId: summary.snapshotId, offset: 0, limit: 100, ...options })
      samples.push(performance.now() - start)
      assert.equal(result.total, expected)
      assert.equal(result.entries.length, Math.min(100, Math.max(0, expected - (options.offset ?? 0))))
    }
    samples.sort((a,b) => a-b)
    return { name, medianMs: samples[2], minMs: samples[0], maxMs: samples[4] }
  })
  db.close(); db = undefined
  console.log(JSON.stringify({ kind: 'synthetic-catalog-only', node: process.version, platform: process.platform, entries: count,
    publishMs, databaseBytes: statSync(path).size, rssBeforeBytes: rssBefore, rssAfterBytes: process.memoryUsage().rss, queries }, null, 2))
} finally {
  db?.close()
  rmSync(dir, { recursive: true, force: true })
}
