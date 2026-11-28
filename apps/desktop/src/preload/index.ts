import { contextBridge } from 'electron'
import type { DesktopAPI } from '../shared/desktop_api'

const desktopAPI: DesktopAPI = {
  apiVersion: 1
}

contextBridge.exposeInMainWorld(
  'fileflow',
  desktopAPI
)