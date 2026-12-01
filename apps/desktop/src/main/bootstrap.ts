import { app, BrowserWindow } from 'electron'
import { createMainWindow } from './windows/main_window'
import { registerIpcHandlers } from './ipc'

/**
 * 初始化 FileFlow Desktop。
 */
export async function bootstrap(): Promise<void> {
  await app.whenReady()

  app.setAppUserModelId('com.fileflow.ai') // 设置 Windows 平台的 AppUserModelId，确保通知和任务栏图标正常工作。

  registerIpcHandlers() // 注册 IPC Handler

  createMainWindow() // 创建主窗口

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
