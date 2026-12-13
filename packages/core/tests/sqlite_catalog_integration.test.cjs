const assert = require('node:assert/strict')
const { test } = require('node:test')
const { randomUUID } = require('node:crypto')
const { mkdtemp, mkdir, writeFile, realpath, rm } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { DatabaseSync } = require('node:sqlite')
const {
  DatabaseManager,
  WorkspaceRepository,
  WorkspaceManager,
  PathGuard,
  ScanManager,
  FileCatalogService,
  SqliteCatalogStore,
  createScanProgress,
  DATABASE_SCHEMA_VERSION
} = require('../dist/index.js')
const { FileCatalog } = require('../dist/discovery/file_catalog.js')
const { CatalogQuerySchema, CatalogPageSchema, MAX_CATALOG_ENTRIES } = require('@fileflow/protocol')

async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'fileflow-sqlite-integration-')))
  const workspaceRoot = join(root, 'workspace')
  const databasePath = join(root, 'catalog.db')
  const managers = []
  let database
  t.after(async () => {
    const idle = managers.map((manager) => manager.waitForIdle())
    for (const manager of managers) {
      manager.dispose()
    }
    await Promise.all(idle)
    try {
      database?.close()
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
  await mkdir(join(workspaceRoot, 'papers'), { recursive: true })
  await mkdir(join(workspaceRoot, 'data'))
  await writeFile(join(workspaceRoot, 'main.py'), 'print(1)')
  await writeFile(join(workspaceRoot, 'papers', 'Report.txt'), 'abc')
  await writeFile(join(workspaceRoot, 'data', 'results.csv'), 'x,y')
  database = new DatabaseManager(databasePath)
  const workspace = new WorkspaceManager(new WorkspaceRepository(database))
  const selected = await workspace.openDirectory(workspaceRoot)
  const guard = new PathGuard(workspace)
  const store = new SqliteCatalogStore(database, guard)
  return {
    root,
    workspaceRoot,
    databasePath,
    database,
    workspace,
    guard,
    store,
    workspaceId: selected.id,
    grant: () => guard.captureAuthorization(selected.id),
    manager(policy = {}, sqlite = true) {
      const manager = new ScanManager(guard, policy, sqlite ? store : undefined)
      managers.push(manager)
      return manager
    }
  }
}

function baseQuery(workspaceId, taskId) {
  return {
    workspaceId,
    taskId,
    sortBy: 'name',
    sortDirection: 'asc',
    directoriesFirst: true,
    offset: 0,
    limit: 200
  }
}
function snapshotRows(f) {
  return f.database.connection
    .prepare(
      "SELECT task_id,coverage FROM ff_catalog_v2_snapshots WHERE workspace_id=? AND state='published' ORDER BY coverage"
    )
    .all(f.workspaceId)
    .map((row) => ({ ...row }))
}
async function scan(f, manager) {
  const task = manager.start({ workspaceId: f.workspaceId, includeHidden: false })
  return manager.waitForCompletion(task.taskId)
}
function synthetic(f, entries, coverage = 'complete') {
  const now = new Date().toISOString()
  const files = entries.filter((entry) => entry.kind === 'file').length
  return {
    entries,
    snapshot: {
      taskId: randomUUID(),
      workspaceId: f.workspaceId,
      includeHidden: true,
      status: 'completed',
      coverage,
      startedAt: now,
      finishedAt: now,
      error: null,
      progress: {
        ...createScanProgress(),
        examinedEntries: entries.length,
        files,
        directories: entries.length - files
      }
    }
  }
}
function entry(f, relativePath, overrides = {}) {
  return {
    workspaceId: f.workspaceId,
    relativePath,
    name: relativePath.split('/').at(-1),
    kind: 'file',
    category: 'document',
    extension: 'txt',
    size: 3,
    hidden: false,
    modifiedAt: '2025-01-01T00:00:00.000Z',
    createdAt: null,
    ...overrides
  }
}
function examples(f) {
  return [
    entry(f, 'Folder', { kind: 'directory', category: 'directory', extension: '', size: null }),
    entry(f, 'Folder/Ａ.txt', { size: 8 }),
    entry(f, 'Folder/a.txt', { size: 8 }),
    entry(f, 'Folder/ﬃ.txt'),
    entry(f, 'Folder/😀.txt'),
    entry(f, 'Folder/\uE000.txt'),
    entry(f, 'Folder/\uD800.txt'),
    entry(f, 'Folder/报告.txt', { size: 0 }),
    entry(f, 'x/quote%_#.txt', { hidden: true, size: 10 }),
    entry(f, 'X/other.PDF', {
      extension: 'pdf',
      category: 'document',
      size: 12,
      modifiedAt: '2025-01-02T00:00:00.000Z'
    }),
    entry(f, 'z/image.png', { extension: 'png', category: 'image', size: 12 }),
    entry(f, 'z', { kind: 'directory', category: 'directory', extension: '', size: null })
  ]
}

test('migration v1 to v3 preserves workspace/settings and enables foreign keys', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'fileflow-migrate-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'v1.db')
  const old = new DatabaseSync(path)
  const id = randomUUID()
  try {
    old.exec(`CREATE TABLE workspaces(id TEXT PRIMARY KEY NOT NULL,name TEXT NOT NULL,root_path TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL,last_opened_at TEXT NOT NULL) STRICT;
      CREATE INDEX idx_workspaces_last_opened ON workspaces(last_opened_at DESC);
      CREATE TABLE workspace_state(id INTEGER PRIMARY KEY CHECK(id=1),active_workspace_id TEXT REFERENCES workspaces(id) ON DELETE SET NULL) STRICT;
      CREATE TABLE app_settings(key TEXT PRIMARY KEY NOT NULL,value TEXT NOT NULL) STRICT;
      PRAGMA user_version=1;`)
    const now = new Date().toISOString()
    old.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?)').run(id, 'old', root, now, now)
    old.prepare('INSERT INTO workspace_state VALUES (1,?)').run(id)
    old.prepare('INSERT INTO app_settings VALUES (?,?)').run('test-key', 'preserved')
  } finally {
    old.close()
  }
  const db = new DatabaseManager(path)
  try {
    assert.equal(DATABASE_SCHEMA_VERSION, 3)
    assert.equal(db.connection.prepare('PRAGMA user_version').get().user_version, 3)
    assert.equal(
      db.connection.prepare('SELECT active_workspace_id FROM workspace_state').get()
        .active_workspace_id,
      id
    )
    assert.equal(
      db.connection.prepare('SELECT value FROM app_settings WHERE key=?').get('test-key').value,
      'preserved'
    )
    assert.equal(db.connection.prepare('PRAGMA foreign_keys').get().foreign_keys, 1)
    assert.equal(
      db.connection.prepare('SELECT count(*) AS n FROM ff_catalog_v2_entries').get().n,
      0
    )
  } finally {
    db.close()
  }
})

test('SQLite and memory queries match Unicode, raw identity, all sorts, filters and pagination', async (t) => {
  const f = await fixture(t)
  const result = synthetic(f, examples(f))
  const expected = new FileCatalog(result)
  const actual = f.store.publish(f.grant(), result, () => {})
  assert.deepEqual(actual.getSummary(), expected.getSummary())
  assert.deepEqual(actual.readAll(), result.entries)
  for (const value of result.entries) {
    const lookup = {
      workspaceId: f.workspaceId,
      taskId: result.snapshot.taskId,
      relativePath: value.relativePath
    }
    assert.deepEqual(actual.lookup(lookup), expected.lookup(lookup))
  }
  const base = baseQuery(f.workspaceId, result.snapshot.taskId)
  assert.equal(
    actual.lookup({
      workspaceId: f.workspaceId,
      taskId: base.taskId,
      relativePath: 'Folder/A.txt'
    }),
    null
  )
  for (const sortBy of ['name', 'relativePath', 'size', 'modifiedAt']) {
    for (const sortDirection of ['asc', 'desc']) {
      for (const directoriesFirst of [true, false]) {
        for (const filter of [
          {},
          { search: ' Ａ ' },
          { search: 'folder/' },
          { search: 'FFI' },
          { search: '%_#' },
          { search: '\uD83D' },
          { search: '\uD800' },
          { search: '\0' },
          { search: '报告' },
          { category: 'directory' },
          { kind: 'directory' },
          { extension: 'TXT' },
          { category: 'document', extension: 'PDF' },
          { minSize: 3, maxSize: 8 },
          { maxSize: 0 },
          { extension: '' }
        ]) {
          for (const offset of [0, 2, 8, 99]) {
            const q = {
              ...base,
              sortBy,
              sortDirection,
              directoriesFirst,
              ...filter,
              offset,
              limit: 3
            }
            assert.deepEqual(actual.query(q), expected.query(q), JSON.stringify(q))
          }
        }
      }
    }
  }
})

test('real scanner publishes before completed; service pages without getResult', async (t) => {
  const f = await fixture(t)
  const manager = f.manager()
  const service = new FileCatalogService(manager, f.guard)
  assert.equal(service.getSummary(f.workspaceId), null)
  const task = await scan(f, manager)
  assert.equal(task.status, 'completed')
  assert.deepEqual(snapshotRows(f), [{ task_id: task.taskId, coverage: 'complete' }])
  const original = manager.getResult(task.taskId)
  assert.equal(original.entries.length, 5)
  const expected = new FileCatalog(original)
  manager.getResult = () => {
    throw new Error('ordinary paging must not read all entries')
  }
  const q = baseQuery(f.workspaceId, task.taskId)
  assert.deepEqual(service.getSummary(f.workspaceId), expected.getSummary())
  assert.deepEqual(service.query(q), expected.query(q))
  assert.deepEqual(
    service.lookup({ workspaceId: f.workspaceId, taskId: task.taskId, relativePath: 'main.py' }),
    expected.lookup({ workspaceId: f.workspaceId, taskId: task.taskId, relativePath: 'main.py' })
  )
  service.clear()
  assert.deepEqual(service.query(q), expected.query(q))
})

test('completed partial scan is queryable but does not overwrite last complete disk snapshot', async (t) => {
  const f = await fixture(t)
  const complete = await scan(f, f.manager())
  const manager = f.manager({ maxEntries: 1 })
  const partial = await scan(f, manager)
  assert.equal(partial.status, 'completed')
  assert.equal(partial.coverage, 'partial')
  assert.deepEqual(snapshotRows(f), [
    { task_id: complete.taskId, coverage: 'complete' },
    { task_id: partial.taskId, coverage: 'partial' }
  ])
  const service = new FileCatalogService(manager, f.guard)
  assert.equal(service.getSummary(f.workspaceId).taskId, partial.taskId)
  assert.equal(service.query(baseQuery(f.workspaceId, partial.taskId)).coverage, 'partial')
  assert.throws(
    () => service.query(baseQuery(f.workspaceId, complete.taskId)),
    /version has changed/
  )
  const next = await scan(f, f.manager())
  assert.deepEqual(snapshotRows(f), [{ task_id: next.taskId, coverage: 'complete' }])
})

test('cancelled new scan leaves old disk snapshot but old view and UI are not readable', async (t) => {
  const f = await fixture(t)
  const manager = f.manager()
  const service = new FileCatalogService(manager, f.guard)
  const first = await scan(f, manager)
  const view = manager.getPublishedCatalog(first.taskId)
  const second = manager.start({ workspaceId: f.workspaceId, includeHidden: false })
  manager.cancel(second.taskId)
  assert.equal((await manager.waitForCompletion(second.taskId)).status, 'cancelled')
  assert.deepEqual(snapshotRows(f), [{ task_id: first.taskId, coverage: 'complete' }])
  assert.equal(service.getSummary(f.workspaceId), null)
  assert.throws(() => view.getSummary())
})

test('write failure rolls back old snapshot and sets failed scan state', async (t) => {
  const f = await fixture(t)
  const manager = f.manager()
  const first = await scan(f, manager)
  const oldCount = f.database.connection
    .prepare('SELECT count(*) AS n FROM ff_catalog_v2_entries')
    .get().n
  f.database.connection.exec(
    `CREATE TRIGGER reject_catalog BEFORE INSERT ON ff_catalog_v2_entries BEGIN SELECT RAISE(ABORT,'injected write failure'); END;`
  )
  const second = await scan(f, manager)
  assert.equal(second.status, 'failed')
  assert.equal(second.coverage, null)
  assert.deepEqual(snapshotRows(f), [{ task_id: first.taskId, coverage: 'complete' }])
  assert.equal(
    f.database.connection.prepare('SELECT count(*) AS n FROM ff_catalog_v2_entries').get().n,
    oldCount
  )
  assert.equal(new FileCatalogService(manager, f.guard).getSummary(f.workspaceId), null)
  f.database.connection.exec('DROP TRIGGER reject_catalog')
  assert.equal((await scan(f, manager)).status, 'completed')
})

test('duplicate path or counter mismatch rolls back without losing previous live snapshot', async (t) => {
  const f = await fixture(t)
  const rows = examples(f)
  const view = f.store.publish(f.grant(), synthetic(f, rows), () => {})
  const old = view.getSummary()
  assert.throws(
    () => f.store.publish(f.grant(), synthetic(f, [rows[0], rows[0]]), () => {}),
    /Duplicate relative path/
  )
  const mismatch = synthetic(f, rows)
  mismatch.snapshot.progress.files++
  assert.throws(() => f.store.publish(f.grant(), mismatch, () => {}), /Scan counters do not match/)
  assert.deepEqual(view.getSummary(), old)
})

test('publication authorization failure during insertion rolls back', async (t) => {
  const f = await fixture(t)
  const rows = examples(f)
  const grant = f.grant()
  const old = f.store.publish(grant, synthetic(f, rows), () => {}).getSummary()
  let checks = 0
  assert.throws(
    () =>
      f.store.publish(grant, synthetic(f, rows), () => {
        if (++checks === 5) throw new Error('injected cancellation')
      }),
    /injected cancellation/
  )
  assert.deepEqual(snapshotRows(f), [{ task_id: old.taskId, coverage: 'complete' }])
})

test('reauthorizing same workspace invalidates old view and cannot restore persisted access', async (t) => {
  const f = await fixture(t)
  const manager = f.manager()
  const first = await scan(f, manager)
  const view = manager.getPublishedCatalog(first.taskId)
  const service = new FileCatalogService(manager, f.guard)
  f.workspace.close()
  assert.throws(() => service.getSummary(f.workspaceId), /not authorized/)
  assert.equal((await f.workspace.openDirectory(f.workspaceRoot)).id, f.workspaceId)
  assert.throws(() => view.getSummary())
  assert.equal(service.getSummary(f.workspaceId), null)
  const restartedStore = new SqliteCatalogStore(f.database, f.guard)
  const restartedManager = new ScanManager(f.guard, {}, restartedStore)
  try {
    assert.equal(new FileCatalogService(restartedManager, f.guard).getSummary(f.workspaceId), null)
  } finally {
    restartedManager.dispose()
  }
  assert.deepEqual(snapshotRows(f), [{ task_id: first.taskId, coverage: 'complete' }])
})

test('old memory backend remains compatible and creates no persistent snapshot', async (t) => {
  const f = await fixture(t)
  const manager = f.manager({}, false)
  const task = await scan(f, manager)
  assert.equal(task.status, 'completed')
  assert.equal(manager.getPublishedCatalog(task.taskId), null)
  const service = new FileCatalogService(manager, f.guard)
  assert.equal(service.query(baseQuery(f.workspaceId, task.taskId)).total, 5)
  assert.deepEqual(snapshotRows(f), [])
})

test('database rollback failure poisons managed connection', () => {
  const database = new DatabaseManager(':memory:')
  try {
    const connection = database.connection
    const original = connection.exec.bind(connection)
    connection.exec = (sql) => {
      if (sql === 'ROLLBACK') throw new Error('injected rollback failure')
      return original(sql)
    }
    assert.throws(
      () =>
        database.transaction(() => {
          throw new Error('original write failure')
        }),
      (error) => error instanceof AggregateError && error.errors.length === 2
    )
    assert.throws(() => database.connection, /unusable/)
    connection.exec = original
  } finally {
    database.close()
  }
})

test('protocol accepts 100000 entries and rejects the next offset and oversized page', () => {
  const query = baseQuery(randomUUID(), randomUUID())
  assert.equal(MAX_CATALOG_ENTRIES, 100_000)
  assert.equal(CatalogQuerySchema.safeParse({ ...query, offset: 100_000 }).success, true)
  assert.equal(CatalogQuerySchema.safeParse({ ...query, offset: 100_001 }).success, false)
  assert.equal(CatalogQuerySchema.safeParse({ ...query, limit: 201 }).success, false)
  const page = {
    workspaceId: query.workspaceId,
    taskId: query.taskId,
    coverage: 'complete',
    entries: [],
    total: 100_000,
    offset: 100_000,
    limit: 200,
    nextOffset: null
  }
  assert.equal(CatalogPageSchema.safeParse(page).success, true)
  assert.equal(CatalogPageSchema.safeParse({ ...page, total: 100_001 }).success, false)
})

test('query rejects cross-workspace, stale task and invalid sort; byte statistics stay exact', async (t) => {
  const f = await fixture(t)
  const result = synthetic(f, [
    entry(f, 'large.txt', { size: Number.MAX_SAFE_INTEGER }),
    entry(f, 'other.txt', { size: Number.MAX_SAFE_INTEGER })
  ])
  const view = f.store.publish(f.grant(), result, () => {})
  assert.equal(
    view.getSummary().statistics.totalBytes,
    (2n * BigInt(Number.MAX_SAFE_INTEGER)).toString()
  )
  const q = baseQuery(f.workspaceId, result.snapshot.taskId)
  assert.throws(() => view.query({ ...q, workspaceId: randomUUID() }), /another workspace/)
  assert.throws(() => view.query({ ...q, taskId: randomUUID() }), /version has changed/)
  assert.throws(
    () => view.query({ ...q, sortBy: 'name; DROP TABLE workspaces' }),
    /Invalid catalog query/
  )
  assert.throws(() => view.query({ ...q, minSize: 8, maxSize: 1 }), /Invalid catalog query/)
  assert.equal(view.query(q).total, 2)
})

test('persisted rows survive connection reopen without restoring catalog authority', async (t) => {
  const f = await fixture(t)
  const manager = f.manager()
  const task = await scan(f, manager)
  manager.dispose()
  f.database.close()
  const reopened = new DatabaseManager(f.databasePath)
  try {
    assert.equal(
      reopened.connection.prepare('SELECT task_id FROM ff_catalog_v2_snapshots').get().task_id,
      task.taskId
    )
    const workspace = new WorkspaceManager(new WorkspaceRepository(reopened))
    const guard = new PathGuard(workspace)
    await workspace.restore()
    const fresh = new ScanManager(guard, {}, new SqliteCatalogStore(reopened, guard))
    const service = new FileCatalogService(fresh, guard)
    try {
      assert.throws(() => service.getSummary(f.workspaceId), /not authorized/)
      assert.equal((await workspace.openDirectory(f.workspaceRoot)).id, f.workspaceId)
      assert.equal(service.getSummary(f.workspaceId), null)
    } finally {
      fresh.dispose()
    }
    reopened.connection.prepare('DELETE FROM workspaces WHERE id=?').run(f.workspaceId)
    assert.equal(
      reopened.connection.prepare('SELECT count(*) AS n FROM ff_catalog_v2_snapshots').get().n,
      0
    )
    assert.equal(
      reopened.connection.prepare('SELECT count(*) AS n FROM ff_catalog_v2_entries').get().n,
      0
    )
  } finally {
    reopened.close()
  }
})
