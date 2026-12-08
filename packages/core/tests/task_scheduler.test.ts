import { AsyncLocalStorage } from 'node:async_hooks'
import assert from 'node:assert/strict'
import { test } from 'vitest'
import { TaskQueue, TaskScheduler, type TaskAdmission, type TaskTicket } from '../dist/concurrency/index.js'

function gate(): { promise: Promise<void>; release: () => void } {
  let release!: () => void
  const promise = new Promise<void>((resolve) => { release = resolve })
  return { promise, release }
}

function ticket<R>(admission: TaskAdmission<R>): TaskTicket<R> {
  assert.ok(admission.accepted)
  return admission.ticket
}

function invariant<T, R>(scheduler: TaskScheduler<T, R>): void {
  const m = scheduler.getMetrics()
  assert.equal(m.accepted, m.active + m.queued + m.succeeded + m.failed + m.cancelled)
  assert.ok(m.active <= m.concurrency)
  assert.ok(m.queued <= m.queueCapacity)
}

test('queue rejects invalid capacity', () => {
  for (const n of [0, -1, 1.5, NaN, Infinity, 65_537]) {
    assert.throws(() => new TaskQueue(n), RangeError)
  }
})

test('queue is FIFO, bounded, and wraps around', () => {
  const queue = new TaskQueue<number>(3)
  for (const n of [1, 2, 3]) assert.equal(queue.tryPush(n), true)
  assert.equal(queue.tryPush(99), false)
  assert.deepEqual(queue.take(), { ok: true, value: 1 })
  assert.equal(queue.tryPush(4), true)
  for (const n of [2, 3, 4]) assert.deepEqual(queue.take(), { ok: true, value: n })
  assert.deepEqual(queue.take(), { ok: false })
  assert.equal(queue.size, 0)
})

test('queue supports undefined and capacity one', () => {
  const queue = new TaskQueue<undefined>(1)
  for (let i = 0; i < 10; i++) {
    assert.equal(queue.tryPush(undefined), true)
    assert.equal(queue.isFull, true)
    assert.deepEqual(queue.take(), { ok: true, value: undefined })
  }
  assert.deepEqual(queue.take(), { ok: false })
})

test('scheduler validates configuration', () => {
  for (const n of [0, -1, 1.5, Infinity, NaN, 65]) {
    assert.throws(() => new TaskScheduler({ concurrency: n, queueCapacity: 2 }, () => 1), RangeError)
  }
  assert.throws(() => new TaskScheduler({ concurrency: 1, queueCapacity: 0 }, () => 1), RangeError)
})

test('bounds active and queued work, rejects overflow, preserves FIFO dispatch', async () => {
  const blocked = gate()
  const started: number[] = []
  const scheduler = new TaskScheduler<number, number>({ concurrency: 2, queueCapacity: 2 }, async (n) => {
    started.push(n)
    await blocked.promise
    return n * 2
  })
  const tasks = [1, 2, 3, 4].map((n) => ticket(scheduler.trySubmit(n)))
  assert.deepEqual(scheduler.trySubmit(5), { accepted: false, reason: 'queue-full' })
  assert.deepEqual(started, [])
  invariant(scheduler)
  await Promise.resolve()
  assert.deepEqual(started, [1, 2])
  assert.equal(scheduler.getMetrics().active, 2)
  assert.equal(scheduler.getMetrics().queued, 2)
  blocked.release()
  await scheduler.close()
  assert.deepEqual(started, [1, 2, 3, 4])
  assert.deepEqual(await Promise.all(tasks.map((t) => t.completion)), [2, 4, 6, 8].map((value) => ({ status: 'succeeded', value })))
  const metrics = scheduler.getMetrics()
  assert.equal(metrics.peakActive, 2)
  assert.equal(metrics.peakQueued, 2)
  assert.equal(metrics.rejectedFull, 1)
  invariant(scheduler)
})

test('queue-full rejection can be retried after a completion', async () => {
  const scheduler = new TaskScheduler<number, number>({ concurrency: 1, queueCapacity: 1 }, (n) => n)
  const first = ticket(scheduler.trySubmit(1))
  const second = ticket(scheduler.trySubmit(2))
  assert.deepEqual(scheduler.trySubmit(3), { accepted: false, reason: 'queue-full' })
  await first.completion
  const third = ticket(scheduler.trySubmit(3))
  await scheduler.close()
  assert.deepEqual(await second.completion, { status: 'succeeded', value: 2 })
  assert.deepEqual(await third.completion, { status: 'succeeded', value: 3 })
  assert.equal(scheduler.getMetrics().accepted, 3)
})

test('refills released slots without waiting for a whole batch', async () => {
  const slow = gate()
  const fast = gate()
  const thirdStarted = gate()
  const scheduler = new TaskScheduler<number, number>({ concurrency: 2, queueCapacity: 2 }, async (n) => {
    if (n === 1) await slow.promise
    if (n === 2) await fast.promise
    if (n === 3) thirdStarted.release()
    return n
  })
  const one = ticket(scheduler.trySubmit(1))
  const two = ticket(scheduler.trySubmit(2))
  const three = ticket(scheduler.trySubmit(3))
  fast.release()
  await thirdStarted.promise
  assert.equal(scheduler.getMetrics().succeeded, 1)
  assert.deepEqual(await two.completion, { status: 'succeeded', value: 2 })
  assert.deepEqual(await three.completion, { status: 'succeeded', value: 3 })
  slow.release()
  await scheduler.close()
  assert.deepEqual(await one.completion, { status: 'succeeded', value: 1 })
})

test('isolates synchronous exceptions and asynchronous rejections', async () => {
  const firstError = new Error('sync failure')
  const secondError = new Error('async failure')
  const scheduler = new TaskScheduler<number, number>({ concurrency: 1, queueCapacity: 3 }, (n) => {
    if (n === 1) throw firstError
    if (n === 2) return Promise.reject(secondError)
    return n
  })
  const tasks = [1, 2, 3].map((n) => ticket(scheduler.trySubmit(n)))
  await scheduler.close()
  assert.deepEqual(await tasks[0]!.completion, { status: 'failed', error: firstError })
  assert.deepEqual(await tasks[1]!.completion, { status: 'failed', error: secondError })
  assert.deepEqual(await tasks[2]!.completion, { status: 'succeeded', value: 3 })
  assert.equal(scheduler.getMetrics().failed, 2)
  invariant(scheduler)
})

test('idle barriers are shared while busy and reset between busy periods', async () => {
  const scheduler = new TaskScheduler<number, number>({ concurrency: 1, queueCapacity: 1 }, (n) => n)
  await scheduler.waitForIdle()
  const first = ticket(scheduler.trySubmit(1))
  const a = scheduler.waitForIdle()
  assert.equal(a, scheduler.waitForIdle())
  await a
  assert.equal(scheduler.getMetrics().state, 'open')
  assert.deepEqual(await first.completion, { status: 'succeeded', value: 1 })
  ticket(scheduler.trySubmit(2))
  const b = scheduler.waitForIdle()
  assert.notEqual(a, b)
  await b
  assert.equal(scheduler.getMetrics().succeeded, 2)
  await scheduler.close()
})

test('close seals admission but drains accepted work, and is idempotent', async () => {
  const blocked = gate()
  const scheduler = new TaskScheduler<number, number>({ concurrency: 1, queueCapacity: 1 }, async (n) => {
    await blocked.promise
    return n
  })
  const a = ticket(scheduler.trySubmit(1))
  const b = ticket(scheduler.trySubmit(2))
  const closed = scheduler.close()
  assert.equal(scheduler.getMetrics().state, 'draining')
  assert.deepEqual(scheduler.trySubmit(3), { accepted: false, reason: 'not-open' })
  assert.equal(closed, scheduler.close())
  blocked.release()
  await closed
  assert.equal(scheduler.getMetrics().state, 'closed')
  assert.equal((await a.completion).status, 'succeeded')
  assert.equal((await b.completion).status, 'succeeded')
  await scheduler.close()
  await scheduler.cancel()
  assert.equal(scheduler.getMetrics().rejectedNotOpen, 1)
  invariant(scheduler)
})

test('cancel immediately clears queued tasks but waits for in-flight cleanup', async () => {
  const entered = gate()
  const cleanup = gate()
  const reason = new Error('cancel test')
  const seen: number[] = []
  const scheduler = new TaskScheduler<number, number>({ concurrency: 1, queueCapacity: 2 }, async (n, signal) => {
    seen.push(n)
    entered.release()
    await cleanup.promise
    assert.equal(signal.aborted, true)
    assert.equal(signal.reason, reason)
    return n
  })
  const a = ticket(scheduler.trySubmit(1))
  const b = ticket(scheduler.trySubmit(2))
  const c = ticket(scheduler.trySubmit(3))
  await entered.promise
  const done = scheduler.cancel(reason)
  let finished = false
  void done.then(() => { finished = true })
  assert.deepEqual(await b.completion, { status: 'cancelled', reason })
  assert.deepEqual(await c.completion, { status: 'cancelled', reason })
  assert.equal(finished, false)
  assert.equal(scheduler.getMetrics().active, 1)
  assert.equal(scheduler.getMetrics().queued, 0)
  assert.equal(scheduler.getMetrics().state, 'cancelling')
  assert.deepEqual(scheduler.trySubmit(4), { accepted: false, reason: 'not-open' })
  invariant(scheduler)
  cleanup.release()
  await done
  assert.deepEqual(await a.completion, { status: 'cancelled', reason })
  assert.deepEqual(seen, [1])
  assert.equal(scheduler.getMetrics().state, 'closed')
  assert.equal(scheduler.getMetrics().cancelled, 3)
  invariant(scheduler)
})

test('cancel before dispatch prevents worker execution', async () => {
  let invoked = false
  const scheduler = new TaskScheduler<number, number>({ concurrency: 1, queueCapacity: 1 }, (n) => {
    invoked = true
    return n
  })
  const task = ticket(scheduler.trySubmit(1))
  await scheduler.cancel('stop')
  assert.equal(invoked, false)
  assert.deepEqual(await task.completion, { status: 'cancelled', reason: 'stop' })
  invariant(scheduler)
})

test('cancel supersedes graceful drain and preserves first cancellation reason', async () => {
  const blocked = gate()
  const entered = gate()
  const scheduler = new TaskScheduler<number, number>({ concurrency: 1, queueCapacity: 1 }, async (n) => {
    entered.release()
    await blocked.promise
    throw new Error(String(n))
  })
  const first = ticket(scheduler.trySubmit(1))
  const second = ticket(scheduler.trySubmit(2))
  await entered.promise
  const close = scheduler.close()
  const cancel = scheduler.cancel('first')
  assert.equal(cancel, scheduler.cancel('second'))
  assert.equal(cancel, close)
  blocked.release()
  await cancel
  for (const task of [first, second]) {
    assert.deepEqual(await task.completion, { status: 'cancelled', reason: 'first' })
  }
  invariant(scheduler)
})

test('preserves submission AsyncLocalStorage context across queued dispatch', async () => {
  const storage = new AsyncLocalStorage<string>()
  const blocked = gate()
  const scheduler = new TaskScheduler<number, string | undefined>({ concurrency: 1, queueCapacity: 2 }, async (n) => {
    if (n === 1) await blocked.promise
    await Promise.resolve()
    return storage.getStore()
  })
  const first = storage.run('scan-A', () => ticket(scheduler.trySubmit(1)))
  const second = storage.run('scan-B', () => ticket(scheduler.trySubmit(2)))
  const third = ticket(scheduler.trySubmit(3))
  blocked.release()
  await scheduler.close()
  assert.deepEqual(await first.completion, { status: 'succeeded', value: 'scan-A' })
  assert.deepEqual(await second.completion, { status: 'succeeded', value: 'scan-B' })
  assert.deepEqual(await third.completion, { status: 'succeeded', value: undefined })
})

test('metrics are independent snapshots and empty close/cancel are terminal', async () => {
  const scheduler = new TaskScheduler({ concurrency: 1, queueCapacity: 1 }, () => 0)
  const m = scheduler.getMetrics()
  Object.assign(m, { accepted: 99 })
  assert.equal(scheduler.getMetrics().accepted, 0)
  await scheduler.cancel()
  assert.equal(scheduler.getMetrics().state, 'closed')
  const other = new TaskScheduler({ concurrency: 1, queueCapacity: 1 }, () => 0)
  await other.close()
  assert.equal(other.getMetrics().state, 'closed')
  invariant(other)
})

test('repeated bounded submissions settle exactly once under load', async () => {
  const scheduler = new TaskScheduler<number, number>({ concurrency: 4, queueCapacity: 12 }, async (n) => {
    await Promise.resolve()
    return n
  })
  for (let base = 0; base < 1600; base += 16) {
    const tasks = Array.from({ length: 16 }, (_, i) => ticket(scheduler.trySubmit(base + i)))
    invariant(scheduler)
    const outcomes = await Promise.all(tasks.map((t) => t.completion))
    assert.deepEqual(outcomes, tasks.map((t) => ({ status: 'succeeded', value: t.id - 1 })))
    invariant(scheduler)
  }
  await scheduler.close()
  assert.equal(scheduler.getMetrics().succeeded, 1600)
  assert.equal(scheduler.getMetrics().peakActive, 4)
  assert.equal(scheduler.getMetrics().peakQueued, 12)
})

test('accepts dynamically discovered work without a batch barrier', async () => {
  const children: TaskTicket<number>[] = []
  const scheduler: TaskScheduler<number, number> = new TaskScheduler(
    { concurrency: 1, queueCapacity: 2 },
    (n: number): number => {
      if (n === 1) {
        children.push(ticket(scheduler.trySubmit(2)), ticket(scheduler.trySubmit(3)))
        assert.deepEqual(scheduler.trySubmit(4), { accepted: false, reason: 'queue-full' })
        // Do not await child tickets while holding this execution slot.
      }
      return n
    }
  )
  const root = ticket(scheduler.trySubmit(1))
  await scheduler.waitForIdle()
  assert.deepEqual(await root.completion, { status: 'succeeded', value: 1 })
  assert.deepEqual(await Promise.all(children.map((t) => t.completion)), [
    { status: 'succeeded', value: 2 },
    { status: 'succeeded', value: 3 }
  ])
  assert.equal(scheduler.getMetrics().accepted, 3)
  invariant(scheduler)
  await scheduler.close()
})
