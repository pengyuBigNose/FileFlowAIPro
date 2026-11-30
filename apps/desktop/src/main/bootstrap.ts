import { app, BrowserWindow } from 'electron'
import { createMainWindow } from './windows/main_window'
import { registerIpcHandlers } from './ipc'

/**
 * 初始化 FileFlow Desktop。
 */
export async function bootstrap(): Promise<void> {
  await app.whenReady()

  app.setAppUserModelId('com.fileflow.ai')

  registerIpcHandlers()

  createMainWindow()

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
