import { app, BrowserWindow } from 'electron'
import { createMainWindow } from './windows/main_window'

export async function bootstrap(): Promise<void> {
  await app.whenReady()

  app.setAppUserModelId('com.fileflow.ai')

  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
