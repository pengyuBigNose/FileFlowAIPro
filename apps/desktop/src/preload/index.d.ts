import type { DesktopAPI } from '../shared/desktop_api'

declare global {
  interface Window {
    fileflow: DesktopAPI
  }
}

export {}
