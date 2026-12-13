import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import {
  ErrorCode,
  ScanOptionsSchema,
  ScanSnapshotSchema,
  type ScanOptions,
  type ScanSnapshot,
  type FileEntry
} from '@fileflow/protocol'

import { CoreError, toAppError } from '../errors.js'
import type { PathGuard } from '../security/path_guard.js'
import type { DirectoryGrant } from '../security/permission_registry.js'
import { DirectoryScanner, createScanProgress } from './directory_scanner.js'
import type { ScanPolicy } from './scan_policy.js'
import {
  CatalogPublicationCleanupError,
  type PublishedCatalog,
  type SqliteCatalogStore
} from './sqlite_catalog_store.js'
import { runDiscoveryScope } from './request_scope.js'

/**
 * 扫描任务的内部运行时状态。
 */
interface ScanTask {
  options: ScanOptions
  grant: DirectoryGrant
  controller: AbortController
  snapshot: ScanSnapshot
  entries: FileEntry[] | null
  catalog: PublishedCatalog | null
  invalidated: boolean
  started: number
  done: Promise<void>
}

/**
 * 已结束的扫描结果。
 *
 * 供下一阶段 File Catalog 使用。
 */
export interface ScanResult {
  snapshot: ScanSnapshot

  entries: FileEntry[]
}

/**
 * 是否仍在执行扫描或释放资源。
 */
function isBusy(task: ScanTask): boolean {
  return task.snapshot.status === 'running' || task.snapshot.status === 'cancelling'
}

/**
 * FileFlow 扫描任务管理器。
 */
export class ScanManager {
  private readonly scanner: DirectoryScanner

  private task: ScanTask | null = null

  private disposed = false
  private disposal: Promise<void> | null = null

  constructor(
    private readonly pathGuard: PathGuard,
    policy: Partial<ScanPolicy> = {},
    private readonly catalogStore?: SqliteCatalogStore
  ) {
    this.scanner = new DirectoryScanner(pathGuard, policy)
  }

  /**
   * 获取独立的任务状态快照。
   */
  private copySnapshot(task: ScanTask): ScanSnapshot {
    return ScanSnapshotSchema.parse(task.snapshot)
  }

  /**
   * 拒绝访问已关闭的服务。
   */
  private assertAvailable(): void {
    if (this.disposed) {
      throw new CoreError(ErrorCode.CONFLICT, 'Scan manager is closed')
    }
  }

  /**
   * 请求取消任务。
   *
   * 不能立即设置为 cancelled，
   * 因为仍然可能存在正在结束的文件系统请求。
   */
  private requestCancellation(task: ScanTask): void {
    if (isBusy(task)) {
      task.snapshot.status = 'cancelling'

      task.controller.abort()
    }
  }

  /**
   * 使旧授权对应的结果失效。
   */
  invalidateStale(): void {
    const task = this.task

    if (!task || task.invalidated) {
      return
    }

    try {
      this.pathGuard.assertAuthorization(task.grant)
    } catch (error) {
      if (!(error instanceof CoreError) || error.code !== ErrorCode.PERMISSION_DENIED) {
        throw error
      }

      task.invalidated = true

      task.entries = null
      task.catalog = null

      this.requestCancellation(task)
    }
  }

  /**
   * 获取一个当前仍然有效的扫描任务。
   */
  private requireTask(taskId: string): ScanTask {
    this.assertAvailable()

    this.invalidateStale()

    const task = this.task

    if (!task || task.snapshot.taskId !== taskId) {
      throw new CoreError(ErrorCode.NOT_FOUND, 'Scan task does not exist')
    }

    if (task.invalidated) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Scan authorization has expired')
    }

    this.pathGuard.assertAuthorization(task.grant)

    return task
  }

  /**
   * 创建并启动扫描任务。
   *
   * 立即返回初始快照，
   * 不等待整个扫描结束。
   */
  start(input: ScanOptions): ScanSnapshot {
    this.assertAvailable()

    const parsed = ScanOptionsSchema.safeParse(input)

    if (!parsed.success) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid scan options')
    }

    const options = parsed.data

    // 在创建异步任务之前固定授权周期。
    const grant = this.pathGuard.captureAuthorization(options.workspaceId)

    this.invalidateStale()

    if (this.task && isBusy(this.task)) {
      throw new CoreError(ErrorCode.CONFLICT, 'Another scan is still running')
    }

    const task: ScanTask = {
      options,

      grant,

      controller: new AbortController(),

      entries: null,

      catalog: null,

      invalidated: false,

      started: performance.now(),

      done: Promise.resolve(),

      snapshot: {
        taskId: randomUUID(),

        workspaceId: options.workspaceId,

        includeHidden: options.includeHidden,

        status: 'running',

        coverage: null,

        startedAt: new Date().toISOString(),

        finishedAt: null,

        progress: createScanProgress(),

        error: null
      }
    }

    // 只保留最新的扫描任务。
    this.task = task

    // execute 内部统一处理扫描异常，
    // 不让后台任务产生未处理的 rejection。
    task.done = this.execute(task)

    return this.copySnapshot(task)
  }

  /**
   * 执行扫描任务并提交最终结果。
   */
  private async execute(task: ScanTask): Promise<void> {
    try {
      const result = await this.scanner.scan(
        task.options,

        task.grant,

        task.controller.signal,

        (progress): void => {
          if (!task.invalidated) {
            task.snapshot.progress = progress
          }
        }
      )

      if (task.invalidated || task.controller.signal.aborted) {
        throw new CoreError(ErrorCode.CANCELLED, 'Scan task was cancelled')
      }

      this.pathGuard.assertAuthorization(task.grant)

      // Do not publish completed until the SQLite transaction has committed.
      // The callback binds the view to this exact task and authorization cycle.
      const assertCurrent = (): void => {
        if (
          this.disposed ||
          this.task !== task ||
          task.invalidated ||
          task.controller.signal.aborted
        ) {
          throw new CoreError(ErrorCode.CANCELLED, 'Scan task was cancelled')
        }
      }
      assertCurrent()
      if (this.catalogStore) {
        const snapshot: ScanSnapshot = {
          ...task.snapshot,
          status: 'completed',
          coverage: result.coverage,
          error: null,
          finishedAt: new Date().toISOString(),
          progress: {
            ...result.progress,
            currentDirectory: null,
            elapsedMs: Math.max(0, Math.floor(performance.now() - task.started))
          }
        }
        task.catalog = await this.catalogStore.publishAsync(
          task.grant,
          { snapshot, entries: result.entries },
          assertCurrent,
          async () => {
            await runDiscoveryScope(this.pathGuard, task.grant, task.controller.signal, () =>
              this.pathGuard.check(task.grant.workspaceId, '.', 'list-directory', task.grant)
            )
          }
        )
        task.snapshot = snapshot
        // SQLite owns the committed metadata; no long-lived FileEntry array.
      } else {
        task.entries = result.entries
        task.snapshot.progress = result.progress
        task.snapshot.coverage = result.coverage
        task.snapshot.status = 'completed'
        task.snapshot.error = null
      }
    } catch (error) {
      // 取消或失败的任务不发布部分文件列表。
      task.entries = null
      task.catalog = null
      task.snapshot.coverage = null
      if (
        !(error instanceof CatalogPublicationCleanupError) &&
        (task.invalidated ||
          task.controller.signal.aborted ||
          (error instanceof CoreError && error.code === ErrorCode.CANCELLED))
      ) {
        task.snapshot.status = 'cancelled'
        task.snapshot.error = null
      } else {
        task.snapshot.status = 'failed'
        task.snapshot.error = toAppError(error)
      }
    } finally {
      task.snapshot.progress.currentDirectory = null
      // SQLite snapshot records the filesystem scan completion time; publication
      // latency is separate from that scan measurement.
      if (!task.catalog) {
        task.snapshot.progress.elapsedMs = Math.max(0, Math.floor(performance.now() - task.started))
      }
      task.snapshot.finishedAt ??= new Date().toISOString()
    }
  }

  /**
   * 查询指定任务。
   */
  getSnapshot(taskId: string): ScanSnapshot {
    const task = this.requireTask(taskId)

    return this.copySnapshot(task)
  }

  /**
   * 查询工作空间最新的有效扫描任务。
   */
  getCurrent(workspaceId: string): ScanSnapshot | null {
    this.assertAvailable()
    this.invalidateStale()
    const task = this.task
    if (!task || task.invalidated || task.snapshot.workspaceId !== workspaceId) {
      return null
    }
    this.pathGuard.assertAuthorization(task.grant)
    return this.copySnapshot(task)
  }

  /**
   * 请求取消扫描。
   */
  cancel(taskId: string): ScanSnapshot {
    const task = this.requireTask(taskId)
    this.requestCancellation(task)
    return this.copySnapshot(task)
  }

  /**
   * 获取可供 File Catalog 消费的扫描结果。
   *
   * completed + partial 也允许读取，
   * 但消费者必须保留其 coverage 标记。
   */
  getResult(taskId: string): ScanResult {
    const task = this.requireTask(taskId)
    if (task.snapshot.status !== 'completed' || (task.entries === null && !task.catalog)) {
      throw new CoreError(ErrorCode.CONFLICT, 'Scan result is not available')
    }
    return {
      snapshot: this.copySnapshot(task),
      entries: task.catalog ? task.catalog.readAll() : task.entries!.map((entry) => ({ ...entry }))
    }
  }

  /** Trusted Core only. Ordinary catalog queries must not materialize getResult(). */
  getPublishedCatalog(taskId: string): PublishedCatalog | null {
    const task = this.requireTask(taskId)
    if (task.snapshot.status !== 'completed') {
      throw new CoreError(ErrorCode.CONFLICT, 'Scan result is not available')
    }
    return task.catalog
  }

  /**
   * 等待当前任务结束。
   *
   * 主要供 Core 业务流程和自动化测试使用。
   */
  async waitForCompletion(taskId: string): Promise<ScanSnapshot> {
    const task = this.requireTask(taskId)

    await task.done

    return this.getSnapshot(taskId)
  }

  /**
   * 等待当前任务停止并释放资源。
   *
   * 不返回任务数据，
   * 因此也可用于已撤销授权的任务。
   */
  async waitForIdle(): Promise<void> {
    const task = this.task

    if (task) {
      await task.done
    } else if (this.disposal) {
      await this.disposal
    }
  }

  /**
   * 应用退出时终止扫描服务。
   */
  dispose(): void {
    if (this.disposed) {
      return
    }

    this.disposed = true

    const task = this.task

    if (task) {
      this.disposal = task.done
      task.invalidated = true

      task.entries = null
      task.catalog = null

      this.requestCancellation(task)
    }

    this.task = null
  }
}
