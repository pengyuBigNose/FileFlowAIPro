import { z } from 'zod'

import { createResultSchema } from './common.js'

import { ErrorCodeSchema } from './errors.js'

import { FileEntrySchema, RelativeFilePathSchema } from './file.js'

export const MAX_DIRECTORY_PAGE_SIZE = 200

export const MAX_DIRECTORY_ENTRIES = 10_000

export const DEFAULT_DIRECTORY_PAGE_SIZE = 100

/**
 * "." 表示工作空间根目录。
 *
 * 普通 FileEntry 不允许 "."，
 * 但目录浏览请求必须支持根目录。
 */
export const DirectoryPathSchema = z.union([z.literal('.'), RelativeFilePathSchema])

export type DirectoryPath = z.infer<typeof DirectoryPathSchema>

/**
 * 目录浏览参数。
 */
export const DirectoryQuerySchema = z.strictObject({
  workspaceId: z.uuid(),
  relativePath: DirectoryPathSchema,
  includeHidden: z.boolean(),
  directoriesOnly: z.boolean(),
  offset: z.int().nonnegative().max(MAX_DIRECTORY_ENTRIES),
  limit: z.int().min(1).max(MAX_DIRECTORY_PAGE_SIZE)
})

export type DirectoryQuery = z.infer<typeof DirectoryQuerySchema>

/**
 * 当前页跳过项统计。
 *
 * 不返回被拒绝对象的绝对路径或原始异常信息。
 */
export const DirectoryIssueSchema = z.strictObject({
  code: ErrorCodeSchema,

  count: z.int().positive()
})

export type DirectoryIssue = z.infer<typeof DirectoryIssueSchema>

/**
 * 单层目录浏览结果。
 */
export const DirectoryListingSchema = z
  .strictObject({
    workspaceId: z.uuid(),
    relativePath: DirectoryPathSchema,
    entries: z.array(FileEntrySchema).max(MAX_DIRECTORY_PAGE_SIZE),
    offset: z.int().nonnegative().max(MAX_DIRECTORY_ENTRIES),
    nextOffset: z.int().positive().max(MAX_DIRECTORY_ENTRIES).nullable(),
    skipped: z.array(DirectoryIssueSchema)
  })
  .refine(
    (listing) => listing.nextOffset === null || listing.nextOffset > listing.offset,
    'Next offset must advance'
  )

export type DirectoryListing = z.infer<typeof DirectoryListingSchema>

/**
 * 为 Sprint 05.5 的 IPC 接口预留。
 */
export const DirectoryListRequestSchema = z.tuple([DirectoryQuerySchema])

export const DirectoryListResultSchema = createResultSchema(DirectoryListingSchema)
