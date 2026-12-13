const assert=require('node:assert/strict')
const {test}=require('node:test')
const {randomUUID}=require('node:crypto')
const {mkdtemp,mkdir,writeFile,realpath,rename,rm}=require('node:fs/promises')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {DatabaseManager,WorkspaceManager,WorkspaceRepository,PathGuard,SqliteCatalogStore,
  ScanManager,FileCatalogService,createScanProgress,compareDiscoverySnapshots,CoreError}=require('../dist/index.js')
const {FileCatalog}=require('../dist/discovery/file_catalog.js')
const {ErrorCode}=require('@fileflow/protocol')

async function fixture(t, memory=false){
  const root=await realpath(await mkdtemp(join(tmpdir(),'ff-async-')))
  const workspaceRoot=join(root,'workspace'); await mkdir(workspaceRoot)
  const db=new DatabaseManager(memory?':memory:':join(root,'catalog.db'))
  const workspace=new WorkspaceManager(new WorkspaceRepository(db)); const selected=await workspace.openDirectory(workspaceRoot)
  const guard=new PathGuard(workspace); const store=new SqliteCatalogStore(db,guard);const managers=[]
  t.after(async()=>{try{for(const m of managers)m.dispose();await Promise.all(managers.map(m=>m.waitForIdle()));db.close()}finally{await rm(root,{recursive:true,force:true})}})
  return {root,workspaceRoot,db,workspace,guard,store,id:selected.id,grant:()=>guard.captureAuthorization(selected.id),
    manager(){const m=new ScanManager(guard,{},store);managers.push(m);return m}}
}
function entry(f,path,overrides={}){return {workspaceId:f.id,relativePath:path,name:path.split('/').at(-1),kind:'file',category:'document',extension:'txt',size:3,hidden:false,modifiedAt:'2026-01-01T00:00:00.000Z',createdAt:null,...overrides}}
function result(f,entries,coverage='complete'){
  const now=new Date().toISOString(); const files=entries.filter(e=>e.kind==='file').length
  return {entries,snapshot:{taskId:randomUUID(),workspaceId:f.id,includeHidden:false,status:'completed',coverage,startedAt:now,finishedAt:now,error:null,progress:{...createScanProgress(),examinedEntries:entries.length,files,directories:entries.length-files}}}
}
function rows(f){return f.db.connection.prepare('SELECT task_id,coverage,state FROM ff_catalog_v2_snapshots WHERE workspace_id=? ORDER BY state,coverage').all(f.id).map(r=>({...r}))}
function published(f){return rows(f).filter(r=>r.state==='published')}
function count(f,id){return f.db.connection.prepare('SELECT count(*) AS n FROM ff_catalog_v2_entries WHERE task_id=?').get(id).n}
function query(f,r,extra={}){return {workspaceId:f.id,taskId:r.snapshot.taskId,sortBy:'name',sortDirection:'asc',directoriesFirst:true,offset:0,limit:100,...extra}}
function many(f,n){return Array.from({length:n},(_,i)=>entry(f,`f-${String(i).padStart(5,'0')}.txt`,{size:i}))}
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}}

test('staged batches remain unpublished until final commit; second publication is rejected',async t=>{
  const f=await fixture(t);const grant=f.grant();const old=result(f,[entry(f,'old.txt')]);const view=await f.store.publishAsync(grant,old,()=>{})
  const next=result(f,many(f,600));let observed=false;const ready=deferred();const gate=deferred()
  const writing=f.store.publishAsync(grant,next,()=>{},async()=>{observed=true;ready.resolve();await gate.promise})
  // Avoid an unhandled rejection if a test assertion fails before releasing gate.
  writing.catch(()=>{})
  try{
    await Promise.race([ready.promise,writing]);assert.equal(observed,true)
    assert.equal(count(f,next.snapshot.taskId),600)
    assert.equal(published(f)[0].task_id,old.snapshot.taskId)
    assert.equal(view.getSummary().taskId,old.snapshot.taskId)
    await assert.rejects(f.store.publishAsync(grant,result(f,[]),()=>{}),/already running/)
  }finally{gate.resolve()}
  const updated=await writing
  assert.equal(updated.getSummary().statistics.totalFiles,600)
  assert.throws(()=>view.getSummary(),/version has changed/)
  assert.equal(rows(f).find(r=>r.task_id===old.snapshot.taskId).state,'retired')
})

test('cancellation after the first acknowledged batch removes staging and keeps the old live view',async t=>{
  const f=await fixture(t);const grant=f.grant();const old=result(f,[entry(f,'old.txt')]);const previous=await f.store.publishAsync(grant,old,()=>{})
  const next=result(f,many(f,800));let sawCommittedBatch=false
  await assert.rejects(f.store.publishAsync(grant,next,()=>{
    if(count(f,next.snapshot.taskId)>0){sawCommittedBatch=true;throw new CoreError(ErrorCode.CANCELLED,'cancelled during staging')}
  }),/cancelled during staging/)
  assert.equal(sawCommittedBatch,true);assert.equal(count(f,next.snapshot.taskId),0)
  assert.deepEqual(rows(f),[{task_id:old.snapshot.taskId,coverage:'complete',state:'published'}])
  assert.equal(previous.getSummary().taskId,old.snapshot.taskId)
})

test('revocation in the final async barrier prevents publication, including same-ID reauthorization',async t=>{
  const f=await fixture(t);const grant=f.grant();const old=result(f,[entry(f,'old.txt')]);await f.store.publishAsync(grant,old,()=>{})
  const next=result(f,many(f,300))
  await assert.rejects(f.store.publishAsync(grant,next,()=>{},async()=>{
    f.workspace.close();await f.workspace.openDirectory(f.workspaceRoot)
  }),/authorization|authorized/i)
  assert.equal(f.grant()===grant,false);assert.equal(count(f,next.snapshot.taskId),0)
  assert.equal(published(f)[0].task_id,old.snapshot.taskId)
})

test('late batch duplicate rolls back staging without deleting previous complete',async t=>{
  const f=await fixture(t);const old=result(f,[entry(f,'old.txt')]);await f.store.publishAsync(f.grant(),old,()=>{})
  const entries=many(f,600);entries[500]=entries[0];const next=result(f,entries)
  await assert.rejects(f.store.publishAsync(f.grant(),next,()=>{}),/Duplicate/)
  assert.equal(count(f,next.snapshot.taskId),0);assert.equal(published(f)[0].task_id,old.snapshot.taskId)
})

test('retired and abandoned staging are reclaimed on next publication, partial keeps complete',async t=>{
  const f=await fixture(t);const old=result(f,many(f,300));await f.store.publishAsync(f.grant(),old,()=>{})
  const partial=result(f,many(f,10),'partial');await f.store.publishAsync(f.grant(),partial,()=>{})
  assert.equal(published(f).length,2)
  const next=result(f,many(f,20));await f.store.publishAsync(f.grant(),next,()=>{})
  assert.equal(published(f).length,1);assert.equal(rows(f).filter(r=>r.state==='retired').length,2)
  const abandoned=randomUUID();f.db.connection.prepare("INSERT INTO ff_catalog_v2_snapshots VALUES(?,?,?,?,'staging')").run(abandoned,f.id,'partial','{}')
  const last=result(f,many(f,5));await f.store.publishAsync(f.grant(),last,()=>{})
  assert.equal(rows(f).some(r=>[old.snapshot.taskId,partial.snapshot.taskId,abandoned].includes(r.task_id)),false)
  assert.equal(published(f)[0].task_id,last.snapshot.taskId)
})

test('async store agrees with original FileCatalog for mixed ordering, deep pages and Unicode',async t=>{
  const f=await fixture(t,true)
  const entries=[entry(f,'folder',{kind:'directory',category:'directory',extension:'',size:null}),entry(f,'folder/Ａ.txt'),entry(f,'folder/a.txt'),entry(f,'folder/ﬃ.txt'),entry(f,'folder/😀.txt'),...many(f,400)]
  const r=result(f,entries);const actual=await f.store.publishAsync(f.grant(),r,()=>{});const expected=new FileCatalog(r)
  assert.deepEqual(actual.getSummary(),expected.getSummary());assert.deepEqual(actual.readAll(),entries)
  for(const sortBy of ['name','relativePath','size','modifiedAt'])for(const sortDirection of ['asc','desc'])for(const directoriesFirst of [true,false])for(const filter of [{},{extension:'TXT'},{search:'Ａ'},{search:'FFI'},{minSize:100,maxSize:200},{kind:'directory'}])for(const offset of [0,1,200,399,500]){
    const q=query(f,r,{sortBy,sortDirection,directoriesFirst,offset,limit:7,...filter});assert.deepEqual(actual.query(q),expected.query(q),JSON.stringify(q))
  }
})

test('ScanManager remains running through staging, dispose waits and does not publish after cancellation',async t=>{
  const f=await fixture(t);await writeFile(join(f.workspaceRoot,'a.txt'),'a')
  const manager=f.manager();const service=new FileCatalogService(manager,f.guard)
  const first=manager.start({workspaceId:f.id,includeHidden:false});assert.equal((await manager.waitForCompletion(first.taskId)).status,'completed')
  const ready=deferred();const gate=deferred();const original=f.store.publishAsync.bind(f.store)
  f.store.publishAsync=(grant,r,assertCurrent,beforeCommit)=>original(grant,r,assertCurrent,async()=>{ready.resolve();await gate.promise;await beforeCommit?.()})
  const second=manager.start({workspaceId:f.id,includeHidden:false});const done=manager.waitForCompletion(second.taskId);done.catch(()=>{})
  try{
    await Promise.race([ready.promise,done]);assert.equal(manager.getSnapshot(second.taskId).status,'running');assert.equal(service.getSummary(f.id),null)
    manager.cancel(second.taskId);assert.equal(manager.getSnapshot(second.taskId).status,'cancelling')
  }finally{gate.resolve()}
  assert.equal((await done).status,'cancelled');assert.equal(published(f)[0].task_id,first.taskId)
  manager.dispose();await manager.waitForIdle()
})

test('root substitution after scan but before commit is denied by real PathGuard',async t=>{
  const f=await fixture(t);await writeFile(join(f.workspaceRoot,'a.txt'),'a');const manager=f.manager()
  const first=manager.start({workspaceId:f.id,includeHidden:false});assert.equal((await manager.waitForCompletion(first.taskId)).status,'completed')
  const original=f.store.publishAsync.bind(f.store)
  f.store.publishAsync=(grant,r,active,beforeCommit)=>original(grant,r,active,async()=>{
    await rename(f.workspaceRoot,join(f.root,'old-workspace'));await mkdir(f.workspaceRoot);await beforeCommit?.()
  })
  const next=manager.start({workspaceId:f.id,includeHidden:false});assert.equal((await manager.waitForCompletion(next.taskId)).status,'failed')
  assert.equal(published(f)[0].task_id,first.taskId)
})

test('delta reports observed metadata changes, not content identity; partial cannot infer absence',async t=>{
  const f=await fixture(t,true);const grant=f.grant();const scopeKey='same-host-policy';const check=g=>f.guard.assertAuthorization(g)
  const before=result(f,[entry(f,'same.txt'),entry(f,'gone.txt'),entry(f,'changed.txt')]);const after=result(f,[entry(f,'same.txt'),entry(f,'added.txt'),entry(f,'changed.txt',{size:4})]);const input=r=>({result:r,scopeKey,grant})
  const d=compareDiscoverySnapshots(input(before),input(after),check,2)
  assert.deepEqual([d.added,d.changed,d.unchanged,d.absent,d.absenceReliable],[1,1,1,1,true]);assert.equal(d.samples.length,2)
  const partial=result(f,[entry(f,'same.txt')],'partial');assert.equal(compareDiscoverySnapshots(input(before),input(partial),check).absent,0)
  assert.equal(compareDiscoverySnapshots(input(before),input(partial),check).absenceReliable,false)
  assert.equal(compareDiscoverySnapshots(input(partial),input(after),check).additionReliable,false)
})

test('delta rejects scope changes, duplicate paths and invalid authorization',async t=>{
  const f=await fixture(t,true);const grant=f.grant();const before=result(f,[entry(f,'same.txt')]);const after=result(f,[entry(f,'new.txt')]);const input=r=>({result:r,scopeKey:'same',grant});const check=g=>f.guard.assertAuthorization(g)
  assert.throws(()=>compareDiscoverySnapshots(input(before),{...input(after),scopeKey:'other'},check),/Incompatible/)
  assert.throws(()=>compareDiscoverySnapshots(input(before),input(result(f,[entry(f,'dup.txt'),entry(f,'dup.txt')])),check),/Duplicate/)
  f.workspace.close();assert.throws(()=>compareDiscoverySnapshots(input(before),input(after),check),/authorized/)
})

test('dispose during staging keeps waitForIdle pending until publication cleanup settles',async t=>{
  const f=await fixture(t);await writeFile(join(f.workspaceRoot,'a.txt'),'a');const manager=f.manager()
  const ready=deferred();const gate=deferred();const original=f.store.publishAsync.bind(f.store)
  f.store.publishAsync=(grant,r,active,beforeCommit)=>original(grant,r,active,async()=>{ready.resolve();await gate.promise;await beforeCommit?.()})
  const task=manager.start({workspaceId:f.id,includeHidden:false});const initiallyIdle=manager.waitForIdle()
  let done=false;try{
    await Promise.race([ready.promise,initiallyIdle]);assert.equal(rows(f).some(r=>r.task_id===task.taskId&&r.state==='staging'),true)
    manager.dispose();const idle=manager.waitForIdle().then(()=>{done=true})
    await new Promise(resolve=>setImmediate(resolve));assert.equal(done,false)
    gate.resolve();await idle;assert.equal(done,true)
  }finally{gate.resolve();await initiallyIdle}
  assert.equal(rows(f).length,0)
})

test('scope key is stable across rule order and changes when scan scope changes',()=>{
  const {createDiscoveryScopeKey}=require('../dist/index.js')
  const a={kind:'directory-name',value:'node_modules'},b={kind:'relative-path',value:'QQ/Emoji'}
  assert.equal(createDiscoveryScopeKey({exclusions:[a,b]},false),createDiscoveryScopeKey({exclusions:[b,a]},false))
  assert.notEqual(createDiscoveryScopeKey({},false),createDiscoveryScopeKey({},true))
  assert.notEqual(createDiscoveryScopeKey({},false),createDiscoveryScopeKey({maxEntries:100000},false))
  assert.notEqual(createDiscoveryScopeKey({},false),createDiscoveryScopeKey({},false,'directory-context'))
})

test('cancel with failed staging cleanup reports failed and a subsequent scan recovers',async t=>{
  const f=await fixture(t);await writeFile(join(f.workspaceRoot,'a.txt'),'a');const manager=f.manager();const ready=deferred();const gate=deferred()
  const original=f.store.publishAsync.bind(f.store)
  f.store.publishAsync=(grant,r,active,beforeCommit)=>original(grant,r,active,async()=>{ready.resolve();await gate.promise;await beforeCommit?.()})
  const task=manager.start({workspaceId:f.id,includeHidden:false});const done=manager.waitForCompletion(task.taskId);done.catch(()=>{})
  try{
    await Promise.race([ready.promise,done]);assert.equal(rows(f).find(r=>r.task_id===task.taskId).state,'staging')
    f.db.connection.exec("CREATE TRIGGER reject_staging_prune BEFORE DELETE ON ff_catalog_v2_entries BEGIN SELECT RAISE(ABORT,'injected cleanup failure'); END;")
    manager.cancel(task.taskId)
  }finally{gate.resolve()}
  assert.equal((await done).status,'failed');assert.equal(published(f).length,0)
  assert.equal(rows(f).find(r=>r.task_id===task.taskId).state,'staging')
  f.db.connection.exec('DROP TRIGGER reject_staging_prune');f.store.publishAsync=original
  const next=manager.start({workspaceId:f.id,includeHidden:false});assert.equal((await manager.waitForCompletion(next.taskId)).status,'completed')
  assert.equal(rows(f).some(r=>r.task_id===task.taskId),false)
})
