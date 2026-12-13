'use strict'
// Fresh database per backend; synthetic metadata only. No user workspace touched.
const assert=require('node:assert/strict')
const {performance,monitorEventLoopDelay}=require('node:perf_hooks')
const {setTimeout:delay}=require('node:timers/promises')
const {randomUUID}=require('node:crypto')
const {mkdtemp,mkdir,realpath,rm,stat}=require('node:fs/promises')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {DatabaseManager,WorkspaceManager,WorkspaceRepository,PathGuard,SqliteCatalogStore,createScanProgress}=require('../../packages/core/dist/index.js')
const {FileCatalog}=require('../../packages/core/dist/discovery/file_catalog.js')
const mib=n=>n/1048576
const measure=fn=>{const a=performance.now();const value=fn();return {value,ms:performance.now()-a}}
function timings(fn){const samplesMs=Array.from({length:5},()=>measure(fn).ms).sort((a,b)=>a-b);return {samplesMs,medianMs:samplesMs[2],minMs:samplesMs[0],maxMs:samplesMs[4]}}
async function measurePublication(fn){
  const monitor=monitorEventLoopDelay({resolution:10});monitor.enable()
  let last=performance.now(),maxGapMs=0,ticks=0,measuring=false,peakRSS=process.memoryUsage().rss
  const timer=setInterval(()=>{const now=performance.now();if(measuring){maxGapMs=Math.max(maxGapMs,now-last);ticks++;peakRSS=Math.max(peakRSS,process.memoryUsage().rss)}last=now},10)
  try{
    await delay(30);monitor.reset();last=performance.now();measuring=true
    const start=performance.now();const value=await fn();const elapsedMs=performance.now()-start
    peakRSS=Math.max(peakRSS,process.memoryUsage().rss);maxGapMs=Math.max(maxGapMs,performance.now()-last)
    const ticksDuringPublish=ticks
    // Let the delay monitor observe a long synchronous operation before sampling.
    await delay(20);measuring=false
    return {value,elapsedMs,ticksDuringPublish,maxHeartbeatGapMs:maxGapMs,eventLoopP95Ms:ticksDuringPublish>0?monitor.percentile(95)/1e6:null,eventLoopMaxMs:ticksDuringPublish>0?monitor.max/1e6:null,sampledPeakProcessRSSMiB:mib(peakRSS)}
  }finally{clearInterval(timer);monitor.disable()}
}
async function run(root,files,mode){
  const workspaceRoot=join(root,`workspace-${mode}`);await mkdir(workspaceRoot)
  const dbPath=join(root,`${mode}.db`);const db=new DatabaseManager(dbPath)
  try{
    const workspace=new WorkspaceManager(new WorkspaceRepository(db));const selected=await workspace.openDirectory(workspaceRoot)
    const guard=new PathGuard(workspace);const grant=guard.captureAuthorization(selected.id);const store=new SqliteCatalogStore(db,guard)
    const now=new Date().toISOString();const entries=Array.from({length:files},(_,i)=>{const extension=i%2?'png':'txt';const name=`file-${String(i).padStart(6,'0')}.${extension}`;return {workspaceId:selected.id,relativePath:`folder-${i%100}/${name}`,name,kind:'file',category:extension==='txt'?'document':'image',extension,size:i+1,hidden:false,modifiedAt:now,createdAt:null}})
    const result={entries,snapshot:{taskId:randomUUID(),workspaceId:selected.id,includeHidden:true,status:'completed',coverage:'complete',startedAt:now,finishedAt:now,error:null,progress:{...createScanProgress(),examinedEntries:files,files,directories:0}}}
    const rssBeforeMiB=mib(process.memoryUsage().rss)
    const publication=await measurePublication(()=>mode==='worker'?store.publishAsync(grant,result,()=>{}):store.publish(grant,result,()=>{}))
    const {value:view,...metrics}=publication
    const checkpoint=measure(()=>db.connection.exec('PRAGMA wal_checkpoint(TRUNCATE)'))
    const dbMiB=mib((await stat(dbPath)).size)
    const memory=measure(()=>new FileCatalog(result));assert.deepEqual(view.getSummary(),memory.value.getSummary())
    const base={workspaceId:selected.id,taskId:result.snapshot.taskId,sortBy:'name',sortDirection:'asc',directoriesFirst:false,offset:0,limit:100}
    const cases=[['first-page',base],['category',{...base,category:'document'}],['extension',{...base,extension:'PNG'}],['search',{...base,search:'file-000'}],['size-desc',{...base,sortBy:'size',sortDirection:'desc'}],['deep-offset',{...base,offset:Math.max(0,files-100)}],['directory-first',{...base,directoriesFirst:true}]]
    const queries={}
    for(const [name,q] of cases){assert.deepEqual(view.query(q),memory.value.query(q));queries[name]={sqlite:timings(()=>view.query(q)),memory:timings(()=>memory.value.query(q))}}
    assert.deepEqual(db.connection.prepare('PRAGMA foreign_key_check').all(),[])
    return {mode,...metrics,rssBeforeMiB,checkpointMs:checkpoint.ms,dbMiB,memoryBuildMs:memory.ms,queries}
  }finally{db.close()}
}
async function main(){
  const files=Number(process.argv[2]??100000);assert.ok(Number.isSafeInteger(files)&&files>=1&&files<=100000)
  const mode=process.argv[3]??'both';assert.ok(['both','worker','sync'].includes(mode),'mode must be both, worker or sync')
  const root=await realpath(await mkdtemp(join(tmpdir(),'ff-writer-bench-')))
  try{const runs=[];for(const m of mode==='both'?['worker','sync']:[mode])runs.push(await run(root,files,m))
    console.log(JSON.stringify({environment:{node:process.version,platform:process.platform,arch:process.arch},files,runs,note:'Fresh SQLite DB per backend, sequential same process; synthetic metadata; process RSS includes worker and input objects, sampled not exact peak. Event-loop heartbeat is Main analogue, not Electron IPC. FULL synchronous SQLite durability retained. Histogram is null when no timer runs during publish; use maxHeartbeatGapMs for blocked synchronous runs.'},null,2))
  }finally{await rm(root,{recursive:true,force:true})}
}
main().catch(error=>{console.error(error);process.exitCode=1})
