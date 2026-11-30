import { Layout, Menu } from 'antd'
import {
  DashboardOutlined,
  FolderOpenOutlined,
  CopyOutlined,
  ApartmentOutlined,
  HistoryOutlined
} from '@ant-design/icons'
import type { ReactElement } from 'react'

import { navigation, type PageId } from '../app/navigation'

import { useAppStore } from '../app/store'

const icons = {
  dashboard: <DashboardOutlined />,
  files: <FolderOpenOutlined />,
  duplicates: <CopyOutlined />,
  automation: <ApartmentOutlined />,
  history: <HistoryOutlined />
}

const menuItems = navigation.map((item) => ({
  key: item.key,
  label: item.label,
  icon: icons[item.key]
}))

export function Sidebar(): ReactElement {
  const activePage = useAppStore((s) => s.activePage)
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const navigate = useAppStore((s) => s.navigate)

  return (
    <Layout.Sider
      width={220}
      collapsedWidth={64}
      collapsed={collapsed}
      theme="light"
      className="app-sidebar"
    >
      <div className="app-logo">
        <FolderOpenOutlined />
        {!collapsed && <span>FileFlow AI</span>}
      </div>

      <Menu
        mode="inline"
        selectedKeys={[activePage]}
        items={menuItems}
        onClick={({ key }) => navigate(key as PageId)}
        style={{ borderInlineEnd: 0 }}
      />

      <div className="sidebar-footer">
        <span className="status-dot" />
        {!collapsed && <span>Local Mode</span>}
      </div>
    </Layout.Sider>
  )
}
