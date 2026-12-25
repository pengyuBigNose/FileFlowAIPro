'FileExplorer 文件浏览器'

import { useCallback, useState, type ReactElement } from 'react'
import { Alert, Breadcrumb, Button, Card, Checkbox, Space, Typography } from 'antd'
import { FolderOutlined, SearchOutlined, ReloadOutlined, ArrowUpOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import type { DirectoryListing, Result, CatalogSummary } from '@fileflow/protocol'

import type { CatalogIntent } from '../../../shared/design/analysis_model'
import { resolveCatalogIntent } from '../../../shared/design/analysis_model'
import { listDirectory } from '../../../shared/api/discovery'
import { useDiscoveryStore } from '../store'
import { useDiscoveryRequest } from '../hooks/useDiscoveryRequest'

import { DirectoryTree } from './DirectoryTree'
import { FileTable } from './FileTable'
import { FileDetails } from './FileDetails'
import { CatalogPanel } from './CatalogPanel'

const PAGE_SIZE = 100

type ExplorerMode = 'browse' | 'catalog'

interface FileExplorerProps {
  workspaceId: string

  workspaceName: string
  initialIntent?: CatalogIntent | null
  summary: CatalogSummary | null
}

export function FileExplorer({
  workspaceId,
  workspaceName,
  summary,
  initialIntent = null
}: FileExplorerProps): ReactElement {
  const { t } = useTranslation(['files', 'common', 'errors'])

  const scope = useDiscoveryStore((state) => state.scope)
  const intent = scope ? resolveCatalogIntent(initialIntent, scope.generation, summary) : null
  const [mode, setMode] = useState<ExplorerMode>(intent ? 'catalog' : 'browse')

  const [relativePath, setRelativePath] = useState('.')

  const [offset, setOffset] = useState(0)

  const [includeHidden, setIncludeHidden] = useState(false)

  const [revision, setRevision] = useState(0)

  const [selectedPath, setSelectedPath] = useState<string | null>(null)

  function openDirectory(path: string): void {
    setRelativePath(path)

    setOffset(0)

    setSelectedPath(null)

    setMode('browse')
  }

  function openParent(): void {
    if (relativePath === '.') {
      return
    }

    const segments = relativePath.split('/')

    segments.pop()

    openDirectory(segments.join('/') || '.')
  }

  function refreshDirectory(): void {
    setRevision((value) => value + 1)

    setOffset(0)

    setSelectedPath(null)
  }

  const request = useCallback((): Promise<Result<DirectoryListing>> => {
    void revision
    return listDirectory({
      workspaceId,
      relativePath,
      includeHidden,
      directoriesOnly: false,
      offset,
      limit: PAGE_SIZE
    })
  }, [workspaceId, relativePath, includeHidden, offset, revision])

  const { loading, result } = useDiscoveryRequest(mode === 'browse' ? request : null)

  const listing = result?.success ? result.data : null

  const selected = listing?.entries.find((entry) => entry.relativePath === selectedPath)

  const skipped = listing?.skipped.reduce((total, issue) => total + issue.count, 0) ?? 0

  const pathSegments = relativePath === '.' ? [] : relativePath.split('/')

  return (
    <Card
      title={t('list')}
      extra={<Typography.Text type="secondary">{t('readOnly')}</Typography.Text>}
    >
      <div className="ff-explorer-stack">
        <Space wrap>
          <Button
            type={mode === 'browse' ? 'primary' : 'default'}
            icon={<FolderOutlined />}
            onClick={(): void => {
              setMode('browse')

              setSelectedPath(null)
            }}
          >
            {t('browser')}
          </Button>

          <Button
            type={mode === 'catalog' ? 'primary' : 'default'}
            icon={<SearchOutlined />}
            onClick={(): void => {
              setMode('catalog')

              setSelectedPath(null)
            }}
          >
            {t('catalog')}
          </Button>
        </Space>

        {mode === 'browse' ? (
          <>
            <div className="ff-explorer-toolbar">
              <Space wrap>
                <Button
                  icon={<ArrowUpOutlined />}
                  aria-label={t('parentDirectory')}
                  title={t('parentDirectory')}
                  disabled={relativePath === '.'}
                  onClick={openParent}
                />

                <Button icon={<ReloadOutlined />} onClick={refreshDirectory}>
                  {t('common:refresh')}
                </Button>

                <Checkbox
                  checked={includeHidden}
                  onChange={(event): void => {
                    setIncludeHidden(event.target.checked)

                    setOffset(0)

                    setSelectedPath(null)
                  }}
                >
                  {t('includeHidden')}
                </Checkbox>
              </Space>
            </div>

            <Breadcrumb
              items={[
                {
                  title: (
                    <Button
                      type="link"
                      className="ff-breadcrumb-button"
                      onClick={(): void => {
                        openDirectory('.')
                      }}
                    >
                      {workspaceName}
                    </Button>
                  )
                },

                ...pathSegments.map((segment, index) => ({
                  title: (
                    <Button
                      type="link"
                      className="ff-breadcrumb-button"
                      onClick={(): void => {
                        openDirectory(pathSegments.slice(0, index + 1).join('/'))
                      }}
                    >
                      {segment}
                    </Button>
                  )
                }))
              ]}
            />

            <div className="ff-explorer-grid">
              <DirectoryTree
                key={`${includeHidden}:${revision}`}
                workspaceId={workspaceId}
                workspaceName={workspaceName}
                selectedPath={relativePath}
                includeHidden={includeHidden}
                onSelect={openDirectory}
              />

              <div className="ff-explorer-stack ff-explorer-main">
                {result && !result.success && (
                  <Alert type="error" showIcon message={t(`errors:${result.error.code}`)} />
                )}

                {skipped > 0 && (
                  <Alert
                    type="warning"
                    showIcon
                    message={t('skippedEntries', {
                      count: skipped
                    })}
                  />
                )}

                <FileTable
                  entries={listing?.entries ?? []}
                  loading={loading}
                  onOpenDirectory={openDirectory}
                  onSelect={(entry): void => {
                    setSelectedPath(entry.relativePath)
                  }}
                />

                {listing && (
                  <div className="ff-pagination">
                    <Typography.Text type="secondary">
                      {t('pageEntries', {
                        count: listing.entries.length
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
                        disabled={listing.nextOffset === null}
                        onClick={(): void => {
                          if (listing.nextOffset !== null) {
                            setOffset(listing.nextOffset)

                            setSelectedPath(null)
                          }
                        }}
                      >
                        {t('nextPage')}
                      </Button>
                    </Space>
                  </div>
                )}

                {selected && (
                  <FileDetails
                    entry={selected}
                    onClose={(): void => {
                      setSelectedPath(null)
                    }}
                  />
                )}
              </div>
            </div>
          </>
        ) : (
          <CatalogPanel
            summary={summary}
            generation={scope?.generation}
            initialIntent={intent}
            onOpenDirectory={openDirectory}
          />
        )}
      </div>
    </Card>
  )
}
