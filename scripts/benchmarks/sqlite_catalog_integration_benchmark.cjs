// Measures the production v2 backend on synthetic metadata, NOT filesystem scan time.
const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')
const { randomUUID } = require('node:crypto')
const { mkdtemp, mkdir, realpath, rm, stat } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { DatabaseManager, WorkspaceRepository, WorkspaceManager, PathGuard,
  SqliteCatalogStore, createScanProgress } = require('../../packages/core/dist/index.js')
const { FileCatalog } = require('../../packages/core/dist/discovery/file_catalog.js')
const mib = n => n / 1024 / 1024
function measure(fn) { const start=performance.now(); const value=fn(); return {value,ms:performance.now()-start} }
function timings(fn) {
  const samples=Array.from({length:5},()=>measure(fn).ms).sort((a,b)=>a-b)
  return {medianMs:samples[2],minMs:samples[0],maxMs:samples[4],samplesMs:samples}
}
async function main() {
  const files=Number(process.argv[2]??'100000')
  assert.ok(Number.isSafeInteger(files)&&files>=1&&files<=100_000,'files must be 1..100000')
  const root=await realpath(await mkdtemp(join(tmpdir(),'fileflow-catalog-v2-bench-')))
  let database
  try {
    const workspaceRoot=join(root,'workspace')
    await mkdir(workspaceRoot)
    const dbPath=join(root,'catalog.db')
    database=new DatabaseManager(dbPath)
    const manager=new WorkspaceManager(new WorkspaceRepository(database))
    const workspace=await manager.openDirectory(workspaceRoot)
    const guard=new PathGuard(manager)
    const grant=guard.captureAuthorization(workspace.id)
    const store=new SqliteCatalogStore(database,guard)
    const now=new Date().toISOString()
    const entries=Array.from({length:files},(_,i)=>{
      const extension=i%2===0?'txt':'png'
      const name=`file-${String(i).padStart(6,'0')}.${extension}`
      return {workspaceId:workspace.id,relativePath:`folder-${i%100}/${name}`,name,
        kind:'file',category:extension==='txt'?'document':'image',extension,size:i+1,hidden:false,modifiedAt:now,createdAt:null}
    })
    const snapshot={taskId:randomUUID(),workspaceId:workspace.id,includeHidden:true,status:'completed',coverage:'complete',startedAt:now,finishedAt:now,error:null,
      progress:{...createScanProgress(),examinedEntries:files,files,directories:0}}
    const result={snapshot,entries}
    const rssBeforeMiB=mib(process.memoryUsage().rss)
    const write=measure(()=>store.publish(grant,result,()=>{}))
    const sql=write.value
    const rssAfterPublishMiB=mib(process.memoryUsage().rss)
    const checkpoint=measure(()=>database.connection.exec('PRAGMA wal_checkpoint(TRUNCATE)'))
    const dbMiB=mib((await stat(dbPath)).size)
    const mem=measure(()=>new FileCatalog(result))
    const rssAfterMemoryBuildMiB=mib(process.memoryUsage().rss)
    assert.deepEqual(sql.getSummary(),mem.value.getSummary())
    const base={workspaceId:workspace.id,taskId:snapshot.taskId,sortBy:'name',sortDirection:'asc',directoriesFirst:false,offset:0,limit:100}
    const cases=[['first-page',base],['category',{...base,category:'document'}],['extension',{...base,extension:'PNG'}],['search',{...base,search:'file-000'}],
      ['size-desc',{...base,sortBy:'size',sortDirection:'desc'}],['deep-offset',{...base,offset:Math.max(0,files-100)}]]
    const queries={}
    for(const [name,query] of cases){
      assert.deepEqual(sql.query(query),mem.value.query(query))
      queries[name]={sqlite:timings(()=>sql.query(query)),memory:timings(()=>mem.value.query(query))}
    }
    const report={environment:{node:process.version,platform:process.platform,arch:process.arch},files,
      sqlitePublishMs:write.ms,checkpointMs:checkpoint.ms,memoryBuildMs:mem.ms,dbMiB,
      rssBeforeMiB,rssAfterPublishMiB,rssAfterMemoryBuildMiB,queries,
      note:'Synthetic entries; sequential same-process timings, RSS snapshots not peak; no filesystem discovery or Electron IPC.'}
    console.log(JSON.stringify(report,null,2))
  } finally {
    try { database?.close() } finally { await rm(root,{recursive:true,force:true}) }
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
