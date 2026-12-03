import { z } from 'zod'

/**
 * 普通文件分类。
 */
export const REGULAR_FILE_CATEGORIES = [
  'document',
  'image',
  'audio',
  'video',
  'archive',
  'spreadsheet',
  'presentation',
  'code',
  'data',
  'executable',
  'other'
] as const

export const RegularFileCategorySchema = z.enum(REGULAR_FILE_CATEGORIES)
export type RegularFileCategory = z.infer<typeof RegularFileCategorySchema>
export const FILE_CATEGORIES = [...REGULAR_FILE_CATEGORIES, 'directory'] as const
export const FileCategorySchema = z.enum(FILE_CATEGORIES)
export type FileCategory = z.infer<typeof FileCategorySchema>

/**
 * 文件系统对象类型。
 */
export const FileKindSchema = z.enum(['file', 'directory'])
export type FileKind = z.infer<typeof FileKindSchema>

/**
 * 协议统一使用正斜杠表示相对路径。
 *
 * 这里只检查数据格式，
 * 实际访问权限仍由 Path Guard 决定。
 */
export const RelativeFilePathSchema = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => {
    if (/[\\:\u0000]/.test(value)) {
      return false
    }

    return value
      .split('/')
      .every((segment) => segment.length > 0 && segment !== '.' && segment !== '..')
  }, 'Invalid relative file path')

/**
 * 文件与目录共享的元数据。
 */
export const FileMetadataSchema = z.strictObject({
  createdAt: z.iso.datetime().nullable(),

  modifiedAt: z.iso.datetime(),

  hidden: z.boolean()
})

export type FileMetadata = z.infer<typeof FileMetadataSchema>

const commonEntryFields = {
  workspaceId: z.uuid(),

  relativePath: RelativeFilePathSchema,

  name: z.string().min(1),

  ...FileMetadataSchema.shape
}

/**
 * 普通文件。
 */
export const RegularFileEntrySchema = z.strictObject({
  ...commonEntryFields,

  kind: z.literal('file'),

  category: RegularFileCategorySchema,

  extension: z.string(),

  size: z.int().nonnegative()
})

export type RegularFileEntry = z.infer<typeof RegularFileEntrySchema>

/**
 * 目录。
 */
export const DirectoryEntrySchema = z.strictObject({
  ...commonEntryFields,

  kind: z.literal('directory'),

  category: z.literal('directory'),

  extension: z.literal(''),

  size: z.null()
})

export type DirectoryEntry = z.infer<typeof DirectoryEntrySchema>

/**
 * 文件发现引擎统一返回结构。
 */
export const FileEntrySchema = z
  .discriminatedUnion('kind', [RegularFileEntrySchema, DirectoryEntrySchema])
  .refine(
    (entry) => entry.relativePath.split('/').at(-1) === entry.name,
    'File name must match the relative path'
  )

export type FileEntry = z.infer<typeof FileEntrySchema>
