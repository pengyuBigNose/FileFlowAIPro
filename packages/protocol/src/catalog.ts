import { z } from 'zod'

import { createResultSchema } from './common.js'
import {
  FileEntrySchema,
  FileCategorySchema,
  FileKindSchema,
  RegularFileCategorySchema,
  RelativeFilePathSchema
} from './file.js'
import { ScanCoverageSchema } from './scan.js'

export const MAX_CATALOG_PAGE_SIZE = 200
export const MAX_CATALOG_ENTRIES = 100_000

/**
 * 精确字节数。
 *
 * 多个文件的大小之和可能超过 JS 安全整数范围，
 * 因此统计协议使用十进制字符串。
 */
export const ByteCountSchema = z
  .string()
  .max(32)
  .regex(/^(0|[1-9][0-9]*)$/)

/**
 * 文件排序字段。
 */
export const CatalogSortFieldSchema = z.enum(['name', 'relativePath', 'size', 'modifiedAt'])

export type CatalogSortField = z.infer<typeof CatalogSortFieldSchema>

export const CatalogSortDirectionSchema = z.enum(['asc', 'desc'])

export type CatalogSortDirection = z.infer<typeof CatalogSortDirectionSchema>

/**
 * 文件目录索引查询参数。
 */
export const CatalogQuerySchema = z
  .strictObject({
    workspaceId: z.uuid(),
    taskId: z.uuid(),
    search: z.string().max(256).optional(),
    kind: FileKindSchema.optional(),
    category: FileCategorySchema.optional(),
    extension: z
      .string()
      .max(255)
      .refine((value) => !/[./\\:\u0000]/.test(value), 'Invalid file extension')
      .optional(),
    minSize: z.int().nonnegative().optional(),
    maxSize: z.int().nonnegative().optional(),
    sortBy: CatalogSortFieldSchema,
    sortDirection: CatalogSortDirectionSchema,
    directoriesFirst: z.boolean(),
    offset: z.int().nonnegative().max(MAX_CATALOG_ENTRIES),
    limit: z.int().min(1).max(MAX_CATALOG_PAGE_SIZE)
  })
  .refine(
    (query) =>
      query.minSize === undefined || query.maxSize === undefined || query.minSize <= query.maxSize,
    'Minimum file size cannot exceed maximum file size'
  )

export type CatalogQuery = z.infer<typeof CatalogQuerySchema>

/**
 * 单个文件查找请求。
 */
export const CatalogLookupSchema = z.strictObject({
  workspaceId: z.uuid(),
  taskId: z.uuid(),
  relativePath: RelativeFilePathSchema
})

export type CatalogLookup = z.infer<typeof CatalogLookupSchema>

/**
 * 文件分类统计。
 *
 * 不包含目录，因为目录没有直接文件字节数。
 */
export const CategoryStatisticsSchema = z.strictObject({
  category: RegularFileCategorySchema,
  count: z.int().nonnegative(),
  totalBytes: ByteCountSchema
})

export type CategoryStatistics = z.infer<typeof CategoryStatisticsSchema>

/**
 * 整个扫描结果的文件统计。
 */
export const FileStatisticsSchema = z
  .strictObject({
    totalEntries: z.int().nonnegative(),
    totalFiles: z.int().nonnegative(),
    totalDirectories: z.int().nonnegative(),
    totalBytes: ByteCountSchema,
    hiddenEntries: z.int().nonnegative(),
    categories: z.array(CategoryStatisticsSchema)
  })
  .refine(
    (statistics) => statistics.totalEntries === statistics.totalFiles + statistics.totalDirectories,
    'Invalid file statistics counters'
  )

export type FileStatistics = z.infer<typeof FileStatisticsSchema>

/**
 * 当前文件目录索引摘要。
 */
export const CatalogSummarySchema = z.strictObject({
  workspaceId: z.uuid(),
  taskId: z.uuid(),
  coverage: ScanCoverageSchema,
  includeHidden: z.boolean(),
  scannedAt: z.iso.datetime(),
  statistics: FileStatisticsSchema
})

export type CatalogSummary = z.infer<typeof CatalogSummarySchema>

/**
 * 分页查询结果。
 */
export const CatalogPageSchema = z
  .strictObject({
    workspaceId: z.uuid(),
    taskId: z.uuid(),
    coverage: ScanCoverageSchema,
    entries: z.array(FileEntrySchema).max(MAX_CATALOG_PAGE_SIZE),
    total: z.int().nonnegative().max(MAX_CATALOG_ENTRIES),
    offset: z.int().nonnegative().max(MAX_CATALOG_ENTRIES),
    limit: z.int().min(1).max(MAX_CATALOG_PAGE_SIZE),
    nextOffset: z.int().positive().max(MAX_CATALOG_ENTRIES).nullable()
  })
  .refine(
    (page) =>
      page.entries.length <= page.limit &&
      (page.nextOffset === null || (page.nextOffset > page.offset && page.nextOffset < page.total)),

    'Invalid catalog pagination'
  )

export type CatalogPage = z.infer<typeof CatalogPageSchema>

/**
 * 为 Sprint 05.5 预留 IPC 协议。
 */
export const CatalogQueryRequestSchema = z.tuple([CatalogQuerySchema])

export const CatalogLookupRequestSchema = z.tuple([CatalogLookupSchema])

export const CatalogSummaryRequestSchema = z.tuple([z.uuid()])

export const CatalogPageResultSchema = createResultSchema(CatalogPageSchema)

export const CatalogLookupResultSchema = createResultSchema(FileEntrySchema.nullable())

export const CatalogSummaryResultSchema = createResultSchema(CatalogSummarySchema.nullable())
