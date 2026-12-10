import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'

export interface ScanPolicy {
  readonly maxEntries: number
  readonly maxPendingDirectories: number
  readonly maxDepth: number
  readonly concurrency: number
  readonly directoryConcurrency: number
  readonly progressIntervalMs: number
}

export const DEFAULT_SCAN_POLICY: Readonly<ScanPolicy> = Object.freeze({
  maxEntries: 50_000,
  maxPendingDirectories: 50_000,
  maxDepth: 32,
  concurrency: 4,
  directoryConcurrency: 1,
  progressIntervalMs: 150
})

function assertIntegerRange(name: string, value: number, minimum: number, maximum: number): void {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, `Invalid scan policy: ${name}`)
  }
}

/**
 * 合并并验证宿主提供的扫描资源策略。
 */
export function createScanPolicy(overrides: Partial<ScanPolicy> = {}): ScanPolicy {
  const policy: ScanPolicy = {
    ...DEFAULT_SCAN_POLICY,
    ...overrides
  }
  assertIntegerRange('maxEntries', policy.maxEntries, 1, 50_000)
  assertIntegerRange('maxPendingDirectories', policy.maxPendingDirectories, 1, 50_000)
  assertIntegerRange('maxDepth', policy.maxDepth, 1, 128)
  assertIntegerRange('concurrency', policy.concurrency, 1, 16)
  assertIntegerRange('directoryConcurrency', policy.directoryConcurrency, 1, 16)
  if (policy.concurrency * policy.directoryConcurrency > 16) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Combined scan concurrency exceeds 16')
  }
  assertIntegerRange('progressIntervalMs', policy.progressIntervalMs, 0, 10_000)

  return Object.freeze(policy)
}
