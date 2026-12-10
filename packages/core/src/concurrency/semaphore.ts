/** FIFO, bounded, cancellation-aware semaphore. Each lease is idempotent. */
export type Release = () => void

export class ResourceQueueFullError extends Error {
  constructor() {
    super('Resource wait queue is full')
    this.name = 'ResourceQueueFullError'
  }
}

interface Waiter {
  resolve: (release: Release) => void
  reject: (reason: unknown) => void
  signal?: AbortSignal
  abort?: () => void
}

export interface SemaphoreMetrics {
  readonly capacity: number
  readonly maxWaiters: number
  readonly active: number
  readonly waiting: number
  readonly peakActive: number
  readonly peakWaiting: number
  readonly acquired: number
  readonly released: number
  readonly queued: number
  readonly cancelled: number
  readonly rejectedFull: number
}

export class Semaphore {
  private readonly waiters = new Set<Waiter>()
  private active = 0
  private peakActive = 0
  private peakWaiting = 0
  private acquired = 0
  private released = 0
  private queued = 0
  private cancelled = 0
  private rejectedFull = 0

  constructor(
    readonly capacity: number,
    readonly maxWaiters = 256
  ) {
    if (
      !Number.isSafeInteger(capacity) ||
      capacity < 1 ||
      capacity > 65536 ||
      !Number.isSafeInteger(maxWaiters) ||
      maxWaiters < 0 ||
      maxWaiters > 65536
    ) {
      throw new RangeError('Invalid semaphore capacity or wait limit')
    }
  }

  private lease(): Release {
    this.active++
    this.acquired++
    this.peakActive = Math.max(this.peakActive, this.active)
    let done = false
    return () => {
      if (done) return
      done = true
      this.active--
      this.released++
      const next = this.waiters.values().next().value
      if (next !== undefined) {
        this.waiters.delete(next)
        if (next.abort) next.signal?.removeEventListener('abort', next.abort)
        next.resolve(this.lease())
      }
    }
  }

  tryAcquire(): Release | undefined {
    if (this.active >= this.capacity || this.waiters.size > 0) return undefined
    return this.lease()
  }

  async acquire(signal?: AbortSignal): Promise<Release> {
    signal?.throwIfAborted()
    const immediate = this.tryAcquire()
    if (immediate) return immediate
    if (this.waiters.size >= this.maxWaiters) {
      this.rejectedFull++
      throw new ResourceQueueFullError()
    }
    return new Promise<Release>((resolve, reject) => {
      const waiter: Waiter = { resolve, reject }
      if (signal) {
        waiter.signal = signal
        waiter.abort = () => {
          if (!this.waiters.delete(waiter)) return
          signal.removeEventListener('abort', waiter.abort!)
          this.cancelled++
          reject(signal.reason)
        }
      }
      this.waiters.add(waiter)
      this.queued++
      this.peakWaiting = Math.max(this.peakWaiting, this.waiters.size)
      if (waiter.abort) signal?.addEventListener('abort', waiter.abort, { once: true })
    })
  }

  async run<T>(execute: () => T | Promise<T>, signal?: AbortSignal): Promise<T> {
    signal?.throwIfAborted()
    const release = this.tryAcquire() ?? (await this.acquire(signal))
    try {
      signal?.throwIfAborted()
      return await execute()
    } finally {
      release()
    }
  }

  getMetrics(): SemaphoreMetrics {
    return Object.freeze({
      capacity: this.capacity,
      maxWaiters: this.maxWaiters,
      active: this.active,
      waiting: this.waiters.size,
      peakActive: this.peakActive,
      peakWaiting: this.peakWaiting,
      acquired: this.acquired,
      released: this.released,
      queued: this.queued,
      cancelled: this.cancelled,
      rejectedFull: this.rejectedFull
    })
  }
}
