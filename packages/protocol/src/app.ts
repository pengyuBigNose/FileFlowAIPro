'运行时协议'
import { z } from 'zod'
import { createResultSchema } from './common.js'

export const PROTOCOL_VERSION = 1

/**
 * 获取运行时信息不需要任何请求参数。
 */
export const RuntimeInfoRequestSchema = z.tuple([])

/**
 * Core 运行时信息。
 */
export const RuntimeInfoSchema = z.strictObject({
  name: z.string().min(1),
  version: z.string().min(1),
  protocolVersion: z.literal(PROTOCOL_VERSION)
})

export type RuntimeInfo = z.infer<typeof RuntimeInfoSchema>

/**
 * 标准运行时信息响应。
 */
export const RuntimeInfoResultSchema = createResultSchema(RuntimeInfoSchema)
