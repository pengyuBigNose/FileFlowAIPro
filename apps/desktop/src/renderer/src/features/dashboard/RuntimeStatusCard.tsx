import type { ReactElement } from 'react'
import { Alert, Button, Card, Descriptions, Space, Spin, Tag, Typography } from 'antd'
import { ApiOutlined, ReloadOutlined } from '@ant-design/icons'
import { useRuntimeInfo } from '../../shared/hooks/useRuntimeInfo'

export function RuntimeStatusCard(): ReactElement {
  const { state, refresh } = useRuntimeInfo()

  const loading = state.status === 'idle' || state.status === 'loading'

  return (
    <Card
      title={
        <Space>
          <ApiOutlined />
          <span>核心运行时信息</span>
        </Space>
      }
      extra={
        <Button type="text" icon={<ReloadOutlined />} loading={loading} onClick={refresh}>
          刷新
        </Button>
      }
    >
      {loading && (
        <Space>
          <Spin size="small" />

          <Typography.Text type="secondary">正在连接 FileFlow Core...</Typography.Text>
        </Space>
      )}

      {state.status === 'error' && (
        <Alert
          type="error"
          showIcon
          message="Core 连接失败"
          description={`${state.error.code}: ${state.error.message}`}
        />
      )}

      {state.status === 'connected' && (
        <Descriptions column={1} bordered size="small">
          <Descriptions.Item label="Runtime">{state.info.name}</Descriptions.Item>

          <Descriptions.Item label="Version">{state.info.version}</Descriptions.Item>

          <Descriptions.Item label="Protocol Version">
            v{state.info.protocolVersion}
          </Descriptions.Item>

          <Descriptions.Item label="IPC Status">
            <Tag color="success">Connected</Tag>
          </Descriptions.Item>

          <Descriptions.Item label="Execution Mode">Local</Descriptions.Item>
        </Descriptions>
      )}
    </Card>
  )
}
