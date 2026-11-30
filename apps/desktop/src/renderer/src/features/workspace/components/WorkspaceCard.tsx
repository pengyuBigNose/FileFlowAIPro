import type { ReactElement } from 'react'
import { Alert, Button, Card, Descriptions, Empty, Popconfirm, Space, Tag, Typography } from 'antd'
import { FolderOpenOutlined, FolderOutlined, CloseCircleOutlined } from '@ant-design/icons'
import { useWorkspaceStore } from '../store'

export function WorkspaceCard(): ReactElement {
  const workspace = useWorkspaceStore((state) => state.workspace)
  const busy = useWorkspaceStore((state) => state.busy)
  const error = useWorkspaceStore((state) => state.error)
  const selectDirectory = useWorkspaceStore((state) => state.selectDirectory)
  const closeWorkspace = useWorkspaceStore((state) => state.closeWorkspace)
  const load = useWorkspaceStore((state) => state.load)
  return (
    <Card
      title={
        <Space>
          <FolderOutlined />
          <span>当前工作空间</span>
        </Space>
      }
      loading={busy === 'load'}
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        {error && (
          <Alert
            type="error"
            showIcon
            message="工作空间操作失败"
            description={`${error.code}: ${error.message}`}
            action={
              <Button
                size="small"
                disabled={busy !== null}
                onClick={(): void => {
                  void load()
                }}
              >
                重新查询
              </Button>
            }
          />
        )}

        {!workspace && (
          <Empty description="尚未选择工作目录">
            <Button
              type="primary"
              icon={<FolderOpenOutlined />}
              loading={busy === 'select'}
              disabled={busy !== null && busy !== 'select'}
              onClick={(): void => {
                void selectDirectory()
              }}
            >
              选择工作目录
            </Button>
          </Empty>
        )}

        {workspace && (
          <>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="工作空间">
                <Typography.Text strong>{workspace.name}</Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label="根目录">
                <Typography.Text copyable style={{ overflowWrap: 'anywhere' }}>
                  {workspace.rootPath}
                </Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label="Workspace ID">
                <Typography.Text copyable style={{ overflowWrap: 'anywhere' }}>
                  {workspace.id}
                </Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label="创建时间">
                {new Date(workspace.createdAt).toLocaleString()}
              </Descriptions.Item>

              <Descriptions.Item label="授权记录">
                <Tag color="success">当前会话已授权</Tag>
              </Descriptions.Item>

              <Descriptions.Item label="存储模式">内存</Descriptions.Item>
            </Descriptions>

            <Space wrap>
              <Button
                type="primary"
                icon={<FolderOpenOutlined />}
                loading={busy === 'select'}
                disabled={busy !== null && busy !== 'select'}
                onClick={(): void => {
                  void selectDirectory()
                }}
              >
                切换工作目录
              </Button>

              <Popconfirm
                title="关闭当前工作空间？"
                description="这将撤销本次会话授权，不会删除任何文件。"
                okText="确认关闭"
                cancelText="取消"
                onConfirm={closeWorkspace}
              >
                <Button
                  danger
                  icon={<CloseCircleOutlined />}
                  loading={busy === 'close'}
                  disabled={busy !== null}
                >
                  关闭工作空间
                </Button>
              </Popconfirm>
            </Space>
          </>
        )}
      </Space>
    </Card>
  )
}
