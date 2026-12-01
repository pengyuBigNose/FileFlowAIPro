import { Button, Layout, Space, Typography, Tag } from 'antd'
import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { useAppStore } from '../app/store'
import { useRuntimeInfo } from '../shared/hooks/useRuntimeInfo'
import { LanguageSwitcher } from '../shared/components/LanguageSwitcher'

export function Header(): ReactElement {
  const activePage = useAppStore((s) => s.activePage)
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)
  const { state } = useRuntimeInfo()
  const { t } = useTranslation(['navigation', 'runtime'])

  return (
    <Layout.Header className="app-header">
      <Space>
        <Button
          type="text"
          aria-label="切换侧边栏"
          icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          onClick={toggleSidebar}
        />

        <Typography.Text strong>{t(activePage)}</Typography.Text>
      </Space>

      <Space size="small">
        <LanguageSwitcher />
        {state.status === 'connected' && (
          <>
            <Tag color="success">Core Connected</Tag>

            <Typography.Text type="secondary">v{state.info.version}</Typography.Text>
          </>
        )}

        {(state.status === 'idle' || state.status === 'loading') && (
          <Tag color="processing">{t('runtime:connecting')}</Tag>
        )}

        {state.status === 'error' && <Tag color="error">{t('runtime:disconnected')}</Tag>}
      </Space>
    </Layout.Header>
  )
}
