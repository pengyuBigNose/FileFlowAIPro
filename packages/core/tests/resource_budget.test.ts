import assert from 'node:assert/strict'
import { test } from 'vitest'
import { mkdtemp, mkdir, rm, lstat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AsyncLocalStorage } from 'node:async_hooks'
import {
  Semaphore, ResourceQueueFullError, ResourceBudget,
  getResourceBudget, runWithResourceBudget,
  PerformanceProfiler, runWithProfiler
} from '@fileflow/core'
import { openBudgetedDirectory, runFilesystemIO } from '../dist/concurrency/filesystem_io.js'

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void
  const promise = new Promise<void>(r => { resolve = r })
  return { promise, resolve }
}

function assertIdle(budget: ResourceBudget): void {
  const metrics = budget.getMetrics()
  for (const pool of [metrics.io, metrics.traversal, metrics.validation, metrics.cleanup]) {
    assert.equal(pool.active, 0)
    assert.equal(pool.waiting, 0)
    assert.equal(pool.acquired, pool.released)
    assert.ok(pool.peakActive <= pool.capacity)
    assert.ok(pool.peakWaiting <= pool.maxWaiters)
  }
  assert.equal(metrics.closeFailures, 0)
}

test('validates resource limits', () => {
  for (const capacity of [0, -1, 1.5, NaN, 65537]) {
    assert.throws(() => new Semaphore(capacity), RangeError)
  }
  assert.throws(() => new Semaphore(1, -1), RangeError)
  assert.throws(() => new ResourceBudget({ ioConcurrency: 0 }), RangeError)
  assert.throws(() => new ResourceBudget({ traversalHandles: 65 }), RangeError)
  assert.throws(() => new ResourceBudget({ maxWaiters: -1 }), RangeError)
})

test('limits concurrent operations and refills slots', async () => {
  const pool = new Semaphore(2, 4)
  const gate = deferred()
  let active = 0
  let peak = 0
  const tasks = Array.from({ length: 6 }, () => pool.run(async () => {
    active++
    peak = Math.max(peak, active)
    try { await gate.promise } finally { active-- }
  }))
  assert.equal(pool.getMetrics().active, 2)
  assert.equal(pool.getMetrics().waiting, 4)
  gate.resolve()
  await Promise.all(tasks)
  assert.equal(peak, 2)
  assert.equal(pool.getMetrics().active, 0)
  assert.equal(pool.getMetrics().acquired, 6)
  assert.equal(pool.getMetrics().released, 6)
})

test('preserves FIFO ordering and idempotent release', async () => {
  const pool = new Semaphore(1, 3)
  const first = await pool.acquire()
  const order: number[] = []
  const tasks = [1, 2, 3].map(i => pool.run(() => { order.push(i) }))
  assert.equal(pool.tryAcquire(), undefined)
  first(); first()
  await Promise.all(tasks)
  assert.deepEqual(order, [1, 2, 3])
  assert.equal(pool.getMetrics().released, 4)
})

test('rejects a full wait queue without losing admitted tasks', async () => {
  const pool = new Semaphore(1, 1)
  const release = await pool.acquire()
  const queued = pool.run(() => 42)
  await assert.rejects(pool.run(() => 0), ResourceQueueFullError)
  release()
  assert.equal(await queued, 42)
  assert.equal(pool.getMetrics().rejectedFull, 1)
  assert.equal(pool.getMetrics().waiting, 0)
})

test('removes an aborted waiter without consuming a permit', async () => {
  const pool = new Semaphore(1, 2)
  const release = await pool.acquire()
  const aborter = new AbortController()
  const reason = new Error('cancelled')
  const queued = pool.run(() => assert.fail('must not start'), aborter.signal)
  const observed = assert.rejects(queued, (error: unknown) => error === reason)
  aborter.abort(reason)
  await observed
  const next = pool.run(() => 7)
  release()
  assert.equal(await next, 7)
  assert.equal(pool.getMetrics().cancelled, 1)
  assert.equal(pool.getMetrics().active, 0)
})

test('releases a permit when a granted waiter is aborted before execution', async () => {
  const pool = new Semaphore(1)
  const release = await pool.acquire()
  const aborter = new AbortController()
  const queued = pool.run(() => assert.fail('must not start'), aborter.signal)
  const observed = assert.rejects(queued)
  release()
  aborter.abort()
  await observed
  assert.equal(pool.getMetrics().active, 0)
  assert.equal(pool.getMetrics().acquired, pool.getMetrics().released)
})

test('releases on synchronous or asynchronous exceptions', async () => {
  const pool = new Semaphore(1)
  await assert.rejects(pool.run(() => { throw new Error('sync') }), /sync/)
  await assert.rejects(pool.run(async () => { throw new Error('async') }), /async/)
  assert.equal(await pool.run(() => 9), 9)
  assert.equal(pool.getMetrics().active, 0)
})

test('does not free an active operation merely because its signal aborts', async () => {
  const pool = new Semaphore(1)
  const aborter = new AbortController()
  const gate = deferred()
  const running = pool.run(() => gate.promise, aborter.signal)
  aborter.abort()
  assert.equal(pool.getMetrics().active, 1)
  gate.resolve()
  await running
  assert.equal(pool.getMetrics().active, 0)
})

test('retains budget and profiler context across queued operations', async () => {
  const budget = new ResourceBudget({ ioConcurrency: 1 })
  const defaultBudget = getResourceBudget()
  const storage = new AsyncLocalStorage<string>()
  const gate = deferred()
  const first = runWithResourceBudget(budget, () => runFilesystemIO('filesystem.stat', () => gate.promise))
  const profiler = new PerformanceProfiler()
  const queued = runWithResourceBudget(budget, () => storage.run('second', () =>
    runWithProfiler(profiler, () => runFilesystemIO('filesystem.lstat', async () => {
      assert.equal(getResourceBudget(), budget)
      assert.equal(storage.getStore(), 'second')
      return 42
    }))))
  assert.equal(budget.getMetrics().io.waiting, 1)
  gate.resolve()
  assert.equal(await queued, 42)
  await first
  assert.equal(profiler.getMetrics().find(m => m.operation === 'filesystem.lstat')?.calls, 1)
  assert.equal(getResourceBudget(), defaultBudget)
  assertIdle(budget)
})

test('keeps traversal and root validation handles independent', async () => {
  const root = await mkdtemp(join(tmpdir(), 'fileflow-budget-'))
  const budget = new ResourceBudget({ ioConcurrency: 1, traversalHandles: 1, validationHandles: 1 })
  try {
    await runWithResourceBudget(budget, async () => {
      const traversal = await openBudgetedDirectory(root, 'traversal')
      try {
        const validation = await openBudgetedDirectory(root, 'validation')
        try {
          assert.equal(budget.getMetrics().traversal.active, 1)
          assert.equal(budget.getMetrics().validation.active, 1)
          await runFilesystemIO('filesystem.lstat', () => lstat(root))
        } finally { await validation.close() }
      } finally { await traversal.close(); await traversal.close() }
    })
    assertIdle(budget)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('failed directory open releases reservation and successful close admits next waiter', async () => {
  const root = await mkdtemp(join(tmpdir(), 'fileflow-budget-'))
  const budget = new ResourceBudget({ traversalHandles: 1 })
  try {
    await runWithResourceBudget(budget, async () => {
      await assert.rejects(openBudgetedDirectory(join(root, 'missing'), 'traversal'), { code: 'ENOENT' })
      await mkdir(join(root, 'child'))
      const first = await openBudgetedDirectory(root, 'traversal')
      const next = openBudgetedDirectory(join(root, 'child'), 'traversal')
      assert.equal(budget.getMetrics().traversal.waiting, 1)
      try { await first.read() } finally { await first.close() }
      const second = await next
      try { assert.equal(await second.read(), null) } finally { await second.close() }
    })
    assertIdle(budget)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('cleanup can run when the normal I/O queue is saturated', async () => {
  const root = await mkdtemp(join(tmpdir(), 'fileflow-budget-'))
  const budget = new ResourceBudget({ ioConcurrency: 1, maxWaiters: 0 })
  try {
    await runWithResourceBudget(budget, async () => {
      const directory = await openBudgetedDirectory(root, 'traversal')
      const gate = deferred()
      const active = runFilesystemIO('filesystem.stat', () => gate.promise)
      try {
        await assert.rejects(runFilesystemIO('filesystem.lstat', async () => 1), ResourceQueueFullError)
        await directory.close()
        assert.equal(budget.getMetrics().io.active, 1)
        assert.equal(budget.getMetrics().traversal.active, 0)
      } finally { gate.resolve(); await active }
    })
    assertIdle(budget)
  } finally { await rm(root, { recursive: true, force: true }) }
})
