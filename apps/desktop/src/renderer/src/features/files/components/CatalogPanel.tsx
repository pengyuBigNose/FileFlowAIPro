import { useEffect, useState, type ReactElement } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Empty,
  Input,
  InputNumber,
  Pagination,
  Select,
  Space,
  Typography
} from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import type {
  CatalogSummary,
  CatalogSortField,
  CatalogSortDirection,
  FileCategory
} from '@fileflow/protocol'

import { initialCatalogFilters, type CatalogIntent } from '../../../shared/design/analysis_model'
import {
  buildCatalogRequest,
  changeFilters,
  changePage,
  defaultCatalogFilters,
  validExtension,
  validSizeRange,
  CATALOG_PAGE_SIZES,
  SEARCH_DEBOUNCE_MS,
  type CatalogFilters
} from '../catalog_view_model'
import { useCatalogPage } from '../hooks/useCatalogPage'
import { FileTable } from './FileTable'
import { FileDetails } from './FileDetails'

const CATEGORIES: FileCategory[] = [
  'directory',
  'document',
  'image',
  'audio',
  'video',
  'archive',
  'spreadsheet',
  'presentation',
  'code',
  'data',
  'executable',
  'other'
]

interface CatalogPanelProps {
  summary: CatalogSummary | null
  generation: number | undefined
  initialIntent?: CatalogIntent | null
  onOpenDirectory: (path: string) => void
}

export function CatalogPanel({
  summary,
  generation,
  initialIntent = null,
  onOpenDirectory
}: CatalogPanelProps): ReactElement {
  const { t } = useTranslation('files')
  if (!summary || generation === undefined) return <Empty description={t('noCatalog')} />
  return (
    <CatalogQueryView
      key={`${generation}:${summary.taskId}`}
      summary={summary}
      generation={generation}
      initialIntent={initialIntent}
      onOpenDirectory={onOpenDirectory}
    />
  )
}

function CatalogQueryView({
  summary,
  generation,
  initialIntent,
  onOpenDirectory
}: {
  summary: CatalogSummary
  generation: number
  initialIntent: CatalogIntent | null
  onOpenDirectory: (path: string) => void
}): ReactElement {
  const { t } = useTranslation(['files', 'common', 'errors'])
  const [filters, setFilters] = useState<CatalogFilters>(() => ({
    ...defaultCatalogFilters(),
    ...initialCatalogFilters(initialIntent)
  }))
  const [revision, setRevision] = useState(0)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const textKey = JSON.stringify([filters.search, filters.extension])
  const [committedText, setCommittedText] = useState(textKey)
  const pending = textKey !== committedText
  useEffect(() => {
    if (textKey === committedText) return
    const timer = window.setTimeout(() => setCommittedText(textKey), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [textKey, committedText])

  function update(update: Partial<CatalogFilters>): void {
    setFilters((previous) => changeFilters(previous, update))
    setRevision((previous) => previous + 1)
    setSelectedPath(null)
  }
  function submitText(updateText: Pick<Partial<CatalogFilters>, 'search' | 'extension'>): void {
    update(updateText)
    setCommittedText(
      JSON.stringify([
        updateText.search ?? filters.search,
        updateText.extension ?? filters.extension
      ])
    )
  }
  function reset(): void {
    const next = defaultCatalogFilters()
    setFilters(next)
    setCommittedText(JSON.stringify([next.search, next.extension]))
    setRevision((previous) => previous + 1)
    setSelectedPath(null)
  }
  const invalidSize = !validSizeRange(filters.minSize, filters.maxSize)
  const invalidExtension = !validExtension(filters.extension)
  const request =
    pending || invalidSize || invalidExtension
      ? null
      : buildCatalogRequest(summary, generation, filters, revision)
  const { loading, result } = useCatalogPage(request)
  const page = result?.success ? result.data : null
  const selected = page?.entries.find((entry) => entry.relativePath === selectedPath)

  return (
    <div className="ff-explorer-stack">
      <Alert type="info" showIcon message={t('snapshotNotice')} />
      {summary.coverage === 'partial' && (
        <Alert type="warning" showIcon message={t('partialWarning')} />
      )}
      <section className="ff-catalog-controls" aria-label={t('catalogFilters')}>
        <div className="ff-catalog-filter-grid">
          <div className="ff-catalog-field">
            <Typography.Text type="secondary">{t('searchPlaceholder')}</Typography.Text>
            <Input.Search
              aria-label={t('searchPlaceholder')}
              value={filters.search}
              allowClear
              maxLength={256}
              placeholder={t('searchPlaceholder')}
              onChange={(event) => update({ search: event.target.value })}
              onSearch={(value) => submitText({ search: value })}
            />
          </div>
          <div className="ff-catalog-field">
            <Typography.Text type="secondary">{t('category')}</Typography.Text>
            <Select<FileCategory | 'all' | 'files'>
              value={filters.category}
              aria-label={t('category')}
              options={[
                { label: t('allCategories'), value: 'all' },
                { label: t('files:allFiles'), value: 'files' },
                ...CATEGORIES.map((value) => ({ label: t(`category_${value}`), value }))
              ]}
              onChange={(value) => update({ category: value })}
            />
          </div>
          <div className="ff-catalog-field">
            <Typography.Text type="secondary">{t('extension')}</Typography.Text>
            <Input.Search
              aria-label={t('extension')}
              value={filters.extension}
              allowClear
              maxLength={255}
              status={invalidExtension ? 'error' : undefined}
              placeholder={t('extensionPlaceholder')}
              onChange={(event) => update({ extension: event.target.value })}
              onSearch={(value) => submitText({ extension: value })}
            />
          </div>
          <div className="ff-catalog-field">
            <Typography.Text type="secondary">{t('sortBy')}</Typography.Text>
            <Select<CatalogSortField>
              aria-label={t('sortBy')}
              value={filters.sortBy}
              options={[
                { label: t('name'), value: 'name' },
                { label: t('path'), value: 'relativePath' },
                { label: t('size'), value: 'size' },
                { label: t('modifiedAt'), value: 'modifiedAt' }
              ]}
              onChange={(value) => update({ sortBy: value })}
            />
          </div>
          <div className="ff-catalog-field">
            <Typography.Text type="secondary">{t('sortDirection')}</Typography.Text>
            <Select<CatalogSortDirection>
              aria-label={t('sortDirection')}
              value={filters.sortDirection}
              options={[
                { label: t('ascending'), value: 'asc' },
                { label: t('descending'), value: 'desc' }
              ]}
              onChange={(value) => update({ sortDirection: value })}
            />
          </div>
          <div className="ff-catalog-field">
            <Typography.Text type="secondary">{t('minSize')}</Typography.Text>
            <InputNumber<number>
              aria-label={t('minSize')}
              value={filters.minSize}
              min={0}
              max={Number.MAX_SAFE_INTEGER}
              precision={0}
              status={invalidSize ? 'error' : undefined}
              onChange={(value) => update({ minSize: value })}
            />
          </div>
          <div className="ff-catalog-field">
            <Typography.Text type="secondary">{t('maxSize')}</Typography.Text>
            <InputNumber<number>
              aria-label={t('maxSize')}
              value={filters.maxSize}
              min={0}
              max={Number.MAX_SAFE_INTEGER}
              precision={0}
              status={invalidSize ? 'error' : undefined}
              onChange={(value) => update({ maxSize: value })}
            />
          </div>
        </div>
        <Space wrap>
          <Checkbox
            checked={filters.directoriesFirst}
            onChange={(event) => update({ directoriesFirst: event.target.checked })}
          >
            {t('directoriesFirst')}
          </Checkbox>
          <Button onClick={reset}>{t('resetFilters')}</Button>
          <Button
            icon={<ReloadOutlined />}
            disabled={pending || invalidSize || invalidExtension}
            onClick={() => {
              setRevision((value) => value + 1)
              setSelectedPath(null)
            }}
          >
            {t('common:refresh')}
          </Button>
        </Space>
      </section>
      {invalidSize && <Alert type="warning" showIcon message={t('invalidSizeRange')} />}
      {invalidExtension && <Alert type="warning" showIcon message={t('invalidExtension')} />}
      {result && !result.success && (
        <Alert
          type="error"
          showIcon
          message={t(`errors:${result.error.code}`)}
          action={
            <Button size="small" onClick={() => setRevision((value) => value + 1)}>
              {t('common:retry')}
            </Button>
          }
        />
      )}
      {!invalidSize && !invalidExtension && (!result || result.success) && (
        <FileTable
          entries={page?.entries ?? []}
          loading={pending || loading}
          showPath
          onOpenDirectory={onOpenDirectory}
          onSelect={(entry) => setSelectedPath(entry.relativePath)}
        />
      )}
      {page && (
        <div className="ff-pagination">
          <Typography.Text type="secondary">
            {t('totalMatches', { count: page.total })}
          </Typography.Text>
          <Pagination
            current={Math.floor(filters.offset / filters.limit) + 1}
            pageSize={filters.limit}
            total={page.total}
            pageSizeOptions={[...CATALOG_PAGE_SIZES]}
            showSizeChanger
            showQuickJumper
            onChange={(pageNumber, size) => {
              setFilters((previous) => changePage(previous, pageNumber, size, page.total))
              setSelectedPath(null)
            }}
          />
        </div>
      )}
      {selected && <FileDetails entry={selected} onClose={() => setSelectedPath(null)} />}
    </div>
  )
}
