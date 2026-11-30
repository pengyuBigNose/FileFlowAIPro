import { Button, Layout, Space, Typography, Tag } from 'antd'
import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import type { ReactElement } from 'react'

import { navigation } from '../app/navigation'
import { useAppStore } from '../app/store'
import { useRuntimeInfo } from '../shared/hooks/useRuntimeInfo'

export function Header(): ReactElement {
  const activePage = useAppStore((s) => s.activePage)
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)
  const { state } = useRuntimeInfo()

  const currentPage = navigation.find((item) => item.key === activePage)

  return (
    <Layout.Header className="app-header">
      <Space>
        <Button
          type="text"
          aria-label="切换侧边栏"
          icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          onClick={toggleSidebar}
        />

        <Typography.Text strong>{currentPage?.label}</Typography.Text>
      </Space>

      <Space size="small">
        {state.status === 'connected' && (
          <>
            <Tag color="success">Core Connected</Tag>

            <Typography.Text type="secondary">v{state.info.version}</Typography.Text>
          </>
        )}

        {(state.status === 'idle' || state.status === 'loading') && (
          <Tag color="processing">Connecting</Tag>
        )}

        {state.status === 'error' && <Tag color="error">Core Disconnected</Tag>}
      </Space>
    </Layout.Header>
  )
}
