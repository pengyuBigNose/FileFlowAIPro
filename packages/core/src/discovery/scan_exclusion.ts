import { ErrorCode } from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import { parseRelativePath } from '../security/path_policy.js'

export type ScanExclusionRule = Readonly<{
  kind: 'directory-name' | 'relative-path'
  value: string
}>

export interface ScanExclusionSummary {
  readonly skippedFiles: number
  readonly skippedDirectories: number
}

const MAX_RULES = 256

function invalid(): never {
  throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid scan exclusion rule')
}

/** Snapshot host policy without keeping references to mutable input. */
export function normalizeScanExclusions(input: unknown = []): readonly ScanExclusionRule[] {
  if (!Array.isArray(input) || input.length > MAX_RULES) invalid()
  const rules: ScanExclusionRule[] = []
  const seen = new Set<string>()
  for (const item of input) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) invalid()
    const { kind, value } = item as Record<string, unknown>
    if ((kind !== 'directory-name' && kind !== 'relative-path') || typeof value !== 'string') {
      invalid()
    }
    let segments: string[]
    try {
      segments = parseRelativePath(value)
    } catch {
      invalid()
    }
    if (kind === 'directory-name' && segments.length !== 1) invalid()
    const normalized = segments.join('/')
    const key = `${kind}:${normalized}`
    if (seen.has(key)) continue
    seen.add(key)
    rules.push(Object.freeze({ kind, value: normalized }))
  }
  return Object.freeze(rules)
}

/** Match a canonical enumerated candidate, not an authorization decision.
 * A matching directory is pruned by the caller; its descendants are not enumerated.
 * Comparisons are case-sensitive, including on Windows.
 */
export function createScanExclusionMatcher(
  input: readonly ScanExclusionRule[] = []
): (relativePath: string, kind: 'file' | 'directory') => boolean {
  const names = new Set<string>()
  const paths = new Set<string>()
  for (const rule of normalizeScanExclusions(input)) {
    ;(rule.kind === 'directory-name' ? names : paths).add(rule.value)
  }
  return (relativePath, kind) =>
    paths.has(relativePath) ||
    (kind === 'directory' && names.has(relativePath.slice(relativePath.lastIndexOf('/') + 1)))
}
