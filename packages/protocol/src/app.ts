"运行时协议"
import { z } from 'zod'
import { createResultSchema } from './common.js'

export const PROTOCOL_VERSION = 1

export const RuntimeInfoSchema = z.strictObject({
  name: z.string().min(1),
  version: z.string().min(1),
  protocolVersion: z.literal(PROTOCOL_VERSION)
})

export type RuntimeInfo = z.infer<typeof RuntimeInfoSchema>

export const RuntimeInfoResultSchema =
  createResultSchema(RuntimeInfoSchema)