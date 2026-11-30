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
