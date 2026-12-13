import {
  ErrorCode,
  CatalogQuerySchema,
  CatalogLookupSchema,
  CatalogSummaryRequestSchema,
  type CatalogQuery,
  type CatalogLookup,
  type CatalogPage,
  type CatalogSummary,
  type FileEntry
} from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import type { PathGuard } from '../security/path_guard.js'
import type { ScanManager } from './scan_manager.js'
import { FileCatalog } from './file_catalog.js'
import type { PublishedCatalog } from './sqlite_catalog_store.js'

type ReadyCatalog = FileCatalog | PublishedCatalog

/**
 * 文件目录索引服务。
 *
 * 所有业务层查询必须经过此服务，
 * 不直接长期持有 FileCatalog。
 */
export class FileCatalogService {
  private catalog: ReadyCatalog | null = null
  constructor(
    private readonly scanManager: ScanManager,
    private readonly pathGuard: PathGuard
  ) {}

  /**
   * 清除当前缓存的索引。
   *
   * 不修改真实文件和扫描任务。
   */
  clear(): void {
    this.catalog = null
  }

  /**
   * 检查缓存索引是否仍属于当前扫描版本。
   */
  invalidateStale(): void {
    const catalog = this.catalog

    if (!catalog) {
      return
    }

    const current = this.scanManager.getCurrent(catalog.workspaceId)

    if (!current || current.status !== 'completed' || current.taskId !== catalog.taskId) {
      this.clear()
    }
  }

  /**
   * 获取当前工作空间可用的索引。
   *
   * 每次读取之前重新检查扫描任务及授权状态。
   */
  private getReadyCatalog(workspaceId: string, expectedTaskId?: string): ReadyCatalog | null {
    this.invalidateStale()

    // 未授权的 Workspace 不允许查询文件数据。
    this.pathGuard.captureAuthorization(workspaceId)

    const current = this.scanManager.getCurrent(workspaceId)

    if (!current || current.status !== 'completed') {
      return null
    }

    // 拒绝查询已经失效的索引版本。
    if (expectedTaskId !== undefined && current.taskId !== expectedTaskId) {
      throw new CoreError(ErrorCode.CONFLICT, 'Catalog version has changed')
    }

    // 相同扫描任务只建立一次索引。
    if (this.catalog?.workspaceId === workspaceId && this.catalog.taskId === current.taskId) {
      return this.catalog
    }

    const catalog =
      this.scanManager.getPublishedCatalog(current.taskId) ??
      new FileCatalog(this.scanManager.getResult(current.taskId))

    // 整个索引构建过程为同步操作，
    // 不跨越异步授权切换边界。
    this.catalog = catalog

    return catalog
  }

  /**
   * 获取文件统计及索引版本。
   *
   * 尚未完成扫描时返回 null。
   */
  getSummary(workspaceId: string): CatalogSummary | null {
    const parsed = CatalogSummaryRequestSchema.safeParse([workspaceId])

    if (!parsed.success) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid workspace identifier')
    }

    const catalog = this.getReadyCatalog(workspaceId)

    return catalog?.getSummary() ?? null
  }

  /**
   * 分页查询文件目录索引。
   */
  query(input: CatalogQuery): CatalogPage {
    const parsed = CatalogQuerySchema.safeParse(input)

    if (!parsed.success) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid catalog query')
    }

    const query = parsed.data

    const catalog = this.getReadyCatalog(
      query.workspaceId,

      query.taskId
    )

    if (!catalog) {
      throw new CoreError(ErrorCode.CONFLICT, 'File catalog is not ready')
    }

    return catalog.query(query)
  }

  /**
   * 根据相对路径精确查找文件。
   */
  lookup(input: CatalogLookup): FileEntry | null {
    const parsed = CatalogLookupSchema.safeParse(input)

    if (!parsed.success) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid catalog lookup')
    }

    const query = parsed.data

    const catalog = this.getReadyCatalog(
      query.workspaceId,

      query.taskId
    )

    if (!catalog) {
      throw new CoreError(ErrorCode.CONFLICT, 'File catalog is not ready')
    }

    return catalog.lookup(query)
  }
}
