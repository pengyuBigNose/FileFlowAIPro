import { AsyncResource } from 'node:async_hooks'
import { TaskQueue } from './task_queue.js'

export const MAX_TASK_CONCURRENCY = 64

export type SchedulerState = 'open' | 'draining' | 'cancelling' | 'closed'

export interface SchedulerOptions {
  readonly concurrency: number
  readonly queueCapacity: number
}

export type TaskWorker<T, R> = (input: T, signal: AbortSignal) => R | Promise<R>

/** Completion never rejects: callers must explicitly inspect status. */
export type TaskOutcome<R> =
  | { readonly status: 'succeeded'; readonly value: R }
  | { readonly status: 'failed'; readonly error: unknown }
  | { readonly status: 'cancelled'; readonly reason: unknown }

export interface TaskTicket<R> {
  readonly id: number
  readonly completion: Promise<TaskOutcome<R>>
}

export type TaskAdmission<R> =
  | { readonly accepted: true; readonly ticket: TaskTicket<R> }
  | { readonly accepted: false; readonly reason: 'queue-full' | 'not-open' }

export interface SchedulerMetrics {
  readonly state: SchedulerState
  readonly concurrency: number
  readonly queueCapacity: number
  readonly accepted: number
  readonly rejectedFull: number
  readonly rejectedNotOpen: number
  readonly queued: number
  readonly active: number
  readonly peakQueued: number
  readonly peakActive: number
  readonly succeeded: number
  readonly failed: number
  readonly cancelled: number
}

interface PendingTask<T, R> {
  input: T
  resource: AsyncResource
  resolve: (outcome: TaskOutcome<R>) => void
}

/**
 * One scheduler owns one cancellation scope. No unbounded admission waiters.
 * Worker callbacks must await all work they own, and must not await a child
 * ticket or this scheduler's idle/close/cancel barrier from inside the worker.
 */
export class TaskScheduler<T, R> {
  private readonly queue: TaskQueue<PendingTask<T, R>>
  private readonly controller = new AbortController()
  private readonly concurrency: number
  private state: SchedulerState = 'open'
  private active = 0
  private accepted = 0
  private rejectedFull = 0
  private rejectedNotOpen = 0
  private succeeded = 0
  private failed = 0
  private cancelled = 0
  private peakQueued = 0
  private peakActive = 0
  private idlePromise: Promise<void> | null = null
  private resolveIdle: (() => void) | null = null

  constructor(
    options: SchedulerOptions,
    private readonly worker: TaskWorker<T, R>
  ) {
    if (
      !Number.isSafeInteger(options.concurrency) ||
      options.concurrency < 1 ||
      options.concurrency > MAX_TASK_CONCURRENCY
    ) {
      throw new RangeError('Invalid task concurrency')
    }
    if (typeof worker !== 'function') throw new TypeError('Invalid task worker')
    this.concurrency = options.concurrency
    this.queue = new TaskQueue(options.queueCapacity)
  }

  /** Non-blocking admission. A rejected input remains owned by its producer. */
  trySubmit(input: T): TaskAdmission<R> {
    if (this.state !== 'open') {
      this.rejectedNotOpen++
      return { accepted: false, reason: 'not-open' }
    }
    if (this.queue.isFull) {
      this.rejectedFull++
      return { accepted: false, reason: 'queue-full' }
    }

    // Capture the submitting async context, rather than the context of
    // whichever previous task happens to release a slot.
    const resource = new AsyncResource('FileFlowTask', { requireManualDestroy: true })
    let resolve!: (outcome: TaskOutcome<R>) => void
    const completion = new Promise<TaskOutcome<R>>((done) => {
      resolve = done
    })
    this.queue.tryPush({ input, resource, resolve })
    const id = ++this.accepted
    this.pump()
    this.peakQueued = Math.max(this.peakQueued, this.queue.size)
    return { accepted: true, ticket: { id, completion } }
  }

  private pump(): void {
    while ((this.state === 'open' || this.state === 'draining') && this.active < this.concurrency) {
      const next = this.queue.take()
      if (!next.ok) break
      const task = next.value
      this.active++
      this.peakActive = Math.max(this.peakActive, this.active)

      // Dispatch in a microtask: no worker runs inside trySubmit().
      void Promise.resolve()
        .then(() => {
          if (this.controller.signal.aborted) throw this.controller.signal.reason
          return task.resource.runInAsyncScope(() =>
            this.worker(task.input, this.controller.signal)
          )
        })
        .then(
          (value) => this.finish(task, { status: 'succeeded', value }),
          (error: unknown) => this.finish(task, { status: 'failed', error })
        )
    }
  }

  private finish(task: PendingTask<T, R>, outcome: TaskOutcome<R>): void {
    // Cancellation dominates an in-flight result if observed before settlement.
    // This does not undo side effects of a non-cooperative callback.
    const finalOutcome: TaskOutcome<R> = this.controller.signal.aborted
      ? { status: 'cancelled', reason: this.controller.signal.reason }
      : outcome
    this.active--
    this.settle(task, finalOutcome)
    this.pump()
    this.finishIdle()
  }

  private settle(task: PendingTask<T, R>, outcome: TaskOutcome<R>): void {
    switch (outcome.status) {
      case 'succeeded':
        this.succeeded++
        break
      case 'failed':
        this.failed++
        break
      case 'cancelled':
        this.cancelled++
        break
    }
    task.resource.emitDestroy()
    task.resolve(outcome)
  }

  /** A barrier for the current busy period, not a promise of future quiescence. */
  waitForIdle(): Promise<void> {
    if (this.active === 0 && this.queue.size === 0) return Promise.resolve()
    if (!this.idlePromise) {
      this.idlePromise = new Promise<void>((done) => {
        this.resolveIdle = done
      })
    }
    return this.idlePromise
  }

  private finishIdle(): void {
    if (this.active !== 0 || this.queue.size !== 0) return
    if (this.state !== 'open') this.state = 'closed'
    const resolve = this.resolveIdle
    this.idlePromise = null
    this.resolveIdle = null
    resolve?.()
  }

  /** Seal admission, drain all accepted work, then close. Idempotent. */
  close(): Promise<void> {
    if (this.state === 'open') this.state = 'draining'
    this.finishIdle()
    return this.waitForIdle()
  }

  /**
   * Seal admission and cancel queued tasks immediately. Signal running tasks
   * and wait for them to actually settle. Never release their slots early.
   */
  cancel(reason: unknown = new Error('Task scheduler cancelled')): Promise<void> {
    if (this.state === 'closed' || this.state === 'cancelling') return this.waitForIdle()
    this.state = 'cancelling'
    this.controller.abort(reason)
    for (;;) {
      const next = this.queue.take()
      if (!next.ok) break
      this.settle(next.value, { status: 'cancelled', reason: this.controller.signal.reason })
    }
    this.finishIdle()
    return this.waitForIdle()
  }

  getMetrics(): SchedulerMetrics {
    return {
      state: this.state,
      concurrency: this.concurrency,
      queueCapacity: this.queue.capacity,
      accepted: this.accepted,
      rejectedFull: this.rejectedFull,
      rejectedNotOpen: this.rejectedNotOpen,
      queued: this.queue.size,
      active: this.active,
      peakQueued: this.peakQueued,
      peakActive: this.peakActive,
      succeeded: this.succeeded,
      failed: this.failed,
      cancelled: this.cancelled
    }
  }
}
