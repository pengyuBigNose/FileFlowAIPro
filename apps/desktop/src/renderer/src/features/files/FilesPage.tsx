import { useEffect, type ReactElement } from 'react'
import { Card, Empty, Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'

import { useWorkspaceStore } from '../workspace/store'
import { WorkspaceCard } from '../workspace/components/WorkspaceCard'

export function FilesPage(): ReactElement {
  const { t } = useTranslation('files')
  const snapshot = useWorkspaceStore((state) => state.snapshot)
  const load = useWorkspaceStore((state) => state.load)

  useEffect(() => {
    void load()
  }, [load])
  // return <PlaceholderPage title="我的文件" description="尚未选择工作目录" />
  return (
    <div className="page">
      <div className="page-heading">
        <Typography.Title level={2}>{t('title')}</Typography.Title>
        <Typography.Text type="secondary">{t('description')}</Typography.Text>
      </div>

      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <WorkspaceCard />
        <Card title={t('list')}>
          <Empty
            description={
              snapshot.status === 'authorized'
                ? t('notScanned')
                : snapshot.status === 'empty'
                  ? t('empty')
                  : t('awaitAuthorization')
            }
          />
        </Card>
      </Space>
    </div>
  )
}
