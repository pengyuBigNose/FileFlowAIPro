const assert = require('node:assert/strict')
const { test } = require('node:test')
const { DatabaseSync } = require('node:sqlite')
const { randomUUID } = require('node:crypto')
const { mkdtempSync, rmSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { SqliteCatalogRepository } = require('../dist/discovery/sqlite_catalog_repository.js')

function fixture(db = new DatabaseSync(':memory:')) {
  let grant = Object.freeze({ workspaceId: randomUUID(), rootPath: '/catalog-test', identity: { dev: 1n, ino: 2n } })
  const guard = { assertAuthorization(candidate) { if (candidate !== grant) throw new Error('authorization revoked') } }
  const repo = new SqliteCatalogRepository(db, guard)
  return { db, repo, guard, get grant() { return grant }, reauthorize() { grant = Object.freeze({ ...grant }) } }
}
function entry(grant, relativePath, options = {}) {
  return {
    workspaceId: grant.workspaceId, relativePath, name: relativePath.split('/').at(-1),
    kind: 'file', category: 'document', extension: 'txt', size: 128,
    createdAt: null, modifiedAt: '2026-01-01T00:00:00.000Z', hidden: false, ...options
  }
}
function publish(f, entries, coverage = 'complete', options) {
  return f.repo.publish(f.repo.begin(f.grant, randomUUID()), { entries, coverage }, options)
}
function page(f, snapshot, options = {}) {
  return f.repo.query(f.grant, { snapshotId: snapshot.snapshotId, offset: 0, limit: 100, ...options })
}
function withFixture(body) {
  const f = fixture()
  try { body(f) } finally { f.db.close() }
}
function names(p) { return p.entries.map(e => e.relativePath) }
function directory(g, path) { return entry(g, path, { kind: 'directory', category: 'directory', extension: '', size: null }) }

test('first publication, exact counts and detached pages', () => withFixture(f => {
  assert.equal(f.repo.getSummary(f.grant), null)
  const a = entry(f.grant, 'a.txt')
  const snap = publish(f, [a, directory(f.grant, 'folder'), entry(f.grant, 'folder/.b.txt', { hidden: true, size: 256 })])
  assert.equal(snap.statistics.totalEntries, 3)
  assert.equal(snap.statistics.totalFiles, 2)
  assert.equal(snap.statistics.totalDirectories, 1)
  assert.equal(snap.statistics.hiddenEntries, 1)
  assert.equal(snap.statistics.totalBytes, '384')
  assert.deepEqual(f.repo.getSummary(f.grant), snap)
  const p = page(f, snap, { kind: 'file' })
  assert.equal(p.total, 2)
  const returned = p.entries.find(e => e.relativePath === a.relativePath)
  assert.deepEqual(returned, a)
  returned.name = 'changed'
  assert.deepEqual(page(f, snap, { kind: 'file' }).entries.find(e => e.relativePath === a.relativePath), a)
}))
test('stable pagination and allow-listed sorting with ties', () => withFixture(f => {
  const snap = publish(f, [entry(f.grant, 'b/z.txt'), entry(f.grant, 'a/z.txt'), entry(f.grant, 'a/a.txt', { size: 4 }), directory(f.grant, 'a')])
  assert.deepEqual(names(page(f, snap, { kind: 'file', limit: 2 })), ['a/a.txt','a/z.txt'])
  assert.deepEqual(names(page(f, snap, { kind: 'file', limit: 2, offset: 2 })), ['b/z.txt'])
  assert.deepEqual(names(page(f, snap, { kind: 'file', sortBy: 'size', sortDirection: 'desc' })), ['a/z.txt','b/z.txt','a/a.txt'])
  assert.equal(page(f, snap, { directoriesFirst: true }).entries[0].kind, 'directory')
  assert.deepEqual(page(f, snap, { offset: 100 }).entries, [])
}))
test('literal case-insensitive search, category, parent and hidden filters', () => withFixture(f => {
  const snap = publish(f, [entry(f.grant, '中文/A%_É.txt'), entry(f.grant, '中文/.a-other.txt', { hidden: true }), entry(f.grant, "quote'file.txt"), entry(f.grant, 'image.png', { category: 'image', extension: 'png' })])
  assert.deepEqual(names(page(f, snap, { search: '%_é' })), ['中文/A%_É.txt'])
  assert.deepEqual(names(page(f, snap, { search: "'" })), ["quote'file.txt"])
  assert.deepEqual(names(page(f, snap, { category: 'image' })), ['image.png'])
  assert.deepEqual(names(page(f, snap, { parentPath: '中文', includeHidden: false })), ['中文/A%_É.txt'])
  assert.equal(page(f, snap, { parentPath: '.' }).total, 2)
}))
test('transaction rollback preserves old snapshot on duplicate relative path', () => withFixture(f => {
  const old = publish(f, [entry(f.grant, 'old.txt')])
  const e = entry(f.grant, 'duplicate.txt')
  assert.throws(() => publish(f, [e, e]))
  assert.deepEqual(f.repo.getSummary(f.grant), old)
  assert.deepEqual(names(page(f, old)), ['old.txt'])
}))
test('successful replacement invalidates old pages and removes old rows', () => withFixture(f => {
  const old = publish(f, [entry(f.grant, 'old.txt')])
  const next = publish(f, [entry(f.grant, 'new.txt')])
  assert.throws(() => page(f, old), /stale/)
  assert.deepEqual(names(page(f, next)), ['new.txt'])
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM ff_catalog_v1_entries').get().n, 1)
}))
test('pre-aborted and explicitly abandoned tasks preserve prior data', () => withFixture(f => {
  const old = publish(f, [entry(f.grant, 'old.txt')])
  const t = f.repo.begin(f.grant, randomUUID())
  const stop = new AbortController(); stop.abort(new Error('cancelled'))
  assert.throws(() => f.repo.publish(t, { entries: [], coverage: 'complete' }, { signal: stop.signal }), /cancelled/)
  const abandoned = f.repo.begin(f.grant, randomUUID()); f.repo.abort(abandoned)
  assert.throws(() => f.repo.publish(abandoned, { entries: [], coverage: 'complete' }), /stale/)
  assert.deepEqual(f.repo.getSummary(f.grant), old)
}))
test('newer ticket supersedes older and cannot be forged by cloning', () => withFixture(f => {
  const old = f.repo.begin(f.grant, randomUUID())
  const current = f.repo.begin(f.grant, randomUUID())
  for (const ticket of [old, { ...current }]) assert.throws(() => f.repo.publish(ticket, { entries: [], coverage: 'complete' }), /stale/)
  f.repo.abort(old)
  assert.equal(f.repo.publish(current, { entries: [], coverage: 'complete' }).statistics.totalEntries, 0)
}))
test('partial outcomes require explicit approval and never merge old entries', () => withFixture(f => {
  const old = publish(f, [entry(f.grant, 'old.txt')])
  assert.throws(() => publish(f, [], 'partial'), /Partial/)
  assert.deepEqual(f.repo.getSummary(f.grant), old)
  const partial = publish(f, [entry(f.grant, 'new.txt')], 'partial', { allowPartial: true })
  assert.equal(partial.coverage, 'partial')
  assert.deepEqual(names(page(f, partial)), ['new.txt'])
}))
test('same-ID reauthorization cannot read or publish a previous grant snapshot', () => withFixture(f => {
  const oldGrant = f.grant
  const old = publish(f, [entry(f.grant, 'old.txt')])
  const ticket = f.repo.begin(f.grant, randomUUID())
  f.reauthorize()
  assert.throws(() => f.repo.getSummary(oldGrant), /revoked/)
  assert.throws(() => f.repo.publish(ticket, { entries: [], coverage: 'complete' }), /revoked/)
  assert.equal(f.repo.getSummary(f.grant), null)
  assert.throws(() => page(f, old), /stale/)
  assert.equal(publish(f, []).statistics.totalEntries, 0)
}))
test('invalid inputs cannot cross workspace, inject sort SQL or exceed page limits', () => withFixture(f => {
  const old = publish(f, [entry(f.grant, 'old.txt')])
  assert.throws(() => publish(f, [entry({ workspaceId: randomUUID() }, 'foreign.txt')]))
  assert.throws(() => publish(f, [entry(f.grant, '../outside.txt')]))
  assert.throws(() => publish(f, new Array(100001).fill(entry(f.grant, 'a.txt'))))
  for (const q of [{ limit: 1001 }, { offset: -1 }, { sortBy: 'name; DROP TABLE x' }, { sortDirection: 'desc; --' }, { parentPath: '../outside' }]) {
    assert.throws(() => page(f, old, q))
  }
  assert.deepEqual(f.repo.getSummary(f.grant), old)
}))
test('BigInt byte aggregation remains exact beyond safe JS integer range', () => withFixture(f => {
  const size = Number.MAX_SAFE_INTEGER
  const snap = publish(f, [entry(f.grant, 'a.txt', { size }), entry(f.grant, 'b.txt', { size })])
  assert.equal(snap.statistics.totalBytes, (2n * BigInt(size)).toString())
  assert.equal(snap.statistics.categories[0].totalBytes, snap.statistics.totalBytes)
  assert.equal(page(f, snap).entries[0].size, size)
}))
test('disk persistence does not recreate permission on restart, explicit remove clears data', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ff-catalog-test-'))
  const path = join(dir, 'catalog.sqlite')
  let db = new DatabaseSync(path)
  try {
    const f = fixture(db)
    const old = publish(f, [entry(f.grant, 'old.txt')])
    db.close(); db = new DatabaseSync(path)
    assert.equal(db.prepare('SELECT count(*) AS n FROM ff_catalog_v1_entries').get().n, 1)
    const reopened = new SqliteCatalogRepository(db, f.guard)
    assert.equal(reopened.getSummary(f.grant), null)
    assert.throws(() => reopened.query(f.grant, { snapshotId: old.snapshotId, offset: 0, limit: 10 }), /stale/)
    reopened.remove(f.grant)
    assert.equal(db.prepare('SELECT count(*) AS n FROM ff_catalog_v1_entries').get().n, 0)
    assert.equal(db.prepare('SELECT count(*) AS n FROM ff_catalog_v1_snapshots').get().n, 0)
  } finally { db.close(); rmSync(dir, { recursive: true, force: true }) }
})
test('authorization failure inside the transaction rolls back already inserted rows', () => withFixture(f => {
  const old = publish(f, [entry(f.grant, 'old.txt')])
  const ticket = f.repo.begin(f.grant, randomUUID())
  const original = f.guard.assertAuthorization
  let checks = 0
  f.guard.assertAuthorization = (g) => {
    original(g)
    if (++checks === 3) throw new Error('authorization changed during write')
  }
  assert.throws(() => f.repo.publish(ticket, { entries: [entry(f.grant, 'one.txt'), entry(f.grant, 'two.txt')], coverage: 'complete' }), /changed during write/)
  f.guard.assertAuthorization = original
  assert.deepEqual(f.repo.getSummary(f.grant), old)
  assert.deepEqual(names(page(f, old)), ['old.txt'])
}))
test('failed rollback poisons repository instead of exposing uncertain state', () => {
  const db = new DatabaseSync(':memory:')
  try {
    const port = {
      prepare(sql) { return db.prepare(sql) },
      exec(sql) { if (sql === 'ROLLBACK') throw new Error('injected rollback failure'); return db.exec(sql) }
    }
    const f = fixture(port)
    const old = publish(f, [entry(f.grant, 'old.txt')])
    const e = entry(f.grant, 'duplicate.txt')
    assert.throws(() => publish(f, [e,e]), AggregateError)
    assert.throws(() => f.repo.getSummary(f.grant), /unusable/)
    assert.throws(() => page(f, old), /unusable/)
    assert.throws(() => f.repo.begin(f.grant, randomUUID()), /unusable/)
    // Recover the real test connection; the poisoned repository stays unusable.
    db.exec('ROLLBACK')
  } finally { db.close() }
})
