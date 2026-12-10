import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  DirectoryScanner, DirectoryBrowser, PathGuard,
  ResourceBudget, runWithResourceBudget,
  PerformanceProfiler, runWithProfiler
} from '@fileflow/core'
import { createScanFixture } from './scan_fixture'

function assertIdle(budget: ResourceBudget): void {
  const metrics = budget.getMetrics()
  for (const pool of [metrics.io, metrics.traversal, metrics.validation, metrics.cleanup]) {
    assert.equal(pool.active, 0)
    assert.equal(pool.waiting, 0)
    assert.equal(pool.acquired, pool.released)
    assert.ok(pool.peakActive <= pool.capacity)
  }
  assert.equal(metrics.closeFailures, 0)
}

for (const mode of ['strict', 'discovery-metadata', 'directory-context'] as const) {
  test(`shares the same bounded I/O budget across scan and browse in ${mode}`, async () => {
    const fixture = await createScanFixture()
    try {
      const guard = new PathGuard(fixture.manager, [], mode)
      const workspaceId = fixture.workspace.id
      const grant = fixture.manager.getAuthorization(workspaceId)
      const scanner = new DirectoryScanner(guard, { concurrency: 4, directoryConcurrency: 4 })
      const browser = new DirectoryBrowser(guard)
      const budget = new ResourceBudget({ ioConcurrency: 2, traversalHandles: 1, validationHandles: 1 })
      const query = { workspaceId, relativePath: '.', includeHidden: false, directoriesOnly: false, offset: 0, limit: 10 }
      const profiler = new PerformanceProfiler()
      const outcomes = await runWithResourceBudget(budget, () => runWithProfiler(profiler, () => Promise.allSettled([
        scanner.scan({ workspaceId, includeHidden: false }, grant),
        browser.list(query)
      ] as const)))
      const [scan, listing] = outcomes
      if (scan.status === 'rejected') throw scan.reason
      if (listing.status === 'rejected') throw listing.reason
      assert.equal(scan.value.coverage, 'complete')
      assert.equal(scan.value.progress.files, 4)
      assert.equal(scan.value.progress.directories, 3)
      assert.deepEqual(listing.value.entries.map(e => e.name), ['data', 'papers', 'main.py'])
      const m = budget.getMetrics()
      assert.equal(m.traversal.peakActive, 1)
      assert.equal(m.validation.peakActive, 1)
      assert.ok(m.io.peakActive > 0)
      assert.ok(m.io.queued > 0 || m.traversal.queued > 0)
      const calls = profiler.getMetrics().filter(x => x.operation.startsWith('filesystem.'))
      assert.ok(calls.length > 0)
      assert.equal(calls.reduce((n,x) => n + x.calls,0), m.io.acquired + m.cleanup.acquired)
      assertIdle(budget)
    } finally { await fixture.cleanup() }
  }, 15_000)
}

test('fails explicitly on a full frontier and drains accepted work', async () => {
  const fixture = await createScanFixture()
  try {
    const budget = new ResourceBudget({ ioConcurrency: 2, traversalHandles: 1, validationHandles: 1 })
    const scanner = new DirectoryScanner(fixture.guard, {
      concurrency: 2, directoryConcurrency: 2, maxPendingDirectories: 1
    })
    const grant = fixture.manager.getAuthorization(fixture.workspace.id)
    await assert.rejects(runWithResourceBudget(budget, () => scanner.scan({
      workspaceId: fixture.workspace.id, includeHidden: false
    }, grant)), { code: 'CONFLICT', message: 'Pending directory capacity exceeded' })
    assertIdle(budget)
  } finally { await fixture.cleanup() }
})

test('drains a scan cancelled while waiting for a traversal handle', async () => {
  const fixture = await createScanFixture()
  const budget = new ResourceBudget({ ioConcurrency: 2, traversalHandles: 1, validationHandles: 1 })
  const aborter = new AbortController()
  try {
    // Use an explicit reservation to simulate another active request.
    const release = await budget.traversal.acquire()
    const scanner = new DirectoryScanner(fixture.guard, { directoryConcurrency: 2 })
    const grant = fixture.manager.getAuthorization(fixture.workspace.id)
    const running = runWithResourceBudget(budget, () => scanner.scan({
      workspaceId: fixture.workspace.id, includeHidden: false
    }, grant, aborter.signal))
    const settled = running.then(
      () => ({ status: 'fulfilled' as const }),
      (error: unknown) => ({ status: 'rejected' as const, error })
    )
    try {
      const deadline = Date.now() + 5000
      while (budget.getMetrics().traversal.waiting === 0) {
        if (Date.now() >= deadline) assert.fail('scan did not reach the traversal wait queue')
        await new Promise<void>(resolve => setTimeout(resolve, 5))
      }
      aborter.abort()
    } finally {
      release()
      const outcome = await settled
      assert.equal(outcome.status, 'rejected')
      if (outcome.status === 'rejected') assert.equal((outcome.error as { code: string }).code, 'CANCELLED')
    }
    assertIdle(budget)
  } finally { await fixture.cleanup() }
}, 15_000)
