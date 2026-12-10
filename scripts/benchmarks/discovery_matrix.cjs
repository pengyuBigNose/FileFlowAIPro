'use strict'
const assert = require('node:assert/strict')
const { parseArgs } = require('node:util')
const { randomUUID } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { resolve, join } = require('node:path')
const { validateReport } = require('./discovery_benchmark_support.cjs')
const root = resolve(__dirname, '../..')

function parseConfig(text) {
  const m = /^C(\d+)-D(\d+)-B(\d+)$/i.exec(text)
  assert.ok(m, `Invalid config: ${text}; expected C4-D4-B16`)
  const [c,d,b] = m.slice(1).map(Number)
  assert.ok(c>=1 && d>=1 && c*d<=16 && b>=1 && b<=64, `Invalid concurrency budget: ${text}`)
  return [c,d,b]
}
function plan(stage, runs, wide, deep) {
  const row = (shape, files, [concurrency,directoryConcurrency,ioConcurrency], profile='off', rootValidation='directory-context') =>
    ({shape,files,concurrency,directoryConcurrency,ioConcurrency,runs,profile,rootValidation})
  if (stage==='smoke') return [ {...row('wide',200,[4,2,4],'on'),runs:1} ]
  if (stage==='tune') return [
    ...[[4,1,16],[4,4,4],[4,4,8],[4,4,16]].map(c=>row('wide',1000,c)),
    ...[[4,1,16],[4,2,16],[4,4,4],[4,4,8],[4,4,16],[2,2,16]].map(c=>row('deep',1000,c))
  ]
  if (stage==='scale') return [row('wide',10000,wide),row('deep',10000,deep)]
  if (stage==='strict') return ['wide','deep'].flatMap(shape=>[row(shape,1000,[4,1,16],'off','strict'),row(shape,1000,shape==='wide'?wide:deep,'off','strict')])
  throw new Error(`Invalid stage: ${stage}`)
}
function configLabel(r) {return `C${r.concurrency}-D${r.directoryConcurrency}-B${r.ioConcurrency}`}
function csvValue(v) {return '"'+String(v??'').replaceAll('"','""')+'"'}
function saveSummary(dir, manifest) {
  writeFileSync(join(dir,'summary.json'), JSON.stringify(manifest,null,2)+'\n')
  const rows = manifest.completed
  const keys = [...new Set(rows.flatMap(Object.keys))]
  writeFileSync(join(dir,'summary.csv'), '\uFEFF'+[keys.map(csvValue).join(','),...rows.map(r=>keys.map(k=>csvValue(r[k])).join(','))].join('\r\n')+'\r\n')
  const f = n => n.toFixed(2)
  const lines=['# FileFlow Discovery benchmark', '', `Stage: ${manifest.stage}; status: ${manifest.status}`, '', '| Dataset | Mode | Config | Profile | Median ms | Files/s | CPU % | Peak RSS MiB | I/O peak / capacity | Wait peak | Spread % |', '|---|---|---|---|---:|---:|---:|---:|---|---:|---:|']
  for (const r of rows) lines.push(`| ${r.shape}-${r.files} | ${r.rootValidation} | ${configLabel(r)} | ${r.profile} | ${f(r.scanMs)} | ${f(r.filesPerSecond)} | ${f(r.cpuPercent)} | ${f(r.rssMiB)} | ${r.ioPeak}/${r.ioConcurrency} | ${r.ioWaitPeak} | ${f(r.spreadPercent)} |`)
  lines.push('', 'All listed rows passed coverage, counts, and resource balance checks. Resource peaks cover the whole trial; CPU and RSS describe scanning. Spread = (max-min)/median; it is not a confidence interval.', '')
  if (manifest.stage==='tune' && manifest.status==='completed') {
    for (const shape of ['wide','deep']) {
      const group=rows.filter(r=>r.shape===shape).sort((a,b)=>a.scanMs-b.scanMs)
      const fastest=group[0]
      // Within 5% of fastest, prefer lower configured I/O capacity, then lower directory count.
      const candidate=group.filter(r=>r.scanMs<=fastest.scanMs*1.05).sort((a,b)=>a.ioConcurrency-b.ioConcurrency||a.directoryConcurrency-b.directoryConcurrency||a.scanMs-b.scanMs)[0]
      lines.push(`- ${shape}: fastest ${configLabel(fastest)} (${f(fastest.scanMs)} ms); candidate ${configLabel(candidate)} (${f(candidate.scanMs)} ms). Repeat close results before selecting.`)
    }
  }
  if (manifest.error) lines.push('', `Failure: ${manifest.error}`)
  writeFileSync(join(dir,'summary.md'),lines.join('\n')+'\n')
}
function main() {
  const {values}=parseArgs({options:{stage:{type:'string',default:'smoke'},runs:{type:'string',default:'3'},'wide-config':{type:'string',default:'C4-D4-B16'},'deep-config':{type:'string',default:'C4-D4-B16'}},strict:true})
  const runs=Number(values.runs)
  assert.ok(Number.isSafeInteger(runs)&&runs>=1&&runs<=10)
  const matrix=plan(values.stage,runs,parseConfig(values['wide-config']),parseConfig(values['deep-config']))
  const runner=join(__dirname,'discovery_benchmark.cjs')
  assert.ok(existsSync(runner), `Missing existing runner: ${runner}`)
  const dir=join(root,'benchmark-matrix-results',`${values.stage}-${randomUUID()}`)
  mkdirSync(dir,{recursive:true})
  const manifest={schemaVersion:1,stage:values.stage,status:'running',startedAt:new Date().toISOString(),planned:matrix,completed:[]}
  const signatures=new Map(); let environment, revision
  saveSummary(dir,manifest)
  console.log(`[Matrix] Results: ${dir}`)
  try {
    for (const [i,r] of matrix.entries()) {
      const filename=`${i+1}-${r.shape}-${r.files}-${configLabel(r)}-${r.rootValidation}-${r.profile}.json`
      const output=join(dir,filename)
      const args=[runner,`--files=${r.files}`,`--shape=${r.shape}`,`--concurrency=${r.concurrency}`,`--directory-concurrency=${r.directoryConcurrency}`,`--io-concurrency=${r.ioConcurrency}`,`--runs=${r.runs}`,`--profile=${r.profile}`,`--root-validation=${r.rootValidation}`]
      console.log(`[Matrix] ${i+1}/${matrix.length}: ${filename}`)
      const child=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit',env:{...process.env,FILEFLOW_MATRIX_REPORT:output}})
      if(child.error) throw child.error
      assert.equal(child.status,0,`Runner failed: ${child.signal??child.status}`)
      assert.ok(existsSync(output),'Runner did not call writeMatrixReport(report); see README')
      const report=JSON.parse(readFileSync(output,'utf8'))
      const result=validateReport(report,r)
      const key=`${r.shape}-${r.files}`
      const signature=JSON.stringify([result.directories,result.entries,result.depth,result.totalBytes])
      if(signatures.has(key)) assert.equal(signature,signatures.get(key),'Dataset changed between configurations')
      signatures.set(key,signature)
      const env=JSON.stringify(report.environment)
      const git=JSON.stringify(report.git)
      if(i===0){environment=env;revision=git;manifest.environment=report.environment;manifest.git=report.git}
      else {assert.equal(env,environment,'Benchmark environment changed');assert.equal(git,revision,'Git metadata changed during matrix')}
      manifest.completed.push({...result,reportFile:filename})
      saveSummary(dir,manifest)
    }
    manifest.status='completed'
  } catch(error) {
    manifest.status='failed';manifest.error=String(error);process.exitCode=1
    console.error('[Matrix] FAILED:',error)
  } finally {manifest.finishedAt=new Date().toISOString();saveSummary(dir,manifest);console.log(`[Matrix] Summary: ${join(dir,'summary.md')}`)}
}
if(require.main===module) main()
module.exports={parseConfig,plan}
