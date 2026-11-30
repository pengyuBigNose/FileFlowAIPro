'IPC 统一注册入口'

import { registerAppHandlers } from './app'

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

  registerAppHandlers()

  registered = true
}
