'注册应用业务接口'

import { ipcMain } from 'electron'

import { getRuntimeInfo } from '@fileflow/core'

import {
  RuntimeInfoRequestSchema,
  RuntimeInfoResultSchema,
  type RuntimeInfo
} from '@fileflow/protocol'

import { IPC_CHANNELS } from '../../shared/channels'
import { createIpcHandler } from './handler'

/**
 * 注册应用相关 IPC Handler。
 */
export function registerAppHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.APP.GET_RUNTIME_INFO,

    createIpcHandler<[], RuntimeInfo>(
      RuntimeInfoRequestSchema,
      RuntimeInfoResultSchema,
      getRuntimeInfo
    )
  )
}
