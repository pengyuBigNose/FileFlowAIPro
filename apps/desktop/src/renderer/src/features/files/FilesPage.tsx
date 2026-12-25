import { type ReactElement } from 'react'
import { Card, Empty, Typography } from 'antd'
import { useTranslation } from 'react-i18next'

import { useAppStore } from '../../app/store'
import { resolveCatalogIntent } from '../../shared/design/analysis_model'
import { selectDashboardSummary } from '../../shared/design/dashboard_model'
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
  const busy = useWorkspaceStore((state) => state.busy)
  const scan = useDiscoveryStore((state) => state.scan)
  const discoveryBusy = useDiscoveryStore((state) => state.busy)
  const rawSummary = useDiscoveryStore((state) => state.summary)
  const pendingIntent = useAppStore((state) => state.catalogIntent)
  const summary = selectDashboardSummary(
    snapshot.status,
    workspace?.id ?? null,
    busy,
    scope,
    scan,
    discoveryBusy === 'start' ? null : rawSummary
  )
  const intent = scope ? resolveCatalogIntent(pendingIntent, scope.generation, summary) : null
  const canBrowse =
    snapshot.status === 'authorized' &&
    busy !== 'select' &&
    busy !== 'close' &&
    scope &&
    workspace &&
    scope.workspaceId === workspace.id

  return (
    <div className="page">
      <div className="page-heading">
        <Typography.Title level={2}>{t('title')}</Typography.Title>

        <Typography.Text type="secondary">{t('description')}</Typography.Text>
      </div>

      <WorkspaceCard />

      {canBrowse && scope && workspace ? (
        <div key={scope.generation} className="ff-explorer-stack">
          <ScanPanel
            scan={scan?.workspaceId === scope.workspaceId ? scan : null}
            summary={summary}
          />

          <FileExplorer
            workspaceId={workspace.id}
            workspaceName={workspace.name}
            summary={summary}
            initialIntent={intent}
          />
        </div>
      ) : (
        <Card title={t('list')}>
          <Empty description={snapshot.status === 'empty' ? t('empty') : t('awaitAuthorization')} />
        </Card>
      )}
    </div>
  )
}
