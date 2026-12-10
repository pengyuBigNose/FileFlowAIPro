// Run from the FileFlowAI project root: node "path/to/check-filesystem-scope.cjs"
const assert = require('node:assert/strict')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const dist = resolve(process.argv[2] || 'packages/core/dist')
const { ResourceBudget, runWithResourceBudget } = require(join(dist, 'concurrency/resource_budget.js'))
const { runWithFilesystemScope, captureFilesystemScope } = require(join(dist, 'concurrency/filesystem_scope.js'))
const { runFilesystemIO, openBudgetedDirectory } = require(join(dist, 'concurrency/filesystem_io.js'))
function promptly(p) {
  let timer
  return Promise.race([p, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Request did not settle while permit was held')), 3000)
  })]).finally(() => clearTimeout(timer))
}
async function queuedCancellation() {
  const b = new ResourceBudget({ ioConcurrency: 1 })
  const release = await b.io.acquire()
  const stop = new AbortController()
  const reason = new Error('diagnostic cancellation')
  let executed = false
  let captured
  const pending = runWithResourceBudget(b, () => runWithFilesystemScope(stop.signal, () => {}, signal => {
    captured = captureFilesystemScope(b).signal
    assert.equal(captured, signal, 'FilesystemScope not captured from the current request')
    return runFilesystemIO('filesystem.stat', async () => { executed = true })
  }))
  const observed = Promise.resolve(pending).then(value => ({ value }), error => ({ error }))
  try {
    assert.equal(b.io.getMetrics().waiting, 1)
    stop.abort(reason)
    assert.equal(captured.aborted, true)
    const outcome = await promptly(observed)
    assert.equal(outcome.error, reason)
    assert.equal(executed, false)
    assert.equal(b.io.getMetrics().waiting, 0)
    assert.equal(b.io.getMetrics().active, 1)
  } finally { release(); await observed }
}
async function authorizationRecheck() {
  const b = new ResourceBudget({ ioConcurrency: 1 })
  const release = await b.io.acquire()
  let allowed = true
  let executed = false
  const denied = new Error('diagnostic revoked')
  const pending = runWithResourceBudget(b, () => runWithFilesystemScope(new AbortController().signal, () => {
    if (!allowed) throw denied
  }, () => runFilesystemIO('filesystem.stat', async () => { executed = true })))
  const observed = pending.then(value => ({ value }), error => ({ error }))
  try {
    assert.equal(b.io.getMetrics().waiting, 1)
    allowed = false
    release()
    const outcome = await promptly(observed)
    assert.equal(outcome.error, denied)
    assert.equal(executed, false)
  } finally { release(); await observed }
}
async function cancelledRead() {
  const b = new ResourceBudget({ ioConcurrency: 1, traversalHandles: 1 })
  const root = await mkdtemp(join(tmpdir(), 'ff-scope-diagnostic-'))
  const stop = new AbortController()
  try {
    await runWithResourceBudget(b, () => runWithFilesystemScope(stop.signal, () => {}, async () => {
      const dir = await openBudgetedDirectory(root, 'traversal')
      try {
        stop.abort()
        await assert.rejects(dir.read())
      } finally { await dir.close() }
    }))
    const m = b.getMetrics()
    for (const pool of [m.io, m.traversal, m.validation, m.cleanup]) {
      assert.equal(pool.active, 0)
      assert.equal(pool.waiting, 0)
    }
  } finally { await rm(root, { recursive: true, force: true }) }
}
async function main() {
  console.log('Node:', process.version, 'platform:', process.platform)
  console.log('Core dist:', dist)
  const cases = [['queued cancellation', queuedCancellation], ['authorization recheck', authorizationRecheck], ['cancelled read and cleanup', cancelledRead]]
  for (const [name, test] of cases) {
    try { await test(); console.log('PASS:', name) }
    catch (error) { console.error('FAIL:', name, error); process.exitCode = 1 }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
