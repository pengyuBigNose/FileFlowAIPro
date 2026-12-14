import type { PropsWithChildren, ReactElement } from 'react'
import { Layout } from 'antd'

import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { useAppStore } from '../app/store'

export function AppLayout({ children }: PropsWithChildren): ReactElement {
  const activePage = useAppStore((s) => s.activePage)
  return (
    <Layout className="app-shell">
      <Sidebar />
      <Layout className="app-main">
        <Header />
        <Layout.Content key={activePage} className="app-content" id="main-content" tabIndex={-1}>
          {children}
        </Layout.Content>
      </Layout>
    </Layout>
  )
}
