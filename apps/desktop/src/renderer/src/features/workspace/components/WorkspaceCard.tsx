import type { ReactElement } from 'react'
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Divider,
  Empty,
  List,
  Popconfirm,
  Space,
  Tag,
  Typography
} from 'antd'
import {
  FolderOpenOutlined,
  FolderOutlined,
  CloseCircleOutlined,
  ReloadOutlined
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import type { Workspace } from '@fileflow/protocol'
import { useWorkspaceStore } from '../store'

export function WorkspaceCard(): ReactElement {
  const { t, i18n } = useTranslation(['workspace', 'common', 'errors'])
  const snapshot = useWorkspaceStore((state) => state.snapshot)
  const busy = useWorkspaceStore((state) => state.busy)
  const error = useWorkspaceStore((state) => state.error)
  const load = useWorkspaceStore((state) => state.load)
  const selectDirectory = useWorkspaceStore((state) => state.selectDirectory)
  const openRecent = useWorkspaceStore((state) => state.openRecent)
  const closeWorkspace = useWorkspaceStore((state) => state.closeWorkspace)
  const workspace = snapshot.workspace
  const authorized = snapshot.status === 'authorized'
  const pending = snapshot.status === 'pending'
  const unavailable = snapshot.status === 'unavailable'

  function handleOpen(): void {
    void selectDirectory()
  }

  function handleAuthorize(): void {
    if (workspace) {
      void openRecent(workspace.id)
    }
  }

  return (
    <Card
      title={
        <Space>
          <FolderOutlined />
          {t('title')}
        </Space>
      }
      extra={
        <Button
          type="text"
          icon={<ReloadOutlined />}
          loading={busy === 'load'}
          disabled={busy !== null}
          onClick={(): void => {
            void load()
          }}
        >
          {t('common:refresh')}
        </Button>
      }
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        {error && (
          <Alert
            type="error"
            showIcon
            message={t('error')}
            description={t(`errors:${error.code}`)}
          />
        )}

        {pending && (
          <Alert
            type="warning"
            showIcon
            message={t('pending')}
            description={t('pendingDescription')}
          />
        )}

        {unavailable && (
          <Alert
            type="error"
            showIcon
            message={t('unavailable')}
            description={t('unavailableDescription')}
          />
        )}

        {!workspace && (
          <Empty description={t('empty')}>
            <Button
              type="primary"
              icon={<FolderOpenOutlined />}
              loading={busy === 'select'}
              disabled={busy !== null}
              onClick={handleOpen}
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
                <Typography.Text
                  copyable
                  style={{
                    overflowWrap: 'anywhere'
                  }}
                >
                  {workspace.rootPath}
                </Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label={t('id')}>
                <Typography.Text
                  copyable
                  style={{
                    overflowWrap: 'anywhere'
                  }}
                >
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
                {authorized && <Tag color="success">{t('authorized')}</Tag>}

                {pending && <Tag color="warning">{t('pending')}</Tag>}

                {unavailable && <Tag color="error">{t('unavailable')}</Tag>}
              </Descriptions.Item>

              <Descriptions.Item label={t('storageMode')}>
                <Space wrap>
                  {t('sqlite')}

                  <Tag color="success">{t('persisted')}</Tag>
                </Space>
              </Descriptions.Item>
            </Descriptions>

            <Space wrap>
              {!authorized && (
                <Button
                  type="primary"
                  icon={<FolderOpenOutlined />}
                  loading={busy === 'select'}
                  disabled={busy !== null}
                  onClick={handleAuthorize}
                >
                  {unavailable ? t('relocate') : t('reauthorize')}
                </Button>
              )}

              <Button
                type={authorized ? 'primary' : 'default'}
                icon={<FolderOpenOutlined />}
                disabled={busy !== null}
                onClick={handleOpen}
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

        <Divider />

        <Typography.Title level={5} style={{ margin: 0 }}>
          {t('recent')}
        </Typography.Title>

        <List<Workspace>
          dataSource={snapshot.recent}
          locale={{
            emptyText: t('noRecent')
          }}
          rowKey="id"
          renderItem={(item): ReactElement => (
            <List.Item
              actions={[
                <Button
                  key="open"
                  type="link"
                  disabled={busy !== null || (authorized && workspace?.id === item.id)}
                  onClick={(): void => {
                    void openRecent(item.id)
                  }}
                >
                  {t('openRecent')}
                </Button>
              ]}
            >
              <List.Item.Meta
                avatar={<FolderOutlined />}
                title={item.name}
                description={
                  <Typography.Text
                    type="secondary"
                    style={{
                      overflowWrap: 'anywhere'
                    }}
                  >
                    {item.rootPath}
                  </Typography.Text>
                }
              />
            </List.Item>
          )}
        />
      </Space>
    </Card>
  )
}
