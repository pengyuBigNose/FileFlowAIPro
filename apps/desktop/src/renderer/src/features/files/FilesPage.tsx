import { type ReactElement } from 'react'
import { Card, Empty, Typography } from 'antd'
import { useTranslation } from 'react-i18next'

import { useWorkspaceStore } from '../workspace/store'
import { WorkspaceCard } from '../workspace/components/WorkspaceCard'
import { useDiscoveryStore } from './store'
import { ScanPanel } from './components/ScanPanel'
import { FileExplorer } from './components/FileExplorer'

export function FilesPage(): ReactElement {
  const { t } = useTranslation('files')
  const snapshot = useWorkspaceStore((state) => state.snapshot)
  const scope = useDiscoveryStore((state) => state.scope)
  const workspace = snapshot.workspace

  // return <PlaceholderPage title="我的文件" description="尚未选择工作目录" />
  return (
    <div className="page">
      <div className="page-heading">
        <Typography.Title level={2}>{t('title')}</Typography.Title>

        <Typography.Text type="secondary">{t('description')}</Typography.Text>
      </div>

      <WorkspaceCard />

      {scope && workspace && scope.workspaceId === workspace.id ? (
        <div key={scope.generation} className="ff-explorer-stack">
          <ScanPanel />

          <FileExplorer workspaceId={workspace.id} workspaceName={workspace.name} />
        </div>
      ) : (
        <Card title={t('list')}>
          <Empty description={snapshot.status === 'empty' ? t('empty') : t('awaitAuthorization')} />
        </Card>
      )}
    </div>
  )
}
