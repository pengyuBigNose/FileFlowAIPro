import { Layout, Menu, type MenuProps } from 'antd'
import {
  DashboardOutlined,
  FolderOpenOutlined,
  CopyOutlined,
  ApartmentOutlined,
  HistoryOutlined,
  SettingOutlined,
  SafetyCertificateOutlined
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
  const { t } = useTranslation('navigation')

  const item = (key: PageId): { key: PageId; label: string; icon: ReactElement } => ({
    key,
    label: t(key),
    icon: icons[key]
  })
  const menuItems: MenuProps['items'] = collapsed
    ? navigation.map(({ key }) => item(key))
    : [
        {
          type: 'group',
          label: t('workspaceGroup'),
          children: [item('dashboard'), item('files')]
        },
        {
          type: 'group',
          label: t('toolsGroup'),
          children: [item('duplicates'), item('automation'), item('history')]
        },
        { type: 'group', label: t('settingsGroup'), children: [item('settings')] }
      ]

  return (
    <Layout.Sider
      width={232}
      collapsedWidth={64}
      collapsed={collapsed}
      theme={themeMode}
      className="app-sidebar"
    >
      <div className={`app-logo${collapsed ? ' app-logo-compact' : ''}`}>
        <span className="ff-brand-mark" aria-hidden="true">
          <FolderOpenOutlined />
        </span>
        {!collapsed && <span className="ff-brand-name">FileFlow AI</span>}
      </div>
      <nav className="ff-navigation" aria-label={t('navigation')}>
        <Menu
          mode="inline"
          inlineCollapsed={collapsed}
          selectedKeys={[activePage]}
          items={menuItems}
          onClick={({ key }) => navigate(key as PageId)}
          theme={themeMode}
        />
      </nav>
      <div className="sidebar-footer" title={t('local')}>
        <SafetyCertificateOutlined aria-hidden="true" />
        {!collapsed && <span>{t('local')}</span>}
      </div>
    </Layout.Sider>
  )
}
