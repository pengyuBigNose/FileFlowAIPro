import { performance } from 'node:perf_hooks'
import {
  ErrorCode,
  ScanOptionsSchema,
  type FileEntry,
  type FileKind,
  type ScanOptions,
  type ScanProgress,
  type ScanCoverage
} from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import type { CheckedPath, PathGuard } from '../security/path_guard.js'
import type { DirectoryGrant } from '../security/permission_registry.js'
import { normalizeFilesystemError } from '../security/filesystem_inspector.js'
import { FileMetadataReader } from './file_metadata.js'
import { isHiddenName } from './file_classifier.js'
import { buildChildPath } from './directory_entry.js'
import { createScanPolicy, type ScanPolicy, type ResolvedScanPolicy } from './scan_policy.js'
import {
  openBudgetedDirectory,
  withDirectoryCleanup,
  type BudgetedDirectory
} from '../concurrency/filesystem_io.js'
import { runDirectoryTasks } from './scan_coordinator.js'
import { runDiscoveryScope } from './request_scope.js'
import { createScanExclusionMatcher, type ScanExclusionSummary } from './scan_exclusion.js'

/**
 * 待遍历的目录。
 *
 * 工作空间根目录 depth 为 0。
 */
interface PendingDirectory {
  relativePath: string
  depth: number
}

/**
 * 等待批量读取的目录项。
 */
interface ScanCandidate {
  name: string
  relativePath: string
  kind: FileKind
}

/**
 * Core 内部扫描结果。
 *
 * 不直接作为 Renderer IPC 响应，
 * 避免一次性传输大量 FileEntry。
 */
export type ScanCoverageReason =
  'entry-limit' | 'catalog-limit' | 'depth-limit' | 'filesystem-issues' | 'exclusions'

export interface ScanCapacitySummary {
  readonly maxEntries: number
  readonly maxCatalogEntries: number
  readonly maxPendingDirectories: number
  readonly catalogLimitReached: boolean
  readonly retainedEntries: number
  readonly peakPendingDirectories: number
  readonly reasons: readonly ScanCoverageReason[]
}

export interface ScanOutcome {
  entries: FileEntry[]
  progress: ScanProgress
  coverage: ScanCoverage
  /** Core-only diagnostics, present when exclusions are configured. */
  exclusions?: ScanExclusionSummary
  /** Core-only diagnostics; not an IPC payload. */
  capacity?: ScanCapacitySummary
}

export type ScanProgressListener = (progress: ScanProgress) => void

/**
 * 创建初始扫描进度。
 */
export function createScanProgress(): ScanProgress {
  return {
    examinedEntries: 0,
    files: 0,
    directories: 0,
    scannedDirectories: 0,
    hiddenSkipped: 0,
    depthLimitedDirectories: 0,
    entryLimitReached: false,
    currentDirectory: null,
    elapsedMs: 0,
    issues: []
  }
}

/**
 * 判断是否属于允许跳过的文件系统异常。
 */
function isRecoverableError(error: unknown): error is CoreError {
  return (
    error instanceof CoreError &&
    (error.code === ErrorCode.PERMISSION_DENIED ||
      error.code === ErrorCode.NOT_FOUND ||
      error.code === ErrorCode.INVALID_ARGUMENT ||
      error.code === ErrorCode.CONFLICT)
  )
}

/**
 * FileFlow 递归目录扫描器。
 */
export class DirectoryScanner {
  private readonly policy: ResolvedScanPolicy
  private readonly metadataReader: FileMetadataReader
  private readonly matchesExclusion: ReturnType<typeof createScanExclusionMatcher> | undefined

  constructor(
    private readonly pathGuard: PathGuard,
    policy: Partial<ScanPolicy> = {}
  ) {
    this.policy = createScanPolicy(policy)
    this.metadataReader = new FileMetadataReader(pathGuard)
    const rules = this.policy.exclusions
    this.matchesExclusion = rules?.length ? createScanExclusionMatcher(rules) : undefined
  }

  /**
   * 扫描一个已授权工作空间。
   */
  async scan(
    input: ScanOptions,
    grant: DirectoryGrant,
    externalSignal?: AbortSignal,
    onProgress?: ScanProgressListener
  ): Promise<ScanOutcome> {
    const parsed = ScanOptionsSchema.safeParse(input)

    if (!parsed.success) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid scan options')
    }

    const options = parsed.data
    // The coordinator can stop sibling tasks without changing the caller's signal.
    const internalStop = new AbortController()
    const signal = externalSignal
      ? AbortSignal.any([externalSignal, internalStop.signal])
      : internalStop.signal
    if (grant.workspaceId !== options.workspaceId) {
      throw new CoreError(
        ErrorCode.PERMISSION_DENIED,
        'Scan authorization does not match workspace'
      )
    }
    return runDiscoveryScope(this.pathGuard, grant, signal, (requestSignal) =>
      this.scanInternal(options, grant, internalStop, requestSignal, onProgress)
    )
  }

  private async scanInternal(
    options: ScanOptions,
    grant: DirectoryGrant,
    internalStop: AbortController,
    signal: AbortSignal,
    onProgress?: ScanProgressListener
  ): Promise<ScanOutcome> {
    const started = performance.now()
    const progress = createScanProgress()
    const entries: FileEntry[] = []
    const issues = new Map<ErrorCode, number>()
    const visitedDirectories = new Set<string>()
    const pending: PendingDirectory[] = [
      {
        relativePath: '.',
        depth: 0
      }
    ]

    let catalogLimitReached = false
    let peakPendingDirectories = pending.length
    const shouldStop = (): boolean => progress.entryLimitReached || catalogLimitReached
    let skippedFiles = 0
    let skippedDirectories = 0
    let lastPublished = -Infinity

    /**
     * 检查取消与会话授权状态。
     */
    const assertActive = (): void => {
      signal.throwIfAborted()

      if (grant.workspaceId !== options.workspaceId) {
        throw new CoreError(
          ErrorCode.PERMISSION_DENIED,
          'Scan authorization does not match workspace'
        )
      }

      this.pathGuard.assertAuthorization(grant)
    }

    /**
     * 记录一个异常。
     */
    const recordIssue = (code: ErrorCode): void => {
      issues.set(code, (issues.get(code) ?? 0) + 1)
    }

    /**
     * 创建独立的进度快照。
     */
    const getProgress = (): ScanProgress => ({
      ...progress,

      elapsedMs: Math.max(0, Math.floor(performance.now() - started)),

      issues: Array.from(issues, ([code, count]) => ({
        code,
        count
      }))
    })

    /**
     * 节流进度通知。
     */
    const publish = (force = false): void => {
      const now = performance.now()

      if (force || now - lastPublished >= this.policy.progressIntervalMs) {
        lastPublished = now

        onProgress?.(getProgress())
      }
    }

    /**
     * 以有界并发方式读取一批文件元数据。
     */
    const processBatch = async (
      directory: PendingDirectory,

      checked: CheckedPath,

      batch: ScanCandidate[]
    ): Promise<void> => {
      if (batch.length === 0) {
        return
      }

      assertActive()

      let results: PromiseSettledResult<FileEntry>[]
      if (this.pathGuard.usesDirectoryContext()) {
        results = await this.metadataReader.readDirectoryBatch(checked, batch, signal)
        assertActive()
      } else {
        await this.pathGuard.revalidate(checked)

        assertActive()

        results = await Promise.allSettled(
          batch.map(async (candidate): Promise<FileEntry> => {
            assertActive()

            const entry = await this.metadataReader.read(
              options.workspaceId,

              candidate.relativePath,

              candidate.kind,

              grant
            )

            assertActive()

            return entry
          })
        )

        // 等待当前批次所有异步任务结束，
        // 再检查是否发生取消或授权变化。
        assertActive()

        // 防止父目录发生变化后仍然提交这一批结果。
        await this.pathGuard.revalidate(checked)

        assertActive()
      }

      for (const result of results) {
        if (result.status === 'rejected') {
          if (isRecoverableError(result.reason)) {
            recordIssue(result.reason.code)

            continue
          }

          throw result.reason
        }

        const entry = result.value

        // Only an additional verified entry proves catalog truncation.
        // No await between capacity check and publication: shared across workers.
        if (entries.length >= this.policy.maxCatalogEntries) {
          catalogLimitReached = true
          continue
        }
        entries.push(entry)

        if (entry.kind === 'file') {
          progress.files++

          continue
        }

        progress.directories++

        const childDepth = directory.depth + 1

        if (childDepth >= this.policy.maxDepth) {
          // 保留该目录的元数据，
          // 但不继续枚举它的子项。
          progress.depthLimitedDirectories++

          continue
        }

        if (pending.length >= this.policy.maxPendingDirectories) {
          throw new CoreError(ErrorCode.CONFLICT, 'Pending directory capacity exceeded')
        }

        pending.push({
          relativePath: entry.relativePath,

          depth: childDepth
        })
        peakPendingDirectories = Math.max(peakPendingDirectories, pending.length)
      }

      publish()
    }

    assertActive()

    // 捕获扫描根目录的身份。
    const checkedRoot = await this.pathGuard.check(
      options.workspaceId,
      '.',
      'list-directory',
      grant
    )

    assertActive()
    publish(true)

    // ---------------------------------------
    // 单个目录任务：不等待任何子目录任务。
    // ---------------------------------------
    const scanDirectory = async (directory: PendingDirectory): Promise<void> => {
      assertActive()
      if (shouldStop()) return
      let checked: CheckedPath
      let handle: BudgetedDirectory

      /**
       * 打开并验证待扫描目录。
       */
      try {
        checked =
          directory.relativePath === '.'
            ? await this.pathGuard.revalidate(checkedRoot)
            : await this.pathGuard.check(
                options.workspaceId,
                directory.relativePath,
                'list-directory',
                grant
              )

        assertActive()

        const identityKey = `${checked.identity.dev}:${checked.identity.ino}`

        if (visitedDirectories.has(identityKey)) {
          throw new CoreError(ErrorCode.CONFLICT, 'Directory identity has already been visited')
        }
        // Reserve before the first await; two workers cannot claim the same identity.
        visitedDirectories.add(identityKey)
        try {
          handle = await openBudgetedDirectory(checked.absolutePath, 'traversal', {
            recursive: false,
            bufferSize: 32
          })
        } catch (error) {
          visitedDirectories.delete(identityKey)
          throw error
        }
      } catch (error) {
        assertActive()

        let normalized: unknown = error

        try {
          normalizeFilesystemError(error)
        } catch (converted) {
          normalized = converted
        }

        // 根目录不可用时直接终止。
        if (directory.relativePath === '.' || !isRecoverableError(normalized)) {
          throw normalized
        }

        // 子目录无法打开时，
        // 确认根目录及授权仍然有效后再跳过。
        await this.pathGuard.revalidate(checkedRoot)
        assertActive()
        recordIssue(normalized.code)
        publish()
        return
      }

      // ---------------------------------------
      // 流式枚举当前目录
      // ---------------------------------------
      await withDirectoryCleanup(handle, async () => {
        try {
          assertActive()
          // 打开句柄后再次验证目录。
          await this.pathGuard.revalidate(checked)
          assertActive()
          progress.currentDirectory = directory.relativePath
          publish()
          const seenNames = new Set<string>()
          let batch: ScanCandidate[] = []
          let fullyEnumerated = false
          while (true) {
            assertActive()
            if (shouldStop()) break
            const dirent = await handle.read()
            assertActive()
            if (dirent === null) {
              fullyEnumerated = true
              break
            }

            // 读取到额外条目才确认发生截断。
            if (progress.examinedEntries >= this.policy.maxEntries) {
              progress.entryLimitReached = true
              break
            }

            // Check and increment in the same synchronous turn, across all workers.
            progress.examinedEntries++
            const name = dirent.name

            if (seenNames.has(name)) {
              throw new CoreError(ErrorCode.CONFLICT, 'Directory changed during scan')
            }

            seenNames.add(name)

            if (!options.includeHidden && isHiddenName(name)) {
              progress.hiddenSkipped++
              publish()
              continue
            }

            // 拒绝链接和不支持的特殊对象。
            if (dirent.isSymbolicLink()) {
              recordIssue(ErrorCode.PERMISSION_DENIED)
              publish()
              continue
            }

            let kind: FileKind

            if (dirent.isDirectory()) {
              kind = 'directory'
            } else if (dirent.isFile()) {
              kind = 'file'
            } else {
              recordIssue(ErrorCode.PERMISSION_DENIED)
              publish()
              continue
            }

            let childPath: string

            try {
              childPath = buildChildPath(directory.relativePath, name)
            } catch (error) {
              if (!isRecoverableError(error)) {
                throw error
              }
              recordIssue(error.code)
              publish()
              continue
            }

            // Prune only after existing hidden/link/kind/path checks.
            // The observed item consumes budget; its unobserved descendants do not.
            if (this.matchesExclusion?.(childPath, kind)) {
              if (kind === 'directory') skippedDirectories++
              else skippedFiles++
              publish()
              continue
            }

            batch.push({
              name,
              relativePath: childPath,

              kind
            })

            if (batch.length >= this.policy.concurrency) {
              await processBatch(directory, checked, batch)
              batch = []
            }
          }

          // 处理不足一个批次的剩余项目。
          await processBatch(directory, checked, batch)

          await this.pathGuard.revalidate(checked)

          assertActive()

          if (fullyEnumerated) {
            progress.scannedDirectories++
          }
        } catch (error) {
          normalizeFilesystemError(error)
        }
      })

      assertActive()

      publish()
    }

    if (this.policy.directoryConcurrency === 1) {
      // Preserve the original DFS order and call counts by default.
      while (pending.length > 0 && !shouldStop()) {
        await scanDirectory(pending.pop()!)
      }
    } else {
      await runDirectoryTasks({
        concurrency: this.policy.directoryConcurrency,
        takeNext: () => pending.pop(),
        shouldStop,
        assertActive,
        onFailure: (error) => internalStop.abort(error),
        worker: scanDirectory
      })
    }

    // 最终确认根目录及初始会话授权。
    await this.pathGuard.revalidate(checkedRoot)

    assertActive()
    progress.currentDirectory = null
    const reasons: ScanCoverageReason[] = []
    if (progress.entryLimitReached) reasons.push('entry-limit')
    if (catalogLimitReached) reasons.push('catalog-limit')
    if (progress.depthLimitedDirectories > 0) reasons.push('depth-limit')
    if (issues.size > 0) reasons.push('filesystem-issues')
    if (skippedFiles > 0 || skippedDirectories > 0) reasons.push('exclusions')
    const coverage: ScanCoverage = reasons.length > 0 ? 'partial' : 'complete'
    const finalProgress = getProgress()
    onProgress?.({
      ...finalProgress,
      issues: finalProgress.issues.map((issue) => ({ ...issue }))
    })

    assertActive()

    return {
      entries,
      progress: finalProgress,
      coverage,
      capacity: {
        maxEntries: this.policy.maxEntries,
        maxCatalogEntries: this.policy.maxCatalogEntries,
        maxPendingDirectories: this.policy.maxPendingDirectories,
        catalogLimitReached,
        retainedEntries: entries.length,
        peakPendingDirectories,
        reasons
      },
      ...(this.matchesExclusion ? { exclusions: { skippedFiles, skippedDirectories } } : {})
    }
  }
}
