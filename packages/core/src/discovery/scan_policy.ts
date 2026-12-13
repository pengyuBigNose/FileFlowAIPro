import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import { normalizeScanExclusions, type ScanExclusionRule } from './scan_exclusion.js'
export type { ScanExclusionRule, ScanExclusionSummary } from './scan_exclusion.js'

export interface ScanPolicy {
  readonly exclusions?: readonly ScanExclusionRule[]
  readonly maxEntries: number
  /** Maximum number of verified FileEntry objects retained by a scan. */
  readonly maxCatalogEntries?: number
  readonly maxPendingDirectories: number
  readonly maxDepth: number
  readonly concurrency: number
  readonly directoryConcurrency: number
  readonly progressIntervalMs: number
}

export const MAX_SCAN_ENTRIES = 100_000
export const MAX_PENDING_DIRECTORIES = 50_000

export type ScanProfile = 'quick' | 'standard' | 'large'

export const SCAN_PROFILES: Readonly<Record<ScanProfile, Readonly<Partial<ScanPolicy>>>> =
  Object.freeze({
    quick: Object.freeze({
      maxEntries: 10_000,
      maxCatalogEntries: 10_000,
      maxPendingDirectories: 10_000
    }),
    standard: Object.freeze({
      maxEntries: 50_000,
      maxCatalogEntries: 50_000,
      maxPendingDirectories: 50_000
    }),
    large: Object.freeze({
      maxEntries: 100_000,
      maxCatalogEntries: 100_000,
      maxPendingDirectories: 50_000
    })
  })

export type ResolvedScanPolicy = ScanPolicy & { readonly maxCatalogEntries: number }

export const DEFAULT_SCAN_POLICY: Readonly<ScanPolicy> = Object.freeze({
  maxEntries: 50_000,
  maxCatalogEntries: 50_000,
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
export function createScanPolicy(overrides: Partial<ScanPolicy> = {}): ResolvedScanPolicy {
  const policy: ResolvedScanPolicy = {
    ...DEFAULT_SCAN_POLICY,
    ...overrides,
    maxCatalogEntries:
      overrides.maxCatalogEntries === undefined
        ? overrides.maxEntries === undefined
          ? DEFAULT_SCAN_POLICY.maxEntries
          : overrides.maxEntries
        : overrides.maxCatalogEntries,
    ...(overrides.exclusions === undefined
      ? {}
      : { exclusions: normalizeScanExclusions(overrides.exclusions) })
  }
  assertIntegerRange('maxEntries', policy.maxEntries, 1, MAX_SCAN_ENTRIES)
  assertIntegerRange('maxCatalogEntries', policy.maxCatalogEntries, 1, MAX_SCAN_ENTRIES)
  assertIntegerRange(
    'maxPendingDirectories',
    policy.maxPendingDirectories,
    1,
    MAX_PENDING_DIRECTORIES
  )
  assertIntegerRange('maxDepth', policy.maxDepth, 1, 128)
  assertIntegerRange('concurrency', policy.concurrency, 1, 16)
  assertIntegerRange('directoryConcurrency', policy.directoryConcurrency, 1, 16)
  if (policy.concurrency * policy.directoryConcurrency > 16) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Combined scan concurrency exceeds 16')
  }
  assertIntegerRange('progressIntervalMs', policy.progressIntervalMs, 0, 10_000)

  return Object.freeze(policy)
}

/** Resolve a trusted host preset; explicit overrides win. */
export function createScanProfile(
  profile: ScanProfile,
  overrides: Partial<ScanPolicy> = {}
): ResolvedScanPolicy {
  if (!Object.prototype.hasOwnProperty.call(SCAN_PROFILES, profile)) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Unknown scan profile')
  }
  return createScanPolicy({ ...SCAN_PROFILES[profile], ...overrides })
}
