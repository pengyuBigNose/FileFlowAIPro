import { z } from 'zod'
import { createResultSchema } from './common.js'

/**
 * 工作空间数据契约。
 */
export const WorkspaceSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  rootPath: z.string().min(1),
  createdAt: z.iso.datetime()
})

export type Workspace = z.infer<typeof WorkspaceSchema>

/**
 * 所有 Workspace IPC 接口均不接受外部路径参数。
 */
export const WorkspaceRequestSchema = z.tuple([])

/**
 * 创建或查询工作空间的响应。
 */
export const WorkspaceResultSchema = createResultSchema(WorkspaceSchema.nullable())

/**
 * 关闭工作空间的响应。
 */
export const WorkspaceCloseResultSchema = createResultSchema(z.null())

/**
 * 查询工作空间历史记录时只能传入 ID。
 * 不允许 Renderer 直接传入待授权路径。
 */
export const WorkspaceRecentRequestSchema = z.tuple([z.uuid()])

/**
 * 工作空间运行状态快照。
 */
export const WorkspaceSnapshotSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('empty'),
    workspace: z.null(),
    recent: z.array(WorkspaceSchema)
  }),

  z.strictObject({
    status: z.enum(['pending', 'authorized', 'unavailable']),
    workspace: WorkspaceSchema,
    recent: z.array(WorkspaceSchema)
  })
])

export type WorkspaceSnapshot = z.infer<typeof WorkspaceSnapshotSchema>

export const WorkspaceSnapshotResultSchema = createResultSchema(WorkspaceSnapshotSchema)

/**
 * 目录选择结果。
 * 用户取消选择时 selected 为 false。
 */
export const WorkspaceSelectionSchema = z.strictObject({
  selected: z.boolean(),
  snapshot: WorkspaceSnapshotSchema
})

export type WorkspaceSelection = z.infer<typeof WorkspaceSelectionSchema>

export const WorkspaceSelectionResultSchema = createResultSchema(WorkspaceSelectionSchema)
