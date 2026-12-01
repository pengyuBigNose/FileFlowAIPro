'IPC 统一注册入口'

import { registerAppHandlers } from './app'
import { registerWorkspaceHandlers } from './workspace'
import { registerSettingsHandlers } from './settings'

let registered = false

/**
 * 初始化全部 IPC Handler。
 *
 * 一个 Main Process 生命周期内只注册一次。
 */
export function registerIpcHandlers(): void {
  if (registered) {
    return
  }

  registerSettingsHandlers()
  registerAppHandlers()
  registerWorkspaceHandlers()

  registered = true
}
