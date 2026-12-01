import { Layout, Menu } from 'antd'
import {
  DashboardOutlined,
  FolderOpenOutlined,
  CopyOutlined,
  ApartmentOutlined,
  HistoryOutlined,
  SettingOutlined
} from '@ant-design/icons'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { navigation, type PageId } from '../app/navigation'

import { useAppStore } from '../app/store'
import { useThemeMode } from '../shared/hooks/useThemeMode'

const icons = {
  dashboard: <DashboardOutlined />,
  files: <FolderOpenOutlined />,
  duplicates: <CopyOutlined />,
  automation: <ApartmentOutlined />,
  history: <HistoryOutlined />,
  settings: <SettingOutlined />
}

export function Sidebar(): ReactElement {
  const activePage = useAppStore((s) => s.activePage)
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const navigate = useAppStore((s) => s.navigate)
  const themeMode = useThemeMode()
  const { t } = useTranslation(['navigation', 'common'])

  const menuItems = navigation.map((item) => ({
    key: item.key,
    label: t(item.key),
    icon: icons[item.key]
  }))

  return (
    <Layout.Sider
      width={220}
      collapsedWidth={64}
      collapsed={collapsed}
      theme={themeMode}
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
        theme={themeMode}
      />

      <div className="sidebar-footer">
        <span className="status-dot" />
        {!collapsed && <span>Local Mode</span>}
      </div>
    </Layout.Sider>
  )
}
