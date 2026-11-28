import { AppProviders } from './providers'
import { useAppStore } from './store'

import { AppLayout } from '../layouts/AppLayout'

import { DashboardPage } from '../features/dashboard/DashboardPage'
import { FilesPage } from '../features/files/FilesPage'
import { DuplicatesPage } from '../features/duplicates/DuplicatesPage'
import { AutomationPage } from '../features/automation/AutomationPage'
import { HistoryPage } from '../features/history/HistoryPage'

import type { PageId } from './navigation'
import type { ComponentType } from 'react'

const pages: Record<PageId, ComponentType> = {
  dashboard: DashboardPage,
  files: FilesPage,
  duplicates: DuplicatesPage,
  automation: AutomationPage,
  history: HistoryPage
}

export function App() {
  const activePage = useAppStore((s) => s.activePage)

  const Page = pages[activePage]

  return (
    <AppProviders>
      <AppLayout>
        <Page />
      </AppLayout>
    </AppProviders>
  )
}