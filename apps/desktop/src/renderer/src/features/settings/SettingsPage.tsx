import type { ReactElement } from 'react'

import { Alert, Button, Card, Divider, Popconfirm, Radio, Space, Tabs, Typography } from 'antd'

import {
  GlobalOutlined,
  BgColorsOutlined,
  InfoCircleOutlined,
  ReloadOutlined
} from '@ant-design/icons'

import { useTranslation } from 'react-i18next'
import type { ThemeMode } from '@fileflow/protocol'
import { LanguageSwitcher } from '../../shared/components/LanguageSwitcher'
import { RuntimeStatusCard } from '../dashboard/RuntimeStatusCard'
import { useSettingsStore } from './store'

export function SettingsPage(): ReactElement {
  const { t } = useTranslation(['settings', 'common', 'errors'])
  const snapshot = useSettingsStore((state) => state.snapshot)
  const busy = useSettingsStore((state) => state.busy)
  const error = useSettingsStore((state) => state.error)
  const save = useSettingsStore((state) => state.save)
  const reset = useSettingsStore((state) => state.reset)
  const load = useSettingsStore((state) => state.load)

  function handleThemeChange(mode: ThemeMode): void {
    void save({
      ...snapshot.preferences,
      theme: mode
    })
  }

  return (
    <div className="page">
      <div className="page-heading">
        <Typography.Title level={2}>{t('title')}</Typography.Title>

        <Typography.Text type="secondary">{t('description')}</Typography.Text>
      </div>

      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        {error && (
          <Alert
            type="error"
            showIcon
            message={t('saveError')}
            description={t(`errors:${error.code}`)}
            action={
              <Button
                size="small"
                disabled={busy}
                onClick={(): void => {
                  void load()
                }}
              >
                {t('common:retry')}
              </Button>
            }
          />
        )}

        <Card>
          <Tabs
            defaultActiveKey="general"
            items={[
              {
                key: 'general',

                label: (
                  <Space>
                    <GlobalOutlined />
                    {t('general')}
                  </Space>
                ),

                children: (
                  <Space direction="vertical" size="large" style={{ width: '100%' }}>
                    <div className="settings-row">
                      <div>
                        <Typography.Text strong>{t('language')}</Typography.Text>

                        <Typography.Paragraph type="secondary">
                          {t('languageDescription')}
                        </Typography.Paragraph>
                      </div>

                      <LanguageSwitcher />
                    </div>

                    <Typography.Text type="secondary">{t('savedLocally')}</Typography.Text>
                  </Space>
                )
              },
              {
                key: 'appearance',

                label: (
                  <Space>
                    <BgColorsOutlined />
                    {t('appearance')}
                  </Space>
                ),

                children: (
                  <Space direction="vertical" size="large" style={{ width: '100%' }}>
                    <div>
                      <Typography.Text strong>{t('theme')}</Typography.Text>

                      <Typography.Paragraph type="secondary">
                        {t('themeDescription')}
                      </Typography.Paragraph>
                    </div>

                    <Radio.Group
                      value={snapshot.preferences.theme}
                      disabled={busy}
                      onChange={(event): void => {
                        handleThemeChange(event.target.value as ThemeMode)
                      }}
                      optionType="button"
                      buttonStyle="solid"
                      options={[
                        {
                          label: t('light'),
                          value: 'light'
                        },
                        {
                          label: t('dark'),
                          value: 'dark'
                        },
                        {
                          label: t('system'),
                          value: 'system'
                        }
                      ]}
                    />
                  </Space>
                )
              },
              {
                key: 'about',

                label: (
                  <Space>
                    <InfoCircleOutlined />
                    {t('about')}
                  </Space>
                ),

                children: (
                  <Space direction="vertical" size="large" style={{ width: '100%' }}>
                    <div>
                      <Typography.Title level={3}>FileFlow AI</Typography.Title>

                      <Typography.Text type="secondary">{t('productDescription')}</Typography.Text>
                    </div>

                    <Divider />

                    <RuntimeStatusCard />
                  </Space>
                )
              }
            ]}
          />
        </Card>

        <Card title={t('reset')}>
          <div className="settings-row">
            <Typography.Text type="secondary">{t('resetDescription')}</Typography.Text>

            <Popconfirm
              title={t('resetConfirm')}
              okText={t('common:confirm')}
              cancelText={t('common:cancel')}
              onConfirm={reset}
            >
              <Button icon={<ReloadOutlined />} disabled={busy}>
                {t('reset')}
              </Button>
            </Popconfirm>
          </div>
        </Card>
      </Space>
    </div>
  )
}
