import { useCallback, useState, type ReactElement } from 'react'
import { Alert, Button, Card, Empty, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'
import type { CatalogSummary, CatalogPage, Result } from '@fileflow/protocol'
import { queryCatalog } from '../../../shared/api/discovery'
import { largestFilesQuery, matchesAnalysisPage } from '../../../shared/design/analysis_model'
import { useDiscoveryRequest } from '../../files/hooks/useDiscoveryRequest'
import { formatBytes } from '../../files/format'
import { FileIcon } from '../../files/components/FileTable'

export function LargestFiles({
  summary,
  onViewAll
}: {
  summary: CatalogSummary
  onViewAll: () => void
}): ReactElement {
  const { t, i18n } = useTranslation(['files', 'errors', 'common', 'dashboard'])
  const locale = i18n.resolvedLanguage ?? 'en-US'
  const [revision, setRevision] = useState(0)
  const request = useCallback((): Promise<Result<CatalogPage>> => {
    void revision
    return queryCatalog(largestFilesQuery(summary))
  }, [summary, revision])
  const { loading, result } = useDiscoveryRequest(request)
  const page = result?.success && matchesAnalysisPage(result.data, summary) ? result.data : null
  const largest = page?.entries[0]?.size ?? 0
  return (
    <Card
      title={t('dashboard:largest')}
      className="ff-analysis-card"
      extra={
        <Button type="link" onClick={onViewAll}>
          {t('dashboard:viewAll')}
        </Button>
      }
    >
      {loading ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : result && !result.success ? (
        <Alert
          type="error"
          showIcon
          message={t(`errors:${result.error.code}`)}
          action={
            <Button size="small" onClick={() => setRevision((v) => v + 1)}>
              {t('common:retry')}
            </Button>
          }
        />
      ) : result?.success && !page ? (
        <Alert type="warning" showIcon message={t('files:stale')} />
      ) : page?.entries.length ? (
        <div className="ff-largest-list">
          {page.entries.map((entry, i) => (
            <div className="ff-largest-row" key={entry.relativePath}>
              <span className="ff-largest-rank">{i + 1}</span>
              <FileIcon category={entry.category} />
              <div className="ff-largest-name">
                <strong title={entry.name}>{entry.name}</strong>
                <span title={entry.relativePath}>{entry.relativePath}</span>
                <div className="ff-largest-track">
                  <span
                    style={{ width: `${largest > 0 ? ((entry.size ?? 0) / largest) * 100 : 0}%` }}
                  />
                </div>
              </div>
              <strong className="ff-largest-size">{formatBytes(entry.size, locale)}</strong>
            </div>
          ))}
        </div>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('dashboard:rankingEmpty')} />
      )}
      <p className="ff-analysis-note">{t('dashboard:logicalNotice')}</p>
    </Card>
  )
}
