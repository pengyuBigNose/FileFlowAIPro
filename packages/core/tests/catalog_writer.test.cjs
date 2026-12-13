const assert = require('node:assert/strict')
const { test } = require('node:test')
const { mkdtemp, rm } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomUUID } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')
const { DatabaseManager } = require('../dist/storage/database.js')
const { CatalogBatchWriter, CATALOG_BATCH_SIZE } = require('../dist/discovery/catalog_batch_writer.js')

async function fixture(t, memory = false) {
  const root = await mkdtemp(join(tmpdir(), 'ff-writer-'))
  const db = new DatabaseManager(memory ? ':memory:' : join(root,'catalog.db'))
  const writers = []
  t.after(async () => {
    try { for (const writer of writers) await writer.close() }
    finally { try { db.close() } finally { await rm(root,{recursive:true,force:true}) } }
  })
  const workspaceId = randomUUID()
  db.connection.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?)').run(workspaceId,'test',root,'time','time')
  function stage(state='staging', coverage='complete') {
    const taskId = randomUUID()
    db.connection.prepare('INSERT INTO ff_catalog_v2_snapshots VALUES(?,?,?,?,?)').run(taskId,workspaceId,coverage,'{}',state)
    return taskId
  }
  function writer() { const w = new CatalogBatchWriter(db); writers.push(w); return w }
  return { db, root, workspaceId, stage, writer }
}
function row(taskId,i) { return [taskId,`path-${i}`,i,`name-${i}`,`path-${i}`,'file','document','txt',1,0,'{}'] }
function count(f,taskId) { return f.db.connection.prepare('SELECT count(*) AS n FROM ff_catalog_v2_entries WHERE task_id=?').get(taskId).n }

test('file-backed worker commits multiple bounded batches and closes cleanly', async t => {
  const f=await fixture(t); const id=f.stage(); const writer=f.writer()
  assert.equal(await writer.run({kind:'insert',taskId:id,rows:Array.from({length:CATALOG_BATCH_SIZE},(_,i)=>row(id,i))}),CATALOG_BATCH_SIZE)
  assert.equal(await writer.run({kind:'insert',taskId:id,rows:[row(id,CATALOG_BATCH_SIZE)]}),1)
  await writer.close()
  assert.equal(count(f,id),CATALOG_BATCH_SIZE+1)
  assert.equal(f.db.connection.prepare('SELECT state FROM ff_catalog_v2_snapshots WHERE task_id=?').get(id).state,'staging')
})

test('duplicate within a batch rolls back that whole batch, not earlier batches', async t => {
  const f=await fixture(t); const id=f.stage(); const writer=f.writer()
  await writer.run({kind:'insert',taskId:id,rows:[row(id,0)]})
  await assert.rejects(writer.run({kind:'insert',taskId:id,rows:[row(id,1),row(id,0)]}),/Duplicate/)
  assert.equal(count(f,id),1)
  assert.equal(await writer.run({kind:'insert',taskId:id,rows:[row(id,2)]}),1)
})

test('pruning is bounded and never deletes a published generation', async t => {
  const f=await fixture(t); const id=f.stage(); const live=f.stage('published'); const w=f.writer()
  await w.run({kind:'insert',taskId:id,rows:Array.from({length:CATALOG_BATCH_SIZE},(_,i)=>row(id,i))})
  await w.run({kind:'insert',taskId:id,rows:[row(id,CATALOG_BATCH_SIZE)]})
  await assert.rejects(w.run({kind:'prune',taskId:live}),/published/)
  assert.equal(await w.run({kind:'prune',taskId:id}),CATALOG_BATCH_SIZE)
  assert.equal(count(f,id),1)
  assert.equal(await w.run({kind:'prune',taskId:id}),1)
  assert.equal(await w.run({kind:'prune',taskId:id}),0)
  assert.equal(f.db.connection.prepare('SELECT state FROM ff_catalog_v2_snapshots WHERE task_id=?').get(id),undefined)
  assert.equal(f.db.connection.prepare('SELECT state FROM ff_catalog_v2_snapshots WHERE task_id=?').get(live).state,'published')
})

test('reject oversized batch, cross-task row and concurrent request', async t => {
  const f=await fixture(t); const id=f.stage(); const other=f.stage(); const w=f.writer()
  await assert.rejects(w.run({kind:'insert',taskId:id,rows:Array.from({length:CATALOG_BATCH_SIZE+1},(_,i)=>row(id,i))}),/Invalid catalog staging batch/)
  await assert.rejects(w.run({kind:'insert',taskId:id,rows:[row(other,0)]}),/Duplicate/)
  const first=w.run({kind:'insert',taskId:id,rows:[row(id,0)]})
  await assert.rejects(w.run({kind:'insert',taskId:id,rows:[row(id,1)]}),/Concurrent/)
  assert.equal(await first,1); assert.equal(count(f,id),1); assert.equal(count(f,other),0)
})

test('memory database path uses managed bounded transaction and rolls back', async t => {
  const f=await fixture(t,true); const id=f.stage(); const w=f.writer()
  await assert.rejects(w.run({kind:'insert',taskId:id,rows:[row(id,0),row(id,0)]}),/Duplicate/)
  assert.equal(count(f,id),0)
  await w.run({kind:'insert',taskId:id,rows:[row(id,0)]})
  assert.equal(count(f,id),1)
})

test('migration from a populated schema v2 retains entries, settings and foreign keys', async t => {
  const root=await mkdtemp(join(tmpdir(),'ff-v2-migration-')); t.after(()=>rm(root,{recursive:true,force:true}))
  const path=join(root,'db.sqlite'); const old=new DatabaseSync(path)
  try {
    old.exec(`CREATE TABLE workspaces(id TEXT PRIMARY KEY NOT NULL,name TEXT NOT NULL,root_path TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL,last_opened_at TEXT NOT NULL) STRICT;
      CREATE TABLE workspace_state(id INTEGER PRIMARY KEY CHECK(id=1),active_workspace_id TEXT REFERENCES workspaces(id) ON DELETE SET NULL) STRICT;
      CREATE TABLE app_settings(key TEXT PRIMARY KEY NOT NULL,value TEXT NOT NULL) STRICT;
      CREATE TABLE ff_catalog_v2_snapshots(task_id TEXT PRIMARY KEY NOT NULL,workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,coverage TEXT NOT NULL CHECK(coverage IN ('complete','partial')),summary_json TEXT NOT NULL,UNIQUE(workspace_id,coverage)) STRICT;
      CREATE TABLE ff_catalog_v2_entries(task_id TEXT NOT NULL REFERENCES ff_catalog_v2_snapshots(task_id) ON DELETE CASCADE,path_key TEXT NOT NULL,ordinal INTEGER NOT NULL,name_key TEXT NOT NULL,search_path TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('file','directory')),category TEXT NOT NULL,extension_key TEXT NOT NULL,size INTEGER,modified_ms INTEGER NOT NULL,entry_json TEXT NOT NULL,PRIMARY KEY(task_id,path_key)) STRICT,WITHOUT ROWID;
      CREATE INDEX ff_catalog_v2_name ON ff_catalog_v2_entries(task_id,name_key,path_key);
      INSERT INTO workspaces VALUES('w','name','/root','now','now'); INSERT INTO workspace_state VALUES(1,'w'); INSERT INTO app_settings VALUES('lang','zh');
      INSERT INTO ff_catalog_v2_snapshots VALUES('t','w','complete','{}'); INSERT INTO ff_catalog_v2_entries VALUES('t','p',0,'n','p','file','document','txt',1,0,'{}'); PRAGMA user_version=2;`)
  } finally {old.close()}
  const db=new DatabaseManager(path)
  try {
    assert.equal(db.connection.prepare('PRAGMA user_version').get().user_version,3)
    assert.equal(db.connection.prepare('SELECT state FROM ff_catalog_v2_snapshots').get().state,'published')
    assert.equal(db.connection.prepare('SELECT count(*) AS n FROM ff_catalog_v2_entries').get().n,1)
    assert.equal(db.connection.prepare('SELECT value FROM app_settings').get().value,'zh')
    assert.deepEqual(db.connection.prepare('PRAGMA foreign_key_check').all(),[])
    assert.throws(()=>db.connection.prepare("INSERT INTO ff_catalog_v2_snapshots VALUES('duplicate','w','complete','{}','published')").run())
    db.connection.prepare("DELETE FROM workspaces WHERE id='w'").run()
    assert.equal(db.connection.prepare('SELECT count(*) AS n FROM ff_catalog_v2_entries').get().n,0)
  } finally { db.close() }
})

test('unexpected worker exit leaves only staging; a fresh writer can recover it',async t=>{
  const f=await fixture(t);const id=f.stage();const w=f.writer()
  await w.run({kind:'insert',taskId:id,rows:[row(id,0)]})
  // Fault injection: the private Worker field is inspected only in this test.
  await w.worker.terminate()
  await assert.rejects(w.run({kind:'insert',taskId:id,rows:[row(id,1)]}),/exited/)
  await w.close()
  assert.equal(count(f,id),1)
  const recovery=f.writer();assert.equal(await recovery.run({kind:'prune',taskId:id}),1)
  assert.equal(await recovery.run({kind:'prune',taskId:id}),0)
  assert.equal(count(f,id),0)
})
