import { useState, type ReactElement } from 'react'
import { Alert, Button, Card, Checkbox, Empty, Space, Spin, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import type { ScanSnapshot } from '@fileflow/protocol'
import { scanEntriesPerSecond } from '../../files/catalog_view_model'
import { getElapsedParts } from '../../../shared/design/analysis_model'
import { useDiscoveryStore } from '../../files/store'
import { useWorkspaceStore } from '../../workspace/store'
import { formatFileDate } from '../../files/format'

export function ScanDetails({
  scan,
  onOpenFiles,
  showRequestError = false
}: {
  scan: ScanSnapshot | null
  onOpenFiles?: () => void
  showRequestError?: boolean
}): ReactElement {
  const { t, i18n } = useTranslation(['files', 'errors', 'dashboard', 'common'])
  const locale = i18n.resolvedLanguage ?? 'en-US'
  const [hidden, setHidden] = useState(scan?.includeHidden ?? false)
  const scope = useDiscoveryStore((s) => s.scope)
  const busy = useDiscoveryStore((s) => s.busy)
  const startScan = useDiscoveryStore((s) => s.startScan)
  const cancelScan = useDiscoveryStore((s) => s.cancelScan)
  const refreshScan = useDiscoveryStore((s) => s.refreshScan)
  const requestError = useDiscoveryStore((s) => s.error)
  const running = scan?.status === 'running' || scan?.status === 'cancelling'
  const count = new Intl.NumberFormat(locale)
  const progress = scan?.progress
  const elapsed = progress ? getElapsedParts(progress.elapsedMs) : null
  const rate = progress ? scanEntriesPerSecond(progress.examinedEntries, progress.elapsedMs) : null
  function isCurrentScope(): boolean {
    const workspace = useWorkspaceStore.getState()
    return (
      scope !== null &&
      useDiscoveryStore.getState().scope === scope &&
      workspace.snapshot.status === 'authorized' &&
      workspace.snapshot.workspace?.id === scope.workspaceId &&
      workspace.busy !== 'select' &&
      workspace.busy !== 'close'
    )
  }
  return (
    <Card
      title={t('files:scanControls')}
      className="ff-analysis-card"
      extra={
        onOpenFiles && (
          <Button type="link" onClick={onOpenFiles}>
            {t('catalog')}
          </Button>
        )
      }
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        {showRequestError && requestError && (
          <Alert type="error" showIcon message={t(`errors:${requestError.code}`)} />
        )}
        {scan?.coverage === 'partial' && showRequestError && (
          <Alert type="warning" showIcon message={t('partialWarning')} />
        )}
        <Space wrap>
          <Checkbox
            checked={running ? (scan?.includeHidden ?? hidden) : hidden}
            disabled={running || busy !== null}
            onChange={(event) => setHidden(event.target.checked)}
          >
            {t('files:scanIncludeHidden')}
          </Checkbox>
          <Button
            type="primary"
            disabled={running || busy !== null}
            loading={busy === 'start'}
            onClick={() => {
              if (isCurrentScope()) void startScan(hidden)
            }}
          >
            {scan ? t('files:rescan') : t('files:startScan')}
          </Button>
          {running && (
            <Button
              danger
              loading={busy === 'cancel'}
              disabled={scan?.status === 'cancelling' || busy !== null}
              onClick={() => {
                if (isCurrentScope() && useDiscoveryStore.getState().scan?.taskId === scan?.taskId)
                  void cancelScan()
              }}
            >
              {t('files:cancelScan')}
            </Button>
          )}
          <Button
            disabled={busy !== null}
            onClick={() => {
              if (isCurrentScope()) void refreshScan()
            }}
          >
            {t('common:refresh')}
          </Button>
        </Space>
        {scan && progress ? (
          <>
            <Space role="status">
              {running && <Spin size="small" />}
              <Tag
                color={
                  scan.status === 'completed'
                    ? 'success'
                    : scan.status === 'failed'
                      ? 'error'
                      : running
                        ? 'processing'
                        : 'default'
                }
              >
                {t(`status_${scan.status}`)}
              </Tag>
            </Space>
            {running && (
              <Typography.Text type="secondary">{t('scanProgressNotice')}</Typography.Text>
            )}
            {scan.error && <Alert type="error" showIcon message={t(`errors:${scan.error.code}`)} />}
            <div className="ff-detail-row">
              <span>{t('examinedEntries')}</span>
              <strong>{count.format(progress.examinedEntries)}</strong>
            </div>
            <div className="ff-detail-row">
              <span>{t('totalFiles')}</span>
              <strong>{count.format(progress.files)}</strong>
            </div>
            <div className="ff-detail-row">
              <span>{t('scannedDirectories')}</span>
              <strong>{count.format(progress.scannedDirectories)}</strong>
            </div>
            <div className="ff-detail-row">
              <span>{t('elapsed')}</span>
              <strong>
                {elapsed?.kind === 'minutes'
                  ? t('durationMinutesSeconds', {
                      minutes: count.format(elapsed.minutes),
                      seconds: count.format(elapsed.seconds)
                    })
                  : elapsed
                    ? t('durationSeconds', {
                        seconds: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
                          elapsed.seconds
                        )
                      })
                    : '—'}
              </strong>
            </div>
            {rate !== null && (
              <div className="ff-detail-row">
                <span>{t('averageRate')}</span>
                <strong>
                  {t('entriesPerSecond', {
                    rate: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(rate)
                  })}
                </strong>
              </div>
            )}
            <div className="ff-detail-row">
              <span>{t('hiddenSkipped')}</span>
              <strong>{count.format(progress.hiddenSkipped)}</strong>
            </div>
            {running && progress.currentDirectory !== null && (
              <Typography.Text type="secondary" style={{ overflowWrap: 'anywhere' }}>
                {t('currentDirectory')}:{' '}
                {progress.currentDirectory === '.' ? t('root') : progress.currentDirectory}
              </Typography.Text>
            )}
            {scan.finishedAt && (
              <div className="ff-detail-row">
                <span>{t('finishedAt')}</span>
                <strong>{formatFileDate(scan.finishedAt, locale)}</strong>
              </div>
            )}
            <div className="ff-issue-list">
              <Typography.Text strong>
                {t('files:issuesByType')} ·{' '}
                {count.format(progress.issues.reduce((sum, issue) => sum + issue.count, 0))}
              </Typography.Text>
              {progress.issues.length ? (
                progress.issues.map((issue) => (
                  <div key={issue.code} className="ff-detail-row">
                    <span>
                      {t(`errors:${issue.code}`)} <small>({issue.code})</small>
                    </span>
                    <strong>{count.format(issue.count)}</strong>
                  </div>
                ))
              ) : (
                <Typography.Text type="secondary">{t('files:noIssues')}</Typography.Text>
              )}
              {progress.entryLimitReached && (
                <Alert type="warning" showIcon message={t('files:entryLimit')} />
              )}
              {progress.depthLimitedDirectories > 0 && (
                <div className="ff-detail-row">
                  <span>{t('files:depthLimit')}</span>
                  <strong>{count.format(progress.depthLimitedDirectories)}</strong>
                </div>
              )}
              {scan.coverage === 'partial' && (
                <Typography.Text type="secondary">{t('files:unknownPartial')}</Typography.Text>
              )}
            </div>
          </>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('dashboard:noIndex')} />
        )}
      </Space>
    </Card>
  )
}
