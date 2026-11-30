'统一 IPC 请求处理器'

import type { IpcMainInvokeEvent } from 'electron'
import { ErrorCode, success, failure, type Result } from '@fileflow/protocol'
import { toAppError } from '@fileflow/core'
import { isTrustedSender } from './security'

/**
 * 最小运行时 Schema 接口。
 *
 * 兼容 Zod 的 safeParse 方法，
 * 避免 IPC 基础设施直接依赖具体校验库。
 */
interface Schema<T> {
  safeParse(value: unknown):
    | {
        success: true
        data: T
      }
    | {
        success: false
      }
}

/**
 * IPC 处理器类型。
 */
type IpcHandler<T> = (event: IpcMainInvokeEvent, ...rawArgs: unknown[]) => Promise<Result<T>>

/**
 * 创建统一的 IPC Handler。
 *
 * 处理流程：
 * 1. 检查请求来源
 * 2. 校验请求参数
 * 3. 执行业务逻辑
 * 4. 校验响应数据
 * 5. 转换异常
 */
export function createIpcHandler<TArgs extends unknown[], TData>(
  inputSchema: Schema<TArgs>,
  outputSchema: Schema<Result<TData>>,
  execute: (event: IpcMainInvokeEvent, ...args: TArgs) => TData | Promise<TData>
): IpcHandler<TData> {
  return async (event, ...rawArgs): Promise<Result<TData>> => {
    try {
      // 1. 验证 IPC 来源。
      if (!isTrustedSender(event)) {
        return failure({
          code: ErrorCode.PERMISSION_DENIED,
          message: 'Untrusted IPC sender'
        })
      }

      // 2. 校验请求参数。
      const input = inputSchema.safeParse(rawArgs)

      if (!input.success) {
        return failure({
          code: ErrorCode.INVALID_ARGUMENT,
          message: 'Invalid IPC request arguments'
        })
      }

      // 3. 调用业务逻辑。将可信的 Electron Event 传递给宿主业务回调。
      const data = await execute(event, ...input.data)

      // 4. 生成并校验标准响应。
      const response = outputSchema.safeParse(success(data))

      if (!response.success) {
        return failure({
          code: ErrorCode.INTERNAL_ERROR,
          message: 'Invalid IPC response'
        })
      }

      return response.data
    } catch (error) {
      // 5. 转换内部异常，避免暴露系统细节。
      return failure(toAppError(error))
    }
  }
}
