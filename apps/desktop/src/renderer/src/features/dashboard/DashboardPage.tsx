import { Alert, Button, Card, Empty, Tag, Typography } from 'antd'
import type { ReactElement } from 'react'
import type { RegularFileCategory } from '@fileflow/protocol'
import {
  ArrowRightOutlined,
  FileOutlined,
  FolderOpenOutlined,
  FolderOutlined,
  HddOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'

import { useAppStore } from '../../app/store'
import { selectDashboardSummary } from '../../shared/design/dashboard_model'
import { RuntimeStatusCard } from './RuntimeStatusCard'
import { useWorkspaceStore } from '../workspace/store'
import { WorkspaceCard } from '../workspace/components/WorkspaceCard'
import { useScanPolling } from '../files/hooks/useScanPolling'
import { useDiscoveryStore } from '../files/store'
import { formatBytes } from '../files/format'
import { createCatalogIntent, type AnalysisTarget } from '../../shared/design/analysis_model'
import { CategoryCharts } from './components/CategoryCharts'
import { LargestFiles } from './components/LargestFiles'
import { ScanDetails } from './components/ScanDetails'

export function DashboardPage(): ReactElement {
  const navigate = useAppStore((s) => s.navigate)
  const selectDirectory = useWorkspaceStore((s) => s.selectDirectory)
  const workspaceBusy = useWorkspaceStore((s) => s.busy)
  const snapshot = useWorkspaceStore((s) => s.snapshot)
  const scope = useDiscoveryStore((s) => s.scope)
  const scan = useDiscoveryStore((s) => s.scan)
  const rawSummary = useDiscoveryStore((s) => s.summary)
  const discoveryBusy = useDiscoveryStore((s) => s.busy)
  const discoveryError = useDiscoveryStore((s) => s.error)
  const { t, i18n } = useTranslation(['dashboard', 'workspace', 'files', 'errors', 'navigation'])
  const locale = i18n.resolvedLanguage ?? 'en-US'
  useScanPolling()

  const switching = workspaceBusy === 'select' || workspaceBusy === 'close'
  const authorized = snapshot.status === 'authorized' && !switching
  const summary = selectDashboardSummary(
    snapshot.status,
    snapshot.workspace?.id ?? null,
    workspaceBusy,
    scope,
    scan,
    discoveryBusy === 'start' ? null : rawSummary
  )
  const stats = summary?.statistics
  const activeScan =
    authorized &&
    scope &&
    scan &&
    scope.workspaceId === snapshot.workspace?.id &&
    scan.workspaceId === scope.workspaceId
      ? scan
      : null
  // Capture immutable version identifiers, not the mutable summary object.
  const chartWorkspaceId = summary?.workspaceId
  const chartTaskId = summary?.taskId
  const chartGeneration = scope?.generation

  // Event handlers do not need manual memoization. ChartCanvas owns its lifecycle.
  function navigateAnalysis(target: AnalysisTarget): void {
    const workspace = useWorkspaceStore.getState()
    const discovery = useDiscoveryStore.getState()
    const current = selectDashboardSummary(
      workspace.snapshot.status,
      workspace.snapshot.workspace?.id ?? null,
      workspace.busy,
      discovery.scope,
      discovery.scan,
      discovery.busy === 'start' ? null : discovery.summary
    )

    if (
      current &&
      discovery.scope &&
      current.workspaceId === chartWorkspaceId &&
      current.taskId === chartTaskId &&
      discovery.scope.generation === chartGeneration
    ) {
      useAppStore
        .getState()
        .openCatalog(createCatalogIntent(current, discovery.scope.generation, target))
    }
  }

  function selectCategory(category: RegularFileCategory): void {
    navigateAnalysis({ mode: 'category', category })
  }
  const formatCount = (value: number | undefined): string =>
    value === undefined ? '—' : new Intl.NumberFormat(locale).format(value)
  const coverage = summary ? t(`files:coverage_${summary.coverage}`) : t('dashboard:indexPending')
  const metrics = [
    {
      label: t('dashboard:indexedFiles'),
      icon: <FileOutlined />,
      value: formatCount(stats?.totalFiles)
    },
    {
      label: t('dashboard:indexedDirectories'),
      icon: <FolderOutlined />,
      value: formatCount(stats?.totalDirectories)
    },
    {
      label: t('dashboard:scannedSize'),
      icon: <HddOutlined />,
      value: stats ? formatBytes(stats.totalBytes, locale) : '—'
    },
    { label: t('dashboard:indexCoverage'), icon: <SafetyCertificateOutlined />, value: coverage }
  ]

  async function openFiles(): Promise<void> {
    if (authorized || snapshot.workspace) {
      navigate('files')
      return
    }
    if (await selectDirectory()) {
      navigate('files')
    }
  }

  return (
    <div className="page ff-dashboard">
      <div className="ff-dashboard-heading">
        <div className="page-heading">
          <div className="ff-eyebrow">{t('dashboard:overview')}</div>
          <Typography.Title level={2}>{t('title')}</Typography.Title>
          <Typography.Text type="secondary">{t('description')}</Typography.Text>
        </div>
      </div>
      <section className="ff-workspace-hero" aria-label={t('workspace:title')}>
        <div className="ff-hero-copy">
          <Tag color={authorized ? 'success' : 'default'}>
            {switching
              ? t('workspace:workspaceSwitching')
              : authorized
                ? t('workspace:authorized')
                : snapshot.workspace
                  ? t('workspace:needsAuthorization')
                  : t('dashboard:notIndexed')}
          </Tag>
          <h2>
            {switching
              ? t('workspace:workspaceSwitching')
              : (snapshot.workspace?.name ?? t('workspace:openWorkspace'))}
          </h2>
          <p>
            {switching
              ? ''
              : authorized
                ? t('workspace:authorizedDescription')
                : snapshot.workspace
                  ? t('workspace:needsAuthorizationDescription')
                  : t('workspace:openWorkspaceDescription')}
          </p>
          {!switching && snapshot.workspace && (
            <div className="ff-hero-path" title={snapshot.workspace.rootPath}>
              {snapshot.workspace.rootPath}
            </div>
          )}
        </div>
        <Button
          type="primary"
          size="large"
          icon={<FolderOpenOutlined />}
          loading={workspaceBusy === 'select'}
          disabled={workspaceBusy !== null}
          onClick={() => {
            void openFiles()
          }}
        >
          {snapshot.workspace ? t('navigation:openFiles') : t('workspace:select')}{' '}
          <ArrowRightOutlined />
        </Button>
      </section>
      <div className="ff-metrics" aria-label={t('dashboard:overview')}>
        {metrics.map((metric) => (
          <Card key={metric.label} className="ff-metric-card">
            <span className="ff-metric-icon" aria-hidden="true">
              {metric.icon}
            </span>
            <div className="ff-metric-label">{metric.label}</div>
            <div className="ff-metric-value">{metric.value}</div>
          </Card>
        ))}
      </div>
      {summary?.coverage === 'partial' && (
        <Alert showIcon type="warning" message={t('files:partialWarning')} />
      )}
      {discoveryError && authorized && (
        <Alert showIcon type="error" message={t(`errors:${discoveryError.code}`)} />
      )}
      {summary && scope ? (
        <CategoryCharts
          key={`${scope.generation}:${summary.taskId}`}
          summary={summary}
          onCategory={selectCategory}
        />
      ) : (
        <Card title={t('files:categoryDistribution')}>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('dashboard:noIndex')} />
        </Card>
      )}
      <div className="ff-dashboard-grid ff-analysis-grid">
        {summary && scope ? (
          <LargestFiles
            key={`${scope.generation}:${summary.taskId}`}
            summary={summary}
            onViewAll={() => navigateAnalysis({ mode: 'largest' })}
          />
        ) : (
          <Card title={t('dashboard:largest')}>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('dashboard:noIndex')} />
          </Card>
        )}
        {authorized && scope && scope.workspaceId === snapshot.workspace?.id ? (
          <ScanDetails
            key={scope.generation}
            scan={activeScan}
            onOpenFiles={() => navigate('files')}
          />
        ) : (
          <Card title={t('dashboard:scanDetails')}>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('dashboard:notIndexed')} />
          </Card>
        )}
      </div>
      <div className="ff-dashboard-grid ff-dashboard-lower">
        <WorkspaceCard />
        <div className="ff-dashboard-stack">
          <RuntimeStatusCard />
          <Card title={t('dashboard:upcoming')}>
            <div className="ff-detail-row">
              <Button type="link" onClick={() => navigate('duplicates')}>
                {t('navigation:duplicates')}
              </Button>
              <Tag>{t('dashboard:planned')}</Tag>
            </div>
            <div className="ff-detail-row">
              <Button type="link" onClick={() => navigate('automation')}>
                {t('navigation:automation')}
              </Button>
              <Tag>{t('dashboard:planned')}</Tag>
            </div>
            <div className="ff-detail-row">
              <Button type="link" onClick={() => navigate('history')}>
                {t('navigation:history')}
              </Button>
              <Tag>{t('dashboard:planned')}</Tag>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
