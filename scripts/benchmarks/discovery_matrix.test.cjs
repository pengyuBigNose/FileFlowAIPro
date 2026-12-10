'use strict'
const { test }=require('node:test')
const assert=require('node:assert/strict')
const {assertResourceMetrics,validateReport,median,runBudgetedTrial}=require('./discovery_benchmark_support.cjs')
const {parseConfig,plan}=require('./discovery_matrix.cjs')
const {AsyncLocalStorage}=require('node:async_hooks')
const expected={shape:'wide',files:1000,concurrency:4,directoryConcurrency:4,ioConcurrency:8,runs:3,profile:'off',rootValidation:'directory-context'}
function pool(capacity){return {capacity,maxWaiters:256,active:0,waiting:0,peakActive:1,peakWaiting:1,acquired:10,released:10,queued:1,cancelled:0,rejectedFull:0}}
function metrics(b=8){return {healthy:true,closeFailures:0,lastCloseFailureKind:null,io:pool(b),traversal:pool(8),validation:pool(16),cleanup:pool(1)}}
function report(){return {schemaVersion:1,benchmark:'fileflow-discovery-baseline',reportId:'synthetic',options:{...expected},scanPolicy:{concurrency:4,directoryConcurrency:4},dataset:{shape:'wide',files:1000,directories:10,entries:1010,depth:1,totalBytes:'128000'},summary:{medianScanMs:900},trials:[1000,800,900].map((elapsedMs,i)=>({trial:i+1,scan:{status:'completed',coverage:'complete',elapsedMs,progress:{examinedEntries:1010,files:1000,directories:10,scannedDirectories:11,hiddenSkipped:0,depthLimitedDirectories:0,entryLimitReached:false,issues:[]}},resources:{memory:{sampledPeakRSSBytes:104857600},cpu:{utilizationPercent:150}},catalog:{buildMs:3,statistics:{totalEntries:1010,totalFiles:1000,totalDirectories:10,totalBytes:'128000',hiddenEntries:0}},directory:{elapsedMs:10},operations:[],resourceBudget:metrics()}))}}
test('matrix counts and combined concurrency',()=>{assert.equal(plan('tune',3,[4,4,16],[4,4,16]).length,10);assert.equal(plan('scale',3,[4,4,16],[4,4,16]).length,2);assert.equal(plan('smoke',3,[4,4,16],[4,4,16])[0].runs,1);assert.throws(()=>parseConfig('C8-D4-B16'));assert.deepEqual(parseConfig('C4-D4-B8'),[4,4,8])})
test('median and derived metrics',()=>{assert.equal(median([4,2]),3);const r=validateReport(report(),expected);assert.equal(r.scanMs,900);assert.equal(r.rssMiB,100);assert.equal(r.ioPeak,1)})
test('missing resource metrics rejected',()=>{const r=report();delete r.trials[0].resourceBudget;assert.throws(()=>validateReport(r,expected),/Missing resourceBudget/)})
test('resource leakage rejected',()=>{const r=metrics();r.io.active=1;assert.throws(()=>assertResourceMetrics(r,8),/active resources remain/)})
test('peak capacity violation rejected',()=>{const r=metrics();r.io.peakActive=9;assert.throws(()=>assertResourceMetrics(r,8),/peak capacity exceeded/)})
test('resource failure rejected',()=>{const r=metrics();r.healthy=false;assert.throws(()=>assertResourceMetrics(r,8),/unhealthy/)})
test('zero observations rejected',()=>{const r=metrics();r.io.acquired=r.io.released=r.io.peakActive=0;assert.throws(()=>assertResourceMetrics(r,8),/no observed activity/)})
test('wrong budget rejected',()=>{assert.throws(()=>assertResourceMetrics(metrics(),16),/Actual I\/O capacity/)})
test('incomplete coverage rejected',()=>{const r=report();r.trials[0].scan.coverage='partial';assert.throws(()=>validateReport(r,expected))})
test('missing entries rejected',()=>{const r=report();r.trials[1].scan.progress.files--;assert.throws(()=>validateReport(r,expected))})
test('wrong summary rejected',()=>{const r=report();r.summary.medianScanMs=1;assert.throws(()=>validateReport(r,expected),/median mismatch/)})
test('profiler verifies both context and root optimization',()=>{const e={...expected,profile:'on'};const r=report();r.options.profile='on';for(const t of r.trials)t.operations=[{operation:'path.check',calls:2},{operation:'directory.context.child',calls:1},{operation:'workspace.root.access',calls:4}];validateReport(r,e);r.trials[0].operations.pop();assert.throws(()=>validateReport(r,e),/Root access/)})
test('budget wrapper awaits whole trial in isolated context',async()=>{const als=new AsyncLocalStorage();class ResourceBudget{constructor(o){this.b=o.ioConcurrency}getMetrics(){return metrics(this.b)}}const core={ResourceBudget,runWithResourceBudget:(b,f)=>als.run(b,f)};const t=await runBudgetedTrial(core,expected,async()=>{await Promise.resolve();assert.equal(als.getStore().b,8);return {trial:1}});assert.equal(t.resourceBudget.io.capacity,8);assert.equal(als.getStore(),undefined)})
