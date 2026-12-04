/**
 * 该组件使用 Sprint 05.4 的 FileCatalogService，不需要自己在 React 中建立文件索引。

支持：
- 文件名称与相对路径搜索。
- 文件类别筛选。
- 扩展名筛选。
- 文件大小范围筛选。
- 名称、大小、路径与修改时间排序。
- 升序、降序及目录优先。
- Core 分页。
 */

import { useCallback, useState, type ReactElement } from 'react'
import { Alert, Button, Checkbox, Empty, Input, InputNumber, Select, Space, Typography } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import type {
  CatalogPage,
  CatalogSummary,
  CatalogSortField,
  CatalogSortDirection,
  FileCategory,
  Result
} from '@fileflow/protocol'

import { queryCatalog } from '../../../shared/api/discovery'
import { useDiscoveryRequest } from '../hooks/useDiscoveryRequest'
import { FileTable } from './FileTable'
import { FileDetails } from './FileDetails'

const PAGE_SIZE = 100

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
  onOpenDirectory: (path: string) => void
}

export function CatalogPanel({ summary, onOpenDirectory }: CatalogPanelProps): ReactElement {
  if (!summary) {
    return <EmptyCatalog />
  }
  // 扫描版本变化时重新创建查询界面。
  return (
    <CatalogQueryView key={summary.taskId} summary={summary} onOpenDirectory={onOpenDirectory} />
  )
}

function EmptyCatalog(): ReactElement {
  const { t } = useTranslation('files')
  return <Empty description={t('noCatalog')} />
}

function CatalogQueryView({
  summary,
  onOpenDirectory
}: {
  summary: CatalogSummary
  onOpenDirectory: (path: string) => void
}): ReactElement {
  const { t } = useTranslation(['files', 'common', 'errors'])
  const [search, setSearch] = useState('')
  const [extension, setExtension] = useState('')
  const [category, setCategory] = useState<FileCategory | 'all'>('all')
  const [minSize, setMinSize] = useState<number | null>(null)
  const [maxSize, setMaxSize] = useState<number | null>(null)
  const [sortBy, setSortBy] = useState<CatalogSortField>('name')
  const [sortDirection, setSortDirection] = useState<CatalogSortDirection>('asc')
  const [directoriesFirst, setDirectoriesFirst] = useState(true)
  const [offset, setOffset] = useState(0)
  const [revision, setRevision] = useState(0)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const invalidSizeRange = minSize !== null && maxSize !== null && minSize > maxSize

  function resetPage(): void {
    setOffset(0)
    setSelectedPath(null)
  }

  const request = useCallback((): Promise<Result<CatalogPage>> => {
    // revision 用于主动刷新请求，即使查询参数没有变化，
    // 也需要重新创建回调，触发 useDiscoveryRequest。
    void revision

    return queryCatalog({
      workspaceId: summary.workspaceId,
      taskId: summary.taskId,
      search,
      extension: extension || undefined,
      category: category === 'all' ? undefined : category,
      minSize: minSize ?? undefined,
      maxSize: maxSize ?? undefined,
      sortBy,
      sortDirection,
      directoriesFirst,
      offset,
      limit: PAGE_SIZE
    })
  }, [
    summary.workspaceId,
    summary.taskId,
    search,
    extension,
    category,
    minSize,
    maxSize,
    sortBy,
    sortDirection,
    directoriesFirst,
    offset,
    revision
  ])

  const { loading, result } = useDiscoveryRequest(invalidSizeRange ? null : request)
  const page = result?.success ? result.data : null
  const selected = page?.entries.find((entry) => entry.relativePath === selectedPath)

  return (
    <div className="ff-explorer-stack">
      <Alert type="info" showIcon message={t('snapshotNotice')} />

      {summary.coverage === 'partial' && (
        <Alert type="warning" showIcon message={t('partialWarning')} />
      )}

      <Space wrap>
        <Input.Search
          allowClear
          maxLength={256}
          placeholder={t('searchPlaceholder')}
          style={{ width: 260 }}
          onSearch={(value): void => {
            setSearch(value)
            resetPage()
          }}
        />

        <Select<FileCategory | 'all'>
          value={category}
          style={{ width: 160 }}
          options={[
            {
              label: t('allCategories'),
              value: 'all'
            },

            ...CATEGORIES.map((value) => ({
              label: t(`category_${value}`),
              value
            }))
          ]}
          onChange={(value): void => {
            setCategory(value)

            resetPage()
          }}
        />

        <Input.Search
          allowClear
          maxLength={255}
          placeholder={t('extensionPlaceholder')}
          style={{ width: 200 }}
          onSearch={(value): void => {
            setExtension(value.trim())

            resetPage()
          }}
        />

        <Button
          icon={<ReloadOutlined />}
          onClick={(): void => {
            setRevision((value) => value + 1)
            resetPage()
          }}
        >
          {t('common:refresh')}
        </Button>
      </Space>

      <Space wrap>
        <Typography.Text>{t('sortBy')}</Typography.Text>

        <Select<CatalogSortField>
          value={sortBy}
          style={{ width: 150 }}
          options={[
            { label: t('name'), value: 'name' },
            { label: t('path'), value: 'relativePath' },
            { label: t('size'), value: 'size' },
            { label: t('modifiedAt'), value: 'modifiedAt' }
          ]}
          onChange={(value): void => {
            setSortBy(value)

            resetPage()
          }}
        />

        <Select<CatalogSortDirection>
          value={sortDirection}
          options={[
            { label: t('ascending'), value: 'asc' },
            { label: t('descending'), value: 'desc' }
          ]}
          onChange={(value): void => {
            setSortDirection(value)

            resetPage()
          }}
        />

        <Checkbox
          checked={directoriesFirst}
          onChange={(event): void => {
            setDirectoriesFirst(event.target.checked)

            resetPage()
          }}
        >
          {t('directoriesFirst')}
        </Checkbox>
      </Space>

      <Space wrap>
        <InputNumber<number>
          value={minSize}
          min={0}
          max={Number.MAX_SAFE_INTEGER}
          precision={0}
          placeholder={t('minSize')}
          style={{ width: 160 }}
          onChange={(value): void => {
            setMinSize(value)

            resetPage()
          }}
        />

        <InputNumber<number>
          value={maxSize}
          min={0}
          max={Number.MAX_SAFE_INTEGER}
          precision={0}
          placeholder={t('maxSize')}
          style={{ width: 160 }}
          onChange={(value): void => {
            setMaxSize(value)

            resetPage()
          }}
        />
      </Space>

      {invalidSizeRange && <Alert type="warning" showIcon message={t('invalidSizeRange')} />}

      {result && !result.success && (
        <Alert type="error" showIcon message={t(`errors:${result.error.code}`)} />
      )}

      <FileTable
        entries={page?.entries ?? []}
        loading={loading}
        showPath
        onOpenDirectory={onOpenDirectory}
        onSelect={(entry): void => {
          setSelectedPath(entry.relativePath)
        }}
      />

      {page && (
        <div className="ff-pagination">
          <Typography.Text type="secondary">
            {t('totalMatches', {
              count: page.total
            })}
          </Typography.Text>

          <Space>
            <Button
              disabled={offset === 0}
              onClick={(): void => {
                setOffset(Math.max(0, offset - PAGE_SIZE))

                setSelectedPath(null)
              }}
            >
              {t('previousPage')}
            </Button>

            <Button
              disabled={page.nextOffset === null}
              onClick={(): void => {
                if (page.nextOffset !== null) {
                  setOffset(page.nextOffset)

                  setSelectedPath(null)
                }
              }}
            >
              {t('nextPage')}
            </Button>
          </Space>
        </div>
      )}

      {selected && <FileDetails entry={selected} onClose={(): void => setSelectedPath(null)} />}
    </div>
  )
}
