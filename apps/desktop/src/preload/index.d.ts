import type { DesktopAPI } from '../shared/desktop-api'

declare global {
  interface Window {
    fileflow: DesktopAPI
  }
}

export {}
