import type { ReactElement } from 'react'
import { Alert, Button, Card, Descriptions, Empty, Popconfirm, Space, Tag, Typography } from 'antd'
import { FolderOpenOutlined, FolderOutlined, CloseCircleOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useWorkspaceStore } from '../store'

export function WorkspaceCard(): ReactElement {
  const workspace = useWorkspaceStore((state) => state.workspace)
  const busy = useWorkspaceStore((state) => state.busy)
  const error = useWorkspaceStore((state) => state.error)
  const selectDirectory = useWorkspaceStore((state) => state.selectDirectory)
  const closeWorkspace = useWorkspaceStore((state) => state.closeWorkspace)
  const load = useWorkspaceStore((state) => state.load)

  const { t, i18n } = useTranslation(['workspace', 'common', 'errors'])

  return (
    <Card
      title={
        <Space>
          <FolderOutlined />
          <span>{t('title')}</span>
        </Space>
      }
      loading={busy === 'load'}
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        {error && (
          <Alert
            type="error"
            showIcon
            message={t('error')}
            description={t(`errors:${error.code}`)}
            action={
              <Button
                size="small"
                disabled={busy !== null}
                onClick={(): void => {
                  void load()
                }}
              >
                {t('reload')}
              </Button>
            }
          />
        )}

        {!workspace && (
          <Empty description={t('empty')}>
            <Button
              type="primary"
              icon={<FolderOpenOutlined />}
              loading={busy === 'select'}
              disabled={busy !== null && busy !== 'select'}
              onClick={(): void => {
                void selectDirectory()
              }}
            >
              {t('select')}
            </Button>
          </Empty>
        )}

        {workspace && (
          <>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label={t('name')}>
                <Typography.Text strong>{workspace.name}</Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label={t('rootPath')}>
                <Typography.Text copyable style={{ overflowWrap: 'anywhere' }}>
                  {workspace.rootPath}
                </Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label={t('id')}>
                <Typography.Text copyable style={{ overflowWrap: 'anywhere' }}>
                  {workspace.id}
                </Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label={t('createdAt')}>
                {new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                  dateStyle: 'medium',
                  timeStyle: 'short'
                }).format(new Date(workspace.createdAt))}
              </Descriptions.Item>

              <Descriptions.Item label={t('authorization')}>
                <Tag color="success">当前会话已授权</Tag>
              </Descriptions.Item>

              <Descriptions.Item label={t('storageMode')}>{t('memory')}</Descriptions.Item>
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
                {t('switch')}
              </Button>

              <Popconfirm
                title={t('closeConfirm')}
                description={t('closeDescription')}
                okText={t('common:confirm')}
                cancelText={t('common:cancel')}
                onConfirm={closeWorkspace}
              >
                <Button
                  danger
                  icon={<CloseCircleOutlined />}
                  loading={busy === 'close'}
                  disabled={busy !== null}
                >
                  {t('close')}
                </Button>
              </Popconfirm>
            </Space>
          </>
        )}
      </Space>
    </Card>
  )
}
