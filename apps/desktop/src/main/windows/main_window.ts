import { BrowserWindow, app } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { registerTrustedRenderer } from '../ipc/security'

/**
 * 创建 FileFlow AI 主窗口。
 */
export function createMainWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    title: 'FileFlow AI',
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f6f8fa',

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })

  // 禁止 Renderer 任意创建新窗口。
  mainWindow.once('ready-to-show', (): void => {
    mainWindow.show()
  })

  // 禁止 Renderer 任意创建新窗口。
  mainWindow.webContents.setWindowOpenHandler(() => ({
    action: 'deny'
  }))

  // 禁止网页主动导航到其他页面。
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault()
  })

  // 开发环境使用 Vite Dev Server。
  const devUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
  // 生产环境使用本地 Renderer 构建产物。
  const rendererUrl = devUrl
    ? new URL(devUrl).href
    : pathToFileURL(join(__dirname, '../renderer/index.html')).href

  // 必须在加载页面之前建立信任关系。
  registerTrustedRenderer(mainWindow.webContents, rendererUrl)

  void mainWindow.loadURL(rendererUrl).catch((error: unknown): void => {
    console.error('[FileFlow] Failed to load renderer', error)

    if (!mainWindow.isDestroyed()) {
      mainWindow.destroy()
    }
  })

  return mainWindow
}
