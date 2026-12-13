'use strict'
// Real filesystem scan + SQLite publication. Generates only temporary test data.
const assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks')
const {randomUUID}=require('node:crypto')
const {mkdtemp,mkdir,writeFile,realpath,rm}=require('node:fs/promises')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {DatabaseManager,WorkspaceRepository,WorkspaceManager,PathGuard,DirectoryScanner,createScanProfile,
  SqliteCatalogStore,ResourceBudget,runWithResourceBudget}=require('../../packages/core/dist/index.js')
function args(){
  const result={files:1000,cache:0,exclude:false,shape:'wide',validation:'strict'}
  for(const raw of process.argv.slice(2)){
    const match=/^--(files|cache|exclude|shape|validation)=(.+)$/.exec(raw);assert.ok(match,`Invalid argument: ${raw}`)
    const [,key,value]=match
    if(key==='files'||key==='cache'){assert.ok(/^\d+$/.test(value));result[key]=Number(value);assert.ok(Number.isSafeInteger(result[key])&&result[key]>=0&&result[key]<=100000)}
    else if(key==='exclude'){assert.ok(['0','1'].includes(value));result.exclude=value==='1'}
    else result[key]=value
  }
  assert.ok(result.files>0&&['wide','deep'].includes(result.shape));assert.ok(['strict','directory-context'].includes(result.validation));assert.ok(!result.exclude||result.cache>0)
  return result
}
async function populate(root,files,shape){
  let directories=0
  const groupSize=shape==='wide'?1000:10
  for(let offset=0;offset<files;offset+=groupSize){
    let path=join(root,`group-${offset}`);await mkdir(path);directories++
    if(shape==='deep'){for(let depth=1;depth<10;depth++){path=join(path,`level-${depth}`);await mkdir(path);directories++}}
    const end=Math.min(files,offset+groupSize)
    for(let batch=offset;batch<end;batch+=64)await Promise.all(Array.from({length:Math.min(64,end-batch)},(_,i)=>writeFile(join(path,`f-${batch+i}.txt`),'12345678',{flag:'wx'})))
  }
  return directories
}
function verifyBudget(metrics){assert.equal(metrics.healthy,true);assert.equal(metrics.closeFailures,0);for(const pool of ['io','traversal','validation','cleanup']){const m=metrics[pool];assert.equal(m.active,0);assert.equal(m.waiting,0);assert.equal(m.acquired,m.released);assert.ok(m.peakActive<=m.capacity);assert.equal(m.rejectedFull,0);assert.equal(m.cancelled,0);assert.ok(m.peakWaiting<=m.maxWaiters)}}
async function main(){
  const options=args();const group=options.shape==='wide'?1000:10
  const retainedDirs=Math.ceil(options.files/group)*(options.shape==='wide'?1:10)
  const expected=options.files+retainedDirs+(options.cache?(options.exclude?1:options.cache+Math.ceil(options.cache/1000)+1):0)
  assert.ok(expected<=100000,'Non-excluded input must fit 100000 enumeration budget; excluded cache subtree may be larger')
  const root=await realpath(await mkdtemp(join(tmpdir(),'ff-large-discovery-')));let db
  try{
    const workspaceRoot=join(root,'workspace');await mkdir(workspaceRoot);const generation=performance.now()
    assert.equal(await populate(workspaceRoot,options.files,options.shape),retainedDirs)
    let cacheDirs=0
    if(options.cache){const cacheRoot=join(workspaceRoot,'cache');await mkdir(cacheRoot);cacheDirs=1+await populate(cacheRoot,options.cache,'wide')}
    const generationMs=performance.now()-generation
    db=new DatabaseManager(join(root,'catalog.db'));const workspace=new WorkspaceManager(new WorkspaceRepository(db));const selected=await workspace.openDirectory(workspaceRoot)
    const guard=new PathGuard(workspace,[],options.validation);const grant=guard.captureAuthorization(selected.id)
    const policy=createScanProfile('large',{directoryConcurrency:4,...(options.exclude?{exclusions:[{kind:'relative-path',value:'cache'}]}:{})})
    const scanner=new DirectoryScanner(guard,policy);const budget=new ResourceBudget({ioConcurrency:8});const startedAt=new Date().toISOString();const start=performance.now()
    const outcome=await runWithResourceBudget(budget,()=>scanner.scan({workspaceId:selected.id,includeHidden:false},grant))
    const scanMs=performance.now()-start;const retainedFiles=options.files+(options.exclude?0:options.cache),directories=retainedDirs+(options.exclude?0:cacheDirs)
    assert.equal(outcome.coverage,options.exclude?'partial':'complete');assert.equal(outcome.progress.files,retainedFiles);assert.equal(outcome.progress.directories,directories);assert.equal(outcome.entries.length,retainedFiles+directories);assert.equal(outcome.progress.examinedEntries,expected);assert.equal(outcome.progress.issues.length,0);assert.equal(outcome.progress.entryLimitReached,false);assert.equal(outcome.progress.hiddenSkipped,0);assert.equal(outcome.progress.depthLimitedDirectories,0);assert.equal(outcome.progress.scannedDirectories,directories+1)
    if(options.exclude){assert.equal(outcome.exclusions.skippedDirectories,1);assert.deepEqual(outcome.capacity.reasons,['exclusions'])}
    const taskId=randomUUID();const result={entries:outcome.entries,snapshot:{taskId,workspaceId:selected.id,includeHidden:false,status:'completed',coverage:outcome.coverage,startedAt,finishedAt:new Date().toISOString(),progress:outcome.progress,error:null}}
    const store=new SqliteCatalogStore(db,guard);const publishStart=performance.now();const view=await runWithResourceBudget(budget,()=>store.publishAsync(grant,result,()=>{},async()=>{await guard.check(selected.id,'.','list-directory',grant)}));const publishMs=performance.now()-publishStart
    const summary=view.getSummary();assert.equal(summary.statistics.totalFiles,retainedFiles);assert.equal(summary.statistics.totalBytes,String(retainedFiles*8));assert.equal(summary.statistics.totalEntries,outcome.entries.length)
    const q={workspaceId:selected.id,taskId,sortBy:'name',sortDirection:'asc',directoriesFirst:true,offset:0,limit:100};const queryStart=performance.now();const page=view.query(q);const firstPageMs=performance.now()-queryStart;assert.equal(page.total,outcome.entries.length)
    const resources=budget.getMetrics();verifyBudget(resources)
    console.log(JSON.stringify({environment:{node:process.version,platform:process.platform,arch:process.arch},options,policy,generationMs,scanMs,publishMs,firstPageMs,coverage:outcome.coverage,progress:outcome.progress,capacity:outcome.capacity,exclusions:outcome.exclusions??null,statistics:summary.statistics,resources,status:'passed',note:'Real temp filesystem; strict or explicitly experimental directory-context; excludes dataset construction and SQLite publication from scan time.'},null,2))
  }finally{try{db?.close()}finally{await rm(root,{recursive:true,force:true})}}
}
main().catch(error=>{console.error(error);process.exitCode=1})
