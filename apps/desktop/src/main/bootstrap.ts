import { app, BrowserWindow, dialog } from 'electron'
import { createMainWindow } from './windows/main_window'
import { registerIpcHandlers } from './ipc'
import { initializeStorage, closeStorage } from './storage'

/**
 * 初始化 FileFlow Desktop。
 */
export async function bootstrap(): Promise<void> {
  // 防止多个 FileFlow 实例同时管理应用状态。
  const hasLock = app.requestSingleInstanceLock()
  if (!hasLock) {
    app.quit()
    return
  }
  app.on('second-instance', (): void => {
    // 当用户尝试启动第二个实例时，聚焦到主窗口。
    const window = BrowserWindow.getAllWindows()[0]
    if (!window) {
      return
    }
    if (window.isMinimized()) {
      window.restore()
    }
    window.focus()
  })
  await app.whenReady()
  app.setAppUserModelId('com.fileflow.ai') // 设置 Windows 平台的 AppUserModelId，确保通知和任务栏图标正常工作。
  app.once('will-quit', (): void => {
    // 应用退出时释放数据库连接
    closeStorage() // 关闭数据库连接
  })
  try {
    const storage = initializeStorage() // 初始化数据库连接
    await storage.workspace.restore() // 恢复工作空间
    registerIpcHandlers() // 注册 IPC Handler
    createMainWindow() // 创建主窗口
  } catch (error) {
    // 初始化失败，显示错误提示并退出应用
    console.error('[FileFlow] Application initialization failed', error)
    closeStorage()
    dialog.showErrorBox(
      'FileFlow AI',
      'Failed to initialize application storage. ' + 'Please check the application data and logs.'
    )
    app.quit()
    return
  }

  app.on('activate', (): void => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })

  app.on('window-all-closed', (): void => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
