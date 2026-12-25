'应用全局状态管理'

import { create } from 'zustand'
import type { PageId } from './navigation'
import type { CatalogIntent } from '../shared/design/analysis_model'

interface AppState {
  activePage: PageId
  sidebarCollapsed: boolean
  catalogIntent: CatalogIntent | null
  openCatalog: (intent: CatalogIntent) => void

  navigate: (page: PageId) => void
  toggleSidebar: () => void
}

/**
 * 工作台页面状态管理
 */
export const useAppStore = create<AppState>((set) => ({
  activePage: 'dashboard',
  sidebarCollapsed: false,
  catalogIntent: null,

  openCatalog: (intent) => set({ activePage: 'files', catalogIntent: intent }),

  navigate: (page) =>
    set({
      activePage: page
    }),

  toggleSidebar: () =>
    set((state) => ({
      sidebarCollapsed: !state.sidebarCollapsed
    }))
}))
