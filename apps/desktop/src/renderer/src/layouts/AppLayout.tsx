import type { PropsWithChildren, ReactElement } from 'react'
import { Layout } from 'antd'

import { Sidebar } from './Sidebar'
import { Header } from './Header'

export function AppLayout({ children }: PropsWithChildren): ReactElement {
  return (
    <Layout className="app-shell">
      <Sidebar />

      <Layout className="app-main">
        <Header />

        <Layout.Content className="app-content">{children}</Layout.Content>
      </Layout>
    </Layout>
  )
}
