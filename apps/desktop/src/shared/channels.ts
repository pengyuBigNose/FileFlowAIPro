/**
 * Desktop IPC 通道注册表。
 *
 * Main 和 Preload 必须使用相同的通道定义。
 */
export const IPC_CHANNELS = {
  APP: {
    GET_RUNTIME_INFO: 'app:get-runtime-info'
  },
  WORKSPACE: {
    SELECT_DIRECTORY: 'workspace:select-directory', // 打开目录选择器并注册工作空间
    GET_CURRENT: 'workspace:get-current', // 获取当前工作空间信息
    CLOSE: 'workspace:close', // 关闭当前工作空间
    OPEN_RECENT: 'workspace:open-recent' // 打开最近的工作空间
  },
  SETTINGS: {
    GET: 'settings:get', // 获取设置
    UPDATE: 'settings:update' // 更新设置
  }
} as const
