import { Button, Dropdown, Layout, Space, Typography, Tag } from 'antd'
import {
  BgColorsOutlined,
  FolderOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  WarningOutlined
} from '@ant-design/icons'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { useAppStore } from '../app/store'
import { useRuntimeInfo } from '../shared/hooks/useRuntimeInfo'
import { LanguageSwitcher } from '../shared/components/LanguageSwitcher'
import { useWorkspaceStore } from '../features/workspace/store'
import { useSettingsStore } from '../features/settings/store'
import { getShellCopy } from '../shared/design/shell_copy'

export function Header(): ReactElement {
  const activePage = useAppStore((s) => s.activePage)
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)
  const navigate = useAppStore((s) => s.navigate)
  const { state } = useRuntimeInfo()
  const { t, i18n } = useTranslation(['navigation', 'runtime', 'workspace', 'settings'])
  const copy = getShellCopy(i18n.resolvedLanguage)
  const workspace = useWorkspaceStore((s) => s.snapshot)
  const workspaceBusy = useWorkspaceStore((s) => s.busy)
  const preferences = useSettingsStore((s) => s.snapshot.preferences)
  const settingsBusy = useSettingsStore((s) => s.busy)
  const settingsError = useSettingsStore((s) => s.error)
  const save = useSettingsStore((s) => s.save)
  const switching = workspaceBusy === 'select' || workspaceBusy === 'close'
  const workspaceLabel = switching
    ? copy.workspaceSwitching
    : (workspace.workspace?.name ?? t('workspace:empty'))

  return (
    <Layout.Header className="app-header">
      <div className="ff-header-context">
        <Button
          type="text"
          aria-label={collapsed ? copy.expand : copy.collapse}
          aria-expanded={!collapsed}
          title={collapsed ? copy.expand : copy.collapse}
          icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          onClick={toggleSidebar}
        />
        <Typography.Text strong className="ff-header-page">
          {t(activePage)}
        </Typography.Text>
        <span className="ff-header-divider" aria-hidden="true" />
        <Button
          type="text"
          className="ff-header-workspace"
          title={workspaceLabel}
          aria-label={`${copy.openFiles}: ${workspaceLabel}`}
          icon={<FolderOutlined />}
          onClick={() => navigate('files')}
        >
          <span className="ff-header-workspace-name">{workspaceLabel}</span>
        </Button>
      </div>
      <Space size="small" className="ff-header-actions">
        <LanguageSwitcher />
        <Dropdown
          trigger={['click']}
          menu={{
            selectable: true,
            selectedKeys: [preferences.theme],
            items: [
              { key: 'light', label: t('settings:light') },
              { key: 'dark', label: t('settings:dark') },
              { key: 'system', label: t('settings:system') }
            ],
            onClick: ({ key }): void => {
              if (key === 'light' || key === 'dark' || key === 'system') {
                void save({ ...preferences, theme: key })
              }
            }
          }}
          disabled={settingsBusy}
        >
          <Button
            type="text"
            icon={<BgColorsOutlined />}
            aria-label={copy.appearance}
            title={copy.appearance}
            disabled={settingsBusy}
          />
        </Dropdown>
        {settingsError && (
          <Button
            type="text"
            danger
            icon={<WarningOutlined />}
            title={copy.settingsFailed}
            aria-label={copy.settingsFailed}
            onClick={() => navigate('settings')}
          />
        )}
        <div className="ff-runtime-indicator" role="status">
          {state.status === 'connected' ? (
            <Tag color="success" title={`v${state.info.version}`}>
              {t('runtime:connected')}
            </Tag>
          ) : state.status === 'error' ? (
            <Tag color="error">{t('runtime:disconnected')}</Tag>
          ) : (
            <Tag color="processing">{t('runtime:connecting')}</Tag>
          )}
        </div>
      </Space>
    </Layout.Header>
  )
}
