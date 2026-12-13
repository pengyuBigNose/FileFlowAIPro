'支持识别新增观测文件、元数据变化、未变化条目以及可靠缺失条目。'

import {
  ErrorCode,
  FileEntrySchema,
  ScanSnapshotSchema,
  MAX_CATALOG_ENTRIES,
  type FileEntry
} from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import type { DirectoryGrant } from '../security/permission_registry.js'
import type { ScanResult } from './scan_manager.js'
import { createScanPolicy, type ScanPolicy } from './scan_policy.js'
import type { RootValidationMode } from '../security/path_guard.js'

/** Derive the scope key from actual trusted scan settings. Never compare different grants. */
export function createDiscoveryScopeKey(
  policy: Partial<ScanPolicy>,
  includeHidden: boolean,
  validation: RootValidationMode = 'strict'
): string {
  if (
    typeof includeHidden !== 'boolean' ||
    !['strict', 'discovery-metadata', 'directory-context'].includes(validation)
  ) {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid discovery scope')
  }
  const resolved = createScanPolicy(policy)
  const exclusions = [...(resolved.exclusions ?? [])]
    .map((rule) => [rule.kind, rule.value])
    .sort((a, b) => {
      const left = JSON.stringify(a),
        right = JSON.stringify(b)
      return left < right ? -1 : left > right ? 1 : 0
    })
  return JSON.stringify({
    version: 1,
    includeHidden,
    validation,
    maxEntries: resolved.maxEntries,
    maxCatalogEntries: resolved.maxCatalogEntries,
    maxPendingDirectories: resolved.maxPendingDirectories,
    maxDepth: resolved.maxDepth,
    concurrency: resolved.concurrency,
    directoryConcurrency: resolved.directoryConcurrency,
    exclusions
  })
}

export interface DiscoveryDeltaInput {
  readonly result: ScanResult
  /** Exact, host-generated identity of scan policy, root and scope; not a renderer value. */
  readonly scopeKey: string
  readonly grant: DirectoryGrant
}
export interface DiscoveryDelta {
  readonly added: number
  readonly changed: number
  readonly unchanged: number
  readonly absent: number
  /** Added means not seen in the previous index; not proof of creation. */
  readonly additionReliable: boolean
  readonly absenceReliable: boolean
  readonly samples: ReadonlyArray<{
    readonly relativePath: string
    readonly kind: 'added' | 'changed' | 'absent'
  }>
}

function metadataEqual(a: FileEntry, b: FileEntry): boolean {
  return (
    a.kind === b.kind &&
    a.name === b.name &&
    a.category === b.category &&
    a.extension === b.extension &&
    a.size === b.size &&
    a.hidden === b.hidden &&
    a.modifiedAt === b.modifiedAt &&
    a.createdAt === b.createdAt
  )
}

/** Foundation only: compares already verified metadata; never skips PathGuard, never deletes files,
 * never infers content identity from metadata and never declares absent paths from partial scans. */
export function compareDiscoverySnapshots(
  previous: DiscoveryDeltaInput,
  current: DiscoveryDeltaInput,
  assertAuthorization: (grant: DirectoryGrant) => void,
  sampleLimit = 100
): DiscoveryDelta {
  const invalid = (message: string): never => {
    throw new CoreError(ErrorCode.INVALID_ARGUMENT, message)
  }
  if (!Number.isSafeInteger(sampleLimit) || sampleLimit < 0 || sampleLimit > 1000)
    invalid('Invalid delta sample limit')
  if (previous.grant !== current.grant)
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Delta authorization has changed')
  assertAuthorization(current.grant)
  const before = ScanSnapshotSchema.parse(previous.result.snapshot)
  const after = ScanSnapshotSchema.parse(current.result.snapshot)
  if (
    before.workspaceId !== current.grant.workspaceId ||
    after.workspaceId !== current.grant.workspaceId
  ) {
    throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Delta belongs to another workspace')
  }
  if (
    before.status !== 'completed' ||
    after.status !== 'completed' ||
    before.taskId === after.taskId ||
    before.finishedAt === null ||
    after.finishedAt === null ||
    Date.parse(before.finishedAt) > Date.parse(after.finishedAt) ||
    !previous.scopeKey ||
    previous.scopeKey !== current.scopeKey ||
    before.includeHidden !== after.includeHidden
  ) {
    invalid('Incompatible discovery snapshots')
  }
  if (
    previous.result.entries.length > MAX_CATALOG_ENTRIES ||
    current.result.entries.length > MAX_CATALOG_ENTRIES
  )
    invalid('Delta capacity exceeded')
  const index = new Map<string, FileEntry>()
  const indexEntries = (result: ScanResult, consume: (entry: FileEntry) => void): void => {
    const seen = new Set<string>()
    let files = 0,
      directories = 0
    for (const item of result.entries) {
      const entry = FileEntrySchema.parse(item)
      if (entry.workspaceId !== current.grant.workspaceId)
        throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Delta entry belongs to another workspace')
      if (seen.has(entry.relativePath)) invalid('Duplicate delta path')
      seen.add(entry.relativePath)
      if (entry.kind === 'file') files++
      else directories++
      consume(entry)
    }
    if (
      files !== result.snapshot.progress.files ||
      directories !== result.snapshot.progress.directories
    )
      invalid('Delta counters do not match')
  }
  indexEntries(previous.result, (entry) => {
    index.set(entry.relativePath, entry)
  })
  let added = 0,
    changed = 0,
    unchanged = 0,
    absent = 0
  const samples: Array<{ relativePath: string; kind: 'added' | 'changed' | 'absent' }> = []
  const sample = (relativePath: string, kind: 'added' | 'changed' | 'absent'): void => {
    if (samples.length < sampleLimit) samples.push({ relativePath, kind })
  }
  indexEntries(current.result, (entry) => {
    const old = index.get(entry.relativePath)
    if (!old) {
      added++
      sample(entry.relativePath, 'added')
    } else if (!metadataEqual(old, entry)) {
      changed++
      sample(entry.relativePath, 'changed')
    } else unchanged++
    index.delete(entry.relativePath)
  })
  const absenceReliable = before.coverage === 'complete' && after.coverage === 'complete'
  if (absenceReliable)
    for (const path of index.keys()) {
      absent++
      sample(path, 'absent')
    }
  assertAuthorization(current.grant)
  return {
    added,
    changed,
    unchanged,
    absent,
    additionReliable: before.coverage === 'complete',
    absenceReliable,
    samples
  }
}
