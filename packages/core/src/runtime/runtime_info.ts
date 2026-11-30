"运行时信息"
import {
  PROTOCOL_VERSION,
  RuntimeInfoSchema,
  type RuntimeInfo
} from '@fileflow/protocol'

const CORE_VERSION = '0.1.0'

export function getRuntimeInfo(): RuntimeInfo {
  return RuntimeInfoSchema.parse({
    name: 'FileFlow Core',
    version: CORE_VERSION,
    protocolVersion: PROTOCOL_VERSION
  })
}