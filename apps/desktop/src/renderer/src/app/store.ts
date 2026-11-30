'应用全局状态管理'

import { create } from 'zustand'
import type { PageId } from './navigation'

interface AppState {
  activePage: PageId
  sidebarCollapsed: boolean

  navigate: (page: PageId) => void
  toggleSidebar: () => void
}

/**
 * 工作台页面状态管理
 */
export const useAppStore = create<AppState>((set) => ({
  activePage: 'dashboard',
  sidebarCollapsed: false,

  navigate: (page) =>
    set({
      activePage: page
    }),

  toggleSidebar: () =>
    set((state) => ({
      sidebarCollapsed: !state.sidebarCollapsed
    }))
}))
