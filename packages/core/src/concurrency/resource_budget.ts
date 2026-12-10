import { AsyncLocalStorage } from 'node:async_hooks'
import { Semaphore, type SemaphoreMetrics } from './semaphore.js'

export interface ResourceBudgetOptions {
  readonly ioConcurrency: number
  readonly traversalHandles: number
  readonly validationHandles: number
  readonly maxWaiters: number
}

export const DEFAULT_RESOURCE_BUDGET: Readonly<ResourceBudgetOptions> = Object.freeze({
  ioConcurrency: 16,
  traversalHandles: 8,
  validationHandles: 16,
  maxWaiters: 256
})

export class DirectoryCleanupError extends Error {
  constructor(
    readonly kind: 'traversal' | 'validation',
    cause: unknown
  ) {
    super('Directory cleanup failed; resource budget is unavailable', { cause })
    this.name = 'DirectoryCleanupError'
  }
}

export interface ResourceBudgetMetrics {
  readonly io: SemaphoreMetrics
  readonly traversal: SemaphoreMetrics
  readonly validation: SemaphoreMetrics
  readonly cleanup: SemaphoreMetrics
  readonly closeFailures: number
  readonly healthy: boolean
  readonly lastCloseFailureKind: 'traversal' | 'validation' | null
}

/** Separate handle pools avoid holding a traversal lease while waiting for itself. */
export class ResourceBudget {
  readonly io: Semaphore
  readonly traversal: Semaphore
  readonly validation: Semaphore
  readonly cleanup: Semaphore
  private closeFailures = 0
  private readonly failure = new AbortController()
  private lastCloseFailureKind: 'traversal' | 'validation' | null = null

  get failureSignal(): AbortSignal {
    return this.failure.signal
  }

  constructor(overrides: Partial<ResourceBudgetOptions> = {}) {
    const options = { ...DEFAULT_RESOURCE_BUDGET, ...overrides }
    for (const key of ['ioConcurrency', 'traversalHandles', 'validationHandles'] as const) {
      if (!Number.isSafeInteger(options[key]) || options[key] < 1 || options[key] > 64) {
        throw new RangeError(`Invalid resource budget: ${key}`)
      }
    }
    // Reserve one cleanup lane. Close never joins the normal admission queue.
    this.io = new Semaphore(options.ioConcurrency, options.maxWaiters)
    this.traversal = new Semaphore(options.traversalHandles, options.maxWaiters)
    this.validation = new Semaphore(options.validationHandles, options.maxWaiters)
    // At most one close per reserved directory handle can wait here.
    this.cleanup = new Semaphore(1, options.traversalHandles + options.validationHandles)
  }

  recordCloseFailure(kind: 'traversal' | 'validation', cause: unknown): DirectoryCleanupError {
    const error = new DirectoryCleanupError(kind, cause)
    this.closeFailures++
    this.lastCloseFailureKind = kind
    // Fail closed; abort queued normal operations and future admission, not cleanup.
    this.failure.abort(error)
    return error
  }

  getMetrics(): ResourceBudgetMetrics {
    return Object.freeze({
      io: this.io.getMetrics(),
      traversal: this.traversal.getMetrics(),
      validation: this.validation.getMetrics(),
      cleanup: this.cleanup.getMetrics(),
      closeFailures: this.closeFailures,
      healthy: !this.failure.signal.aborted,
      lastCloseFailureKind: this.lastCloseFailureKind
    })
  }
}

// One default budget per loaded Core module/process, shared by scanner/browser/guards.
const defaultBudget = new ResourceBudget()
const context = new AsyncLocalStorage<ResourceBudget>()

export function getResourceBudget(): ResourceBudget {
  return context.getStore() ?? defaultBudget
}

/** Isolated budget for tests/benchmarks. Do not allocate one per production request. */
export function runWithResourceBudget<T>(budget: ResourceBudget, execute: () => T): T {
  return context.run(budget, execute)
}
