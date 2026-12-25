import type { ReactElement } from 'react'
import { Card, Col, Row, Statistic, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import type { CatalogSummary, ScanSnapshot } from '@fileflow/protocol'
import { ScanDetails } from '../../dashboard/components/ScanDetails'
import { useScanPolling } from '../hooks/useScanPolling'
import { formatBytes } from '../format'

/** Summary is already authorization- and task-checked by FilesPage. */
export function ScanPanel({
  scan,
  summary
}: {
  scan: ScanSnapshot | null
  summary: CatalogSummary | null
}): ReactElement {
  const { t, i18n } = useTranslation('files')
  const locale = i18n.resolvedLanguage ?? 'en-US'
  useScanPolling()
  return (
    <div className="ff-explorer-stack">
      <ScanDetails scan={scan} showRequestError />
      {summary && (
        <Card
          size="small"
          title={t('statistics')}
          extra={
            <Tag color={summary.coverage === 'complete' ? 'success' : 'warning'}>
              {t(`coverage_${summary.coverage}`)}
            </Tag>
          }
        >
          <Row gutter={[16, 16]}>
            <Col xs={12} lg={6}>
              <Statistic
                title={t('totalFiles')}
                value={summary.statistics.totalFiles.toLocaleString(locale)}
              />
            </Col>
            <Col xs={12} lg={6}>
              <Statistic
                title={t('totalDirectories')}
                value={summary.statistics.totalDirectories.toLocaleString(locale)}
              />
            </Col>
            <Col xs={12} lg={6}>
              <Statistic
                title={t('totalBytes')}
                value={formatBytes(summary.statistics.totalBytes, locale)}
              />
            </Col>
            <Col xs={12} lg={6}>
              <Statistic
                title={t('hiddenEntries')}
                value={summary.statistics.hiddenEntries.toLocaleString(locale)}
              />
            </Col>
          </Row>
        </Card>
      )}
    </div>
  )
}
