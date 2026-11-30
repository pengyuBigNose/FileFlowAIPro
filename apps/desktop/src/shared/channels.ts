/**
 * Desktop IPC 通道注册表。
 *
 * Main 和 Preload 必须使用相同的通道定义。
 */
export const IPC_CHANNELS = {
  APP: {
    GET_RUNTIME_INFO: 'app:get-runtime-info'
  }
} as const
