'ScanPanel 扫描控制与真实统计'

import { useState, type ReactElement } from 'react'

import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Empty,
  Progress,
  Row,
  Space,
  Spin,
  Statistic,
  Tag,
  Typography
} from 'antd'

import { SearchOutlined, StopOutlined, ReloadOutlined } from '@ant-design/icons'

import { useTranslation } from 'react-i18next'

import type { CatalogSummary } from '@fileflow/protocol'

import { useDiscoveryStore } from '../store'

import { useScanPolling } from '../hooks/useScanPolling'

import { formatBytes } from '../format'

/**
 * 可供 FilesPage 与 Dashboard 共用的统计组件。
 */
export function WorkspaceStatistics({ summary }: { summary: CatalogSummary | null }): ReactElement {
  const { t, i18n } = useTranslation('files')

  const locale = i18n.resolvedLanguage ?? 'en-US'

  if (!summary) {
    return (
      <Card title={t('statistics')}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('noStatistics')} />
      </Card>
    )
  }

  const statistics = summary.statistics

  const categories = statistics.categories.filter((category) => category.count > 0)

  return (
    <Card
      title={t('statistics')}
      extra={
        <Tag color={summary.coverage === 'complete' ? 'success' : 'warning'}>
          {t(`coverage_${summary.coverage}`)}
        </Tag>
      }
    >
      <div className="ff-explorer-stack">
        {summary.coverage === 'partial' && (
          <Alert type="warning" showIcon message={t('partialWarning')} />
        )}

        <Row gutter={[16, 16]}>
          <Col xs={12} lg={6}>
            <Statistic
              title={t('totalFiles')}
              value={statistics.totalFiles.toLocaleString(locale)}
            />
          </Col>

          <Col xs={12} lg={6}>
            <Statistic
              title={t('totalDirectories')}
              value={statistics.totalDirectories.toLocaleString(locale)}
            />
          </Col>

          <Col xs={12} lg={6}>
            <Statistic title={t('totalBytes')} value={formatBytes(statistics.totalBytes, locale)} />
          </Col>

          <Col xs={12} lg={6}>
            <Statistic
              title={t('hiddenEntries')}
              value={statistics.hiddenEntries.toLocaleString(locale)}
            />
          </Col>
        </Row>

        {categories.length > 0 && (
          <>
            <Typography.Text strong>{t('categoryDistribution')}</Typography.Text>

            {categories.map((category) => {
              const percent = Math.round((category.count / statistics.totalFiles) * 100)

              return (
                <div key={category.category} className="ff-category-stat">
                  <Typography.Text>{t(`category_${category.category}`)}</Typography.Text>

                  <Progress percent={percent} showInfo={false} size="small" />

                  <Typography.Text type="secondary">
                    {category.count.toLocaleString(locale)}
                  </Typography.Text>
                </div>
              )
            })}
          </>
        )}
      </div>
    </Card>
  )
}

export function ScanPanel(): ReactElement {
  const { t, i18n } = useTranslation(['files', 'common', 'errors'])

  const locale = i18n.resolvedLanguage ?? 'en-US'

  const scan = useDiscoveryStore((state) => state.scan)

  const summary = useDiscoveryStore((state) => state.summary)

  const busy = useDiscoveryStore((state) => state.busy)

  const error = useDiscoveryStore((state) => state.error)

  const startScan = useDiscoveryStore((state) => state.startScan)

  const cancelScan = useDiscoveryStore((state) => state.cancelScan)

  const refreshScan = useDiscoveryStore((state) => state.refreshScan)

  const [includeHidden, setIncludeHidden] = useState(false)

  useScanPolling()

  const running = scan?.status === 'running' || scan?.status === 'cancelling'

  const issueCount = scan?.progress.issues.reduce((total, issue) => total + issue.count, 0) ?? 0

  const statusColor =
    scan?.status === 'running'
      ? 'processing'
      : scan?.status === 'completed'
        ? 'success'
        : scan?.status === 'failed'
          ? 'error'
          : scan?.status === 'cancelling'
            ? 'warning'
            : 'default'

  return (
    <div className="ff-explorer-stack">
      <Card
        title={t('scan')}
        extra={<Tag color={statusColor}>{t(`status_${scan?.status ?? 'idle'}`)}</Tag>}
      >
        <div className="ff-explorer-stack">
          {error && <Alert type="error" showIcon message={t(`errors:${error.code}`)} />}

          {scan?.error && <Alert type="error" showIcon message={t(`errors:${scan.error.code}`)} />}

          {running && (
            <Space>
              <Spin size="small" />

              <Typography.Text>{t(`status_${scan.status}`)}</Typography.Text>
            </Space>
          )}

          {scan && (
            <>
              <Row gutter={[16, 16]}>
                <Col xs={12} lg={6}>
                  <Statistic title={t('examinedEntries')} value={scan.progress.examinedEntries} />
                </Col>

                <Col xs={12} lg={6}>
                  <Statistic title={t('totalFiles')} value={scan.progress.files} />
                </Col>

                <Col xs={12} lg={6}>
                  <Statistic
                    title={t('scannedDirectories')}
                    value={scan.progress.scannedDirectories}
                  />
                </Col>

                <Col xs={12} lg={6}>
                  <Statistic
                    title={t('elapsed')}
                    value={new Intl.NumberFormat(locale, {
                      maximumFractionDigits: 1
                    }).format(scan.progress.elapsedMs / 1000)}
                    suffix="s"
                  />
                </Col>
              </Row>

              {scan.progress.currentDirectory !== null && (
                <Typography.Text type="secondary">
                  {t('currentDirectory')}:{' '}
                  {scan.progress.currentDirectory === '.'
                    ? t('root')
                    : scan.progress.currentDirectory}
                </Typography.Text>
              )}

              <Space wrap>
                <Typography.Text type="secondary">
                  {t('hiddenSkipped')}: {scan.progress.hiddenSkipped}
                </Typography.Text>

                <Typography.Text type="secondary">
                  {t('scanIssues')}: {issueCount}
                </Typography.Text>
              </Space>
            </>
          )}

          {scan?.coverage === 'partial' && (
            <Alert type="warning" showIcon message={t('partialWarning')} />
          )}

          <Space wrap>
            <Checkbox
              checked={includeHidden}
              disabled={running || busy === 'start'}
              onChange={(event): void => {
                setIncludeHidden(event.target.checked)
              }}
            >
              {t('scanIncludeHidden')}
            </Checkbox>

            <Button
              type="primary"
              icon={<SearchOutlined />}
              loading={busy === 'start'}
              disabled={running || busy !== null}
              onClick={(): void => {
                void startScan(includeHidden)
              }}
            >
              {t(scan ? 'rescan' : 'startScan')}
            </Button>

            {running && (
              <Button
                danger
                icon={<StopOutlined />}
                disabled={scan.status === 'cancelling' || busy !== null}
                onClick={(): void => {
                  void cancelScan()
                }}
              >
                {t('cancelScan')}
              </Button>
            )}

            <Button
              icon={<ReloadOutlined />}
              disabled={busy !== null}
              onClick={(): void => {
                void refreshScan()
              }}
            >
              {t('common:refresh')}
            </Button>
          </Space>
        </div>
      </Card>

      <WorkspaceStatistics summary={summary} />
    </div>
  )
}

/**
 * Dashboard 中使用的轻量统计入口。
 */
export function DashboardFileStatistics(): ReactElement {
  const summary = useDiscoveryStore((state) => state.summary)

  useScanPolling()

  return <WorkspaceStatistics summary={summary} />
}
