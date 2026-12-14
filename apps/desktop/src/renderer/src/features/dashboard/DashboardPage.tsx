import { Alert, Button, Card, Empty, Progress, Space, Tag, Typography } from 'antd'
import type { ReactElement } from 'react'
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
import { getShellCopy } from '../../shared/design/shell_copy'
import { selectDashboardSummary } from '../../shared/design/dashboard_model'
import { RuntimeStatusCard } from './RuntimeStatusCard'
import { useWorkspaceStore } from '../workspace/store'
import { WorkspaceCard } from '../workspace/components/WorkspaceCard'
import { useScanPolling } from '../files/hooks/useScanPolling'
import { useDiscoveryStore } from '../files/store'
import { formatBytes, formatFileDate } from '../files/format'

export function DashboardPage(): ReactElement {
  const navigate = useAppStore((s) => s.navigate)
  const selectDirectory = useWorkspaceStore((s) => s.selectDirectory)
  const workspaceBusy = useWorkspaceStore((s) => s.busy)
  const snapshot = useWorkspaceStore((s) => s.snapshot)
  const scope = useDiscoveryStore((s) => s.scope)
  const scan = useDiscoveryStore((s) => s.scan)
  const rawSummary = useDiscoveryStore((s) => s.summary)
  const discoveryError = useDiscoveryStore((s) => s.error)
  const { t, i18n } = useTranslation(['dashboard', 'workspace', 'files', 'errors', 'navigation'])
  const copy = getShellCopy(i18n.resolvedLanguage)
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
    rawSummary
  )
  const stats = summary?.statistics
  const categories = stats?.categories.filter((c) => c.count > 0) ?? []
  const formatCount = (value: number | undefined): string =>
    value === undefined ? '—' : new Intl.NumberFormat(locale).format(value)
  const coverage = summary ? t(`files:coverage_${summary.coverage}`) : copy.indexPending
  const metrics = [
    { label: copy.indexedFiles, icon: <FileOutlined />, value: formatCount(stats?.totalFiles) },
    {
      label: copy.indexedDirectories,
      icon: <FolderOutlined />,
      value: formatCount(stats?.totalDirectories)
    },
    {
      label: copy.scannedSize,
      icon: <HddOutlined />,
      value: stats ? formatBytes(stats.totalBytes, locale) : '—'
    },
    { label: copy.indexCoverage, icon: <SafetyCertificateOutlined />, value: coverage }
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
          <div className="ff-eyebrow">{copy.overview}</div>
          <Typography.Title level={2}>{t('title')}</Typography.Title>
          <Typography.Text type="secondary">{t('description')}</Typography.Text>
        </div>
      </div>
      <section className="ff-workspace-hero" aria-label={t('workspace:title')}>
        <div className="ff-hero-copy">
          <Tag color={authorized ? 'success' : 'default'}>
            {switching
              ? copy.workspaceSwitching
              : authorized
                ? t('workspace:authorized')
                : snapshot.workspace
                  ? copy.needsAuthorization
                  : copy.notIndexed}
          </Tag>
          <h2>
            {switching ? copy.workspaceSwitching : (snapshot.workspace?.name ?? copy.openWorkspace)}
          </h2>
          <p>
            {switching
              ? ''
              : authorized
                ? copy.authorizedDescription
                : snapshot.workspace
                  ? copy.needsAuthorizationDescription
                  : copy.openWorkspaceDescription}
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
          {snapshot.workspace ? copy.openFiles : t('workspace:select')} <ArrowRightOutlined />
        </Button>
      </section>
      <div className="ff-metrics" aria-label={copy.overview}>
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
      <div className="ff-dashboard-grid">
        <Card title={copy.distribution} className="ff-dashboard-card">
          {categories.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={summary ? copy.noCategories : t('files:noStatistics')}
            />
          ) : (
            <div className="ff-category-list">
              {categories.map((category) => (
                <div className="ff-category-stat" key={category.category}>
                  <Typography.Text>{t(`files:category_${category.category}`)}</Typography.Text>
                  <Progress
                    percent={
                      stats && stats.totalFiles > 0
                        ? Math.round((category.count / stats.totalFiles) * 100)
                        : 0
                    }
                    showInfo={false}
                    size="small"
                  />
                  <Typography.Text type="secondary">{formatCount(category.count)}</Typography.Text>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card
          title={copy.scanDetails}
          className="ff-dashboard-card"
          extra={
            <Button type="link" onClick={() => navigate('files')}>
              {copy.openFiles}
            </Button>
          }
        >
          {authorized &&
          scope &&
          scan &&
          scope.workspaceId === snapshot.workspace?.id &&
          scan.workspaceId === scope.workspaceId ? (
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Tag
                color={
                  scan.status === 'failed'
                    ? 'error'
                    : scan.status === 'completed'
                      ? 'success'
                      : 'default'
                }
              >
                {t(`files:status_${scan.status}`)}
              </Tag>
              <div className="ff-detail-row">
                <span>{t('files:examinedEntries')}</span>
                <strong>{formatCount(scan.progress.examinedEntries)}</strong>
              </div>
              <div className="ff-detail-row">
                <span>{t('files:scanIssues')}</span>
                <strong>
                  {formatCount(scan.progress.issues.reduce((sum, issue) => sum + issue.count, 0))}
                </strong>
              </div>
              <div className="ff-detail-row">
                <span>{t('files:elapsed')}</span>
                <strong>
                  {new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
                    scan.progress.elapsedMs / 1000
                  )}{' '}
                  s
                </strong>
              </div>
              {summary && (
                <div className="ff-detail-row">
                  <span>{copy.scanTime}</span>
                  <strong>{formatFileDate(summary.scannedAt, locale)}</strong>
                </div>
              )}
            </Space>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={copy.notIndexed} />
          )}
        </Card>
      </div>
      <div className="ff-dashboard-grid ff-dashboard-lower">
        <WorkspaceCard />
        <div className="ff-dashboard-stack">
          <RuntimeStatusCard />
          <Card title={copy.upcoming}>
            <div className="ff-detail-row">
              <Button type="link" onClick={() => navigate('duplicates')}>
                {t('navigation:duplicates')}
              </Button>
              <Tag>{copy.planned}</Tag>
            </div>
            <div className="ff-detail-row">
              <Button type="link" onClick={() => navigate('automation')}>
                {t('navigation:automation')}
              </Button>
              <Tag>{copy.planned}</Tag>
            </div>
            <div className="ff-detail-row">
              <Button type="link" onClick={() => navigate('history')}>
                {t('navigation:history')}
              </Button>
              <Tag>{copy.planned}</Tag>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
