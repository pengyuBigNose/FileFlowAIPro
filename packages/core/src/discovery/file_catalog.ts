import {
  ErrorCode,
  FileEntrySchema,
  ScanSnapshotSchema,
  CatalogSummarySchema,
  CatalogPageSchema,
  CatalogQuerySchema,
  CatalogLookupSchema,
  MAX_CATALOG_ENTRIES,
  type FileEntry,
  type FileCategory,
  type CatalogQuery,
  type CatalogLookup,
  type CatalogSummary,
  type CatalogPage
} from '@fileflow/protocol'

import { CoreError } from '../errors.js'

import type { ScanResult } from './scan_manager.js'

import { createFilePredicate, createFileComparator } from './file_search.js'

import { calculateFileStatistics } from './file_statistics.js'

/**
 * 向辅助索引中添加一个路径键。
 */
function addToIndex<K>(
  index: Map<K, Set<string>>,

  key: K,

  path: string
): void {
  let paths = index.get(key)

  if (!paths) {
    paths = new Set<string>()

    index.set(key, paths)
  }

  paths.add(path)
}

/**
 * 一次已完成扫描对应的文件目录索引。
 *
 * 创建后不再修改索引内容。
 */
export class FileCatalog {
  readonly workspaceId: string

  readonly taskId: string

  private readonly pathIndex = new Map<string, FileEntry>()

  private readonly categoryIndex = new Map<FileCategory, Set<string>>()

  private readonly extensionIndex = new Map<string, Set<string>>()

  private readonly summary: CatalogSummary

  constructor(result: ScanResult) {
    const snapshot = ScanSnapshotSchema.parse(result.snapshot)

    if (
      snapshot.status !== 'completed' ||
      snapshot.coverage === null ||
      snapshot.finishedAt === null
    ) {
      throw new CoreError(ErrorCode.CONFLICT, 'Scan result is not ready for indexing')
    }

    if (result.entries.length > MAX_CATALOG_ENTRIES) {
      throw new CoreError(ErrorCode.CONFLICT, 'Catalog entry limit exceeded')
    }

    this.workspaceId = snapshot.workspaceId

    this.taskId = snapshot.taskId

    // 建立索引。
    for (const input of result.entries) {
      const parsed = FileEntrySchema.safeParse(input)

      if (!parsed.success) {
        throw new CoreError(ErrorCode.INTERNAL_ERROR, 'Invalid file entry in scan result')
      }

      const entry = parsed.data

      if (entry.workspaceId !== this.workspaceId) {
        throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Catalog contains a different workspace')
      }

      if (this.pathIndex.has(entry.relativePath)) {
        throw new CoreError(ErrorCode.CONFLICT, 'Duplicate relative path in scan result')
      }

      Object.freeze(entry)

      this.pathIndex.set(
        entry.relativePath,

        entry
      )

      addToIndex(
        this.categoryIndex,

        entry.category,

        entry.relativePath
      )

      if (entry.kind === 'file') {
        addToIndex(
          this.extensionIndex,

          entry.extension,

          entry.relativePath
        )
      }
    }

    const statistics = calculateFileStatistics(Array.from(this.pathIndex.values()))

    // 检查扫描进度与最终索引数据是否一致。
    if (
      statistics.totalFiles !== snapshot.progress.files ||
      statistics.totalDirectories !== snapshot.progress.directories
    ) {
      throw new CoreError(ErrorCode.CONFLICT, 'Scan counters do not match catalog entries')
    }

    this.summary = CatalogSummarySchema.parse({
      workspaceId: this.workspaceId,

      taskId: this.taskId,

      coverage: snapshot.coverage,

      includeHidden: snapshot.includeHidden,

      scannedAt: snapshot.finishedAt,

      statistics
    })
  }

  /**
   * 确认请求属于当前索引版本。
   */
  private assertScope(
    workspaceId: string,

    taskId: string
  ): void {
    if (workspaceId !== this.workspaceId) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Catalog belongs to another workspace')
    }

    if (taskId !== this.taskId) {
      throw new CoreError(ErrorCode.CONFLICT, 'Catalog version has changed')
    }
  }

  /**
   * 返回独立的统计摘要。
   */
  getSummary(): CatalogSummary {
    return CatalogSummarySchema.parse(this.summary)
  }

  /**
   * 根据精确相对路径查找文件。
   *
   * 不使用大小写转换或 Unicode 规范化
   * 修改文件身份键。
   */
  lookup(input: CatalogLookup): FileEntry | null {
    const parsed = CatalogLookupSchema.safeParse(input)

    if (!parsed.success) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid catalog lookup')
    }

    const query = parsed.data

    this.assertScope(
      query.workspaceId,

      query.taskId
    )

    const entry = this.pathIndex.get(query.relativePath)

    return entry ? { ...entry } : null
  }

  /**
   * 选择规模最小的可用辅助索引。
   */
  private getCandidates(query: CatalogQuery): Iterable<FileEntry> {
    let candidatePaths: Set<string> | undefined

    if (query.category !== undefined) {
      candidatePaths = this.categoryIndex.get(query.category)

      if (!candidatePaths) {
        return []
      }
    }

    if (query.extension !== undefined) {
      const extensionPaths = this.extensionIndex.get(query.extension.toLowerCase())

      if (!extensionPaths) {
        return []
      }

      if (!candidatePaths || extensionPaths.size < candidatePaths.size) {
        candidatePaths = extensionPaths
      }
    }

    if (!candidatePaths) {
      return this.pathIndex.values()
    }

    const candidates: FileEntry[] = []

    for (const path of candidatePaths) {
      const entry = this.pathIndex.get(path)

      if (entry) {
        candidates.push(entry)
      }
    }

    return candidates
  }

  /**
   * 查询、筛选、排序并分页。
   */
  query(input: CatalogQuery): CatalogPage {
    const parsed = CatalogQuerySchema.safeParse(input)

    if (!parsed.success) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid catalog query')
    }

    const query = parsed.data

    this.assertScope(
      query.workspaceId,

      query.taskId
    )

    const predicate = createFilePredicate(query)

    const comparator = createFileComparator(query)

    const matched: FileEntry[] = []

    for (const entry of this.getCandidates(query)) {
      if (predicate(entry)) {
        matched.push(entry)
      }
    }

    matched.sort(comparator)

    const total = matched.length

    const entries = matched.slice(
      query.offset,

      query.offset + query.limit
    )

    const consumed = query.offset + entries.length

    const nextOffset = consumed < total ? consumed : null

    return CatalogPageSchema.parse({
      workspaceId: this.workspaceId,

      taskId: this.taskId,

      coverage: this.summary.coverage,

      entries,

      total,

      offset: query.offset,

      limit: query.limit,

      nextOffset
    })
  }
}
