import { Button, Layout, Space, Typography } from 'antd'
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined
} from '@ant-design/icons'

import { navigation } from '../app/navigation'
import { useAppStore } from '../app/store'

export function Header() {
  const activePage = useAppStore((s) => s.activePage)
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)

  const currentPage = navigation.find(
    (item) => item.key === activePage
  )

  return (
    <Layout.Header className="app-header">
      <Space>
        <Button
          type="text"
          aria-label="切换侧边栏"
          icon={
            collapsed
              ? <MenuUnfoldOutlined />
              : <MenuFoldOutlined />
          }
          onClick={toggleSidebar}
        />

        <Typography.Text strong>
          {currentPage?.label}
        </Typography.Text>
      </Space>

      <Typography.Text type="secondary">
        API v{window.fileflow?.apiVersion ?? 'Unavailable'}
      </Typography.Text>
    </Layout.Header>
  )
}