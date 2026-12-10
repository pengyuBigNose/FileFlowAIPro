'use strict'
const assert = require('node:assert/strict')
const { writeFileSync } = require('node:fs')
const { isAbsolute } = require('node:path')

const POOLS = ['io', 'traversal', 'validation', 'cleanup']
const integer = (v, name, min = 0) => {
  assert.ok(Number.isSafeInteger(v) && v >= min, `Invalid ${name}: ${v}`)
  return v
}
const positive = (v, name) => {
  assert.ok(Number.isFinite(v) && v > 0, `Invalid ${name}: ${v}`)
  return v
}
function assertResourceMetrics(metrics, ioConcurrency) {
  assert.ok(metrics && typeof metrics === 'object', 'Missing resourceBudget metrics')
  assert.equal(metrics.healthy, true, 'Resource budget unhealthy')
  assert.equal(metrics.closeFailures, 0, 'Directory close failures')
  assert.equal(metrics.lastCloseFailureKind, null)
  for (const name of POOLS) {
    const pool = metrics[name]
    assert.ok(pool, `Missing resource pool ${name}`)
    for (const key of ['active','waiting','peakActive','peakWaiting','acquired','released','queued','cancelled','rejectedFull','maxWaiters']) {
      integer(pool[key], `${name}.${key}`)
    }
    integer(pool.capacity, `${name}.capacity`, 1)
    assert.equal(pool.active, 0, `${name}: active resources remain`)
    assert.equal(pool.waiting, 0, `${name}: waiting requests remain`)
    assert.equal(pool.acquired, pool.released, `${name}: lease imbalance`)
    assert.ok(pool.peakActive <= pool.capacity, `${name}: peak capacity exceeded`)
    assert.ok(pool.peakWaiting <= pool.maxWaiters, `${name}: wait capacity exceeded`)
    assert.ok(pool.peakActive <= pool.acquired && pool.peakWaiting <= pool.queued, `${name}: inconsistent peak counters`)
    assert.equal(pool.rejectedFull, 0, `${name}: queue rejected work`)
    assert.equal(pool.cancelled, 0, `${name}: unexpected cancellation in clean benchmark`)
    assert.ok(pool.acquired > 0, `${name}: no observed activity; check context integration`)
  }
  assert.equal(metrics.io.capacity, ioConcurrency, 'Actual I/O capacity differs from requested budget')
  assert.equal(metrics.cleanup.capacity, 1)
}

// Pass the SAME Core object/functions already used by the existing runner.
async function runBudgetedTrial(core, options, execute) {
  integer(options.ioConcurrency, 'ioConcurrency', 1)
  assert.ok(options.ioConcurrency <= 64)
  const budget = new core.ResourceBudget({ ioConcurrency: options.ioConcurrency })
  const trial = await core.runWithResourceBudget(budget, execute)
  const resourceBudget = budget.getMetrics()
  assertResourceMetrics(resourceBudget, options.ioConcurrency)
  return { ...trial, resourceBudget }
}

// Optional side channel. Keep the runner's normal report output unchanged.
function writeMatrixReport(report) {
  const path = process.env.FILEFLOW_MATRIX_REPORT
  if (!path) return
  assert.ok(isAbsolute(path), 'FILEFLOW_MATRIX_REPORT must be an absolute path')
  writeFileSync(path, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', encoding: 'utf8' })
}
function median(values) {
  assert.ok(values.length > 0)
  const sorted = [...values].sort((a,b) => a-b)
  const m = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[m] : (sorted[m-1]+sorted[m])/2
}
function validateReport(report, expected) {
  assert.equal(report.schemaVersion, 1)
  assert.equal(report.benchmark, 'fileflow-discovery-baseline')
  for (const key of ['files','shape','concurrency','directoryConcurrency','ioConcurrency','runs','profile','rootValidation']) {
    assert.equal(report.options?.[key], expected[key], `Report option mismatch: ${key}`)
  }
  assert.equal(report.scanPolicy?.concurrency, expected.concurrency)
  assert.equal(report.scanPolicy?.directoryConcurrency, expected.directoryConcurrency)
  const d = report.dataset
  assert.equal(d.shape, expected.shape)
  assert.equal(d.files, expected.files)
  integer(d.directories, 'dataset.directories', 1)
  integer(d.depth, 'dataset.depth', 1)
  assert.equal(d.entries, d.files + d.directories)
  assert.match(d.totalBytes, /^\d+$/)
  assert.equal(report.trials.length, expected.runs)
  for (const [i,t] of report.trials.entries()) {
    assert.equal(t.trial, i+1)
    assert.equal(t.scan.status, 'completed')
    assert.equal(t.scan.coverage, 'complete')
    const p = t.scan.progress
    assert.equal(p.examinedEntries, d.entries)
    assert.equal(p.files, d.files)
    assert.equal(p.directories, d.directories)
    assert.equal(p.scannedDirectories, d.directories + 1)
    assert.equal(p.hiddenSkipped, 0)
    assert.equal(p.depthLimitedDirectories, 0)
    assert.equal(p.entryLimitReached, false)
    assert.deepEqual(p.issues, [])
    const s = t.catalog.statistics
    assert.equal(s.totalEntries, d.entries)
    assert.equal(s.totalFiles, d.files)
    assert.equal(s.totalDirectories, d.directories)
    assert.equal(s.totalBytes, d.totalBytes)
    assert.equal(s.hiddenEntries, 0)
    positive(t.scan.elapsedMs, 'scan.elapsedMs')
    positive(t.resources.memory.sampledPeakRSSBytes, 'sampledPeakRSSBytes')
    assert.ok(Number.isFinite(t.resources.cpu.utilizationPercent) && t.resources.cpu.utilizationPercent >= 0)
    assert.ok(Number.isFinite(t.directory.elapsedMs) && t.directory.elapsedMs >= 0)
    assert.ok(Number.isFinite(t.catalog.buildMs) && t.catalog.buildMs >= 0)
    assertResourceMetrics(t.resourceBudget, expected.ioConcurrency)
    if (expected.profile === 'off') assert.deepEqual(t.operations, [])
    else {
      const calls = name => t.operations.find(x => x.operation === name)?.calls ?? 0
      assert.ok(calls('path.check') > 0, 'Profiler did not observe path checks')
      if (expected.rootValidation === 'directory-context') {
        assert.ok(calls('directory.context.child') > 0, 'Directory Context not observed')
        assert.ok(calls('workspace.root.access') > 0, 'Root access optimization not observed')
        assert.equal(calls('workspace.root.inspect'), 0, 'Unexpected strict root checks in profiled scan')
      } else if (expected.rootValidation === 'strict') {
        assert.ok(calls('workspace.root.inspect') > 0)
        assert.equal(calls('workspace.root.access'), 0)
      }
    }
  }
  const times = report.trials.map(t => t.scan.elapsedMs)
  const scanMs = median(times)
  assert.ok(Math.abs(report.summary.medianScanMs-scanMs) < 0.001, 'Summary median mismatch')
  const max = fn => Math.max(...report.trials.map(fn))
  const med = fn => median(report.trials.map(fn))
  return {
    ...expected, reportId: report.reportId, directories: d.directories, entries: d.entries, depth: d.depth,
    totalBytes: d.totalBytes, scanMs, minMs: Math.min(...times), maxMs: Math.max(...times),
    spreadPercent: (Math.max(...times)-Math.min(...times))/scanMs*100,
    filesPerSecond: expected.files*1000/scanMs, entriesPerSecond: d.entries*1000/scanMs,
    cpuPercent: med(t=>t.resources.cpu.utilizationPercent), rssMiB: max(t=>t.resources.memory.sampledPeakRSSBytes)/1048576,
    browserMs: med(t=>t.directory.elapsedMs), catalogMs: med(t=>t.catalog.buildMs),
    ioPeak: max(t=>t.resourceBudget.io.peakActive), ioWaitPeak: max(t=>t.resourceBudget.io.peakWaiting),
    ioQueuedMedian: med(t=>t.resourceBudget.io.queued), ioAcquiredMedian: med(t=>t.resourceBudget.io.acquired),
    traversalPeak: max(t=>t.resourceBudget.traversal.peakActive), validationPeak: max(t=>t.resourceBudget.validation.peakActive),
    cleanupPeak: max(t=>t.resourceBudget.cleanup.peakActive), resourceChecks: 'passed'
  }
}
module.exports = { assertResourceMetrics, runBudgetedTrial, writeMatrixReport, median, validateReport }
