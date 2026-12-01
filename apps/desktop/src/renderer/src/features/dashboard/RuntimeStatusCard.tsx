import type { ReactElement } from 'react'
import { Alert, Button, Card, Descriptions, Space, Spin, Tag, Typography } from 'antd'
import { ApiOutlined, ReloadOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useRuntimeInfo } from '../../shared/hooks/useRuntimeInfo'

export function RuntimeStatusCard(): ReactElement {
  const { t } = useTranslation(['runtime', 'common', 'errors'])
  const { state, refresh } = useRuntimeInfo()
  const loading = state.status === 'idle' || state.status === 'loading'

  return (
    <Card
      title={
        <Space>
          <ApiOutlined />
          <span>{t('title')}</span>
        </Space>
      }
      extra={
        <Button type="text" icon={<ReloadOutlined />} loading={loading} onClick={refresh}>
          {t('common:refresh')}
        </Button>
      }
    >
      {loading && (
        <Space>
          <Spin size="small" />

          <Typography.Text type="secondary">{t('connecting')}</Typography.Text>
        </Space>
      )}

      {state.status === 'error' && (
        <Alert
          type="error"
          showIcon
          message={t('disconnected')}
          description={t(`errors:${state.error.code}`)}
        />
      )}

      {state.status === 'connected' && (
        <Descriptions column={1} bordered size="small">
          <Descriptions.Item label={t('name')}>{state.info.name}</Descriptions.Item>

          <Descriptions.Item label={t('version')}>{state.info.version}</Descriptions.Item>

          <Descriptions.Item label={t('protocolVersion')}>
            v{state.info.protocolVersion}
          </Descriptions.Item>

          <Descriptions.Item label={t('ipcStatus')}>
            <Tag color="success">{t('connected')}</Tag>
          </Descriptions.Item>

          <Descriptions.Item label={t('executionMode')}>{t('local')}</Descriptions.Item>
        </Descriptions>
      )}
    </Card>
  )
}
