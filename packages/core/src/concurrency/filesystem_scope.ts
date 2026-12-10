import { AsyncLocalStorage } from 'node:async_hooks'
import { getResourceBudget, type ResourceBudget } from './resource_budget.js'

interface FilesystemScope {
  readonly budget: ResourceBudget
  readonly requestSignal: AbortSignal
  readonly signal: AbortSignal
  readonly assertAuthorized: () => void
  readonly assertActive: () => void
}
const context = new AsyncLocalStorage<FilesystemScope>()

/** Scope all leaf I/O to one request, not to a global cancellation flag. */
export function runWithFilesystemScope<T>(
  requestSignal: AbortSignal,
  assertAuthorized: () => void,
  execute: (signal: AbortSignal) => T
): T {
  const budget = getResourceBudget()
  const signal = AbortSignal.any([requestSignal, budget.failureSignal])
  const scope: FilesystemScope = {
    budget, requestSignal, signal, assertAuthorized,
    assertActive: () => {
      signal.throwIfAborted()
      assertAuthorized()
    }
  }
  return context.run(scope, () => execute(signal))
}

/** Capture at the call site; recheck immediately after resource admission. */
export function captureFilesystemScope(budget: ResourceBudget): {
  signal: AbortSignal
  assertActive: () => void
} {
  const scope = context.getStore()
  if (scope?.budget === budget) return scope
  const signal = scope ? AbortSignal.any([scope.requestSignal, budget.failureSignal]) : budget.failureSignal
  return {
    signal,
    assertActive: () => {
      signal.throwIfAborted()
      scope?.assertAuthorized()
    }
  }
}

/** Preserve scoped fatal reasons at higher-level metadata checkpoints. */
export function assertFilesystemScopeActive(): void {
  const scope = context.getStore()
  if (!scope) return
  scope.assertActive()
}
