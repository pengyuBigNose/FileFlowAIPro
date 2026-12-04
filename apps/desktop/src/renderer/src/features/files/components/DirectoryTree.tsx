'分页文件树'

import { useCallback, useState, type ReactElement } from 'react'
import { Alert, Button, Space, Spin, Typography } from 'antd'
import {
  RightOutlined,
  DownOutlined,
  FolderOutlined,
  FolderOpenOutlined,
  ReloadOutlined
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import type { DirectoryListing, Result } from '@fileflow/protocol'

import { listDirectory } from '../../../shared/api/discovery'
import { useDiscoveryRequest } from '../hooks/useDiscoveryRequest'

const PAGE_SIZE = 100

interface DirectoryTreeProps {
  workspaceId: string
  workspaceName: string
  selectedPath: string
  includeHidden: boolean
  onSelect: (path: string) => void
}

interface DirectoryNodeProps extends DirectoryTreeProps {
  name: string
  relativePath: string
}

function DirectoryNode({
  workspaceId,
  workspaceName,
  selectedPath,
  includeHidden,
  onSelect,
  name,
  relativePath
}: DirectoryNodeProps): ReactElement {
  const { t } = useTranslation(['files', 'common', 'errors'])
  const [expanded, setExpanded] = useState(relativePath === '.')
  const [offset, setOffset] = useState(0)
  const [revision, setRevision] = useState(0)

  const request = useCallback((): Promise<Result<DirectoryListing>> => {
    void revision
    return listDirectory({
      workspaceId,
      relativePath,
      includeHidden,
      directoriesOnly: true,
      offset,
      limit: PAGE_SIZE
    })
  }, [workspaceId, relativePath, includeHidden, offset, revision])

  const { loading, result } = useDiscoveryRequest(expanded ? request : null)
  const listing = result?.success ? result.data : null
  const skipped = listing?.skipped.reduce((total, issue) => total + issue.count, 0) ?? 0

  return (
    <div className="ff-tree-node">
      <div
        className={[
          'ff-tree-row',
          selectedPath === relativePath ? 'ff-tree-row-selected' : ''
        ].join(' ')}
      >
        <Button
          type="text"
          size="small"
          aria-label={t(expanded ? 'collapse' : 'expand')}
          icon={expanded ? <DownOutlined /> : <RightOutlined />}
          onClick={(): void => setExpanded(!expanded)}
        />

        <Button
          type="text"
          className="ff-tree-name"
          icon={expanded ? <FolderOpenOutlined /> : <FolderOutlined />}
          onClick={(): void => onSelect(relativePath)}
        >
          {name}
        </Button>
      </div>

      {expanded && (
        <div className="ff-tree-children">
          {loading && <Spin size="small" />}

          {result && !result.success && (
            <Space direction="vertical">
              <Alert type="warning" showIcon message={t(`errors:${result.error.code}`)} />

              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={(): void => {
                  setRevision((value) => value + 1)
                }}
              >
                {t('common:retry')}
              </Button>
            </Space>
          )}

          {listing?.entries
            .filter((entry) => entry.kind === 'directory')
            .map((entry) => (
              <DirectoryNode
                key={entry.relativePath}
                workspaceId={workspaceId}
                workspaceName={workspaceName}
                selectedPath={selectedPath}
                includeHidden={includeHidden}
                onSelect={onSelect}
                name={entry.name}
                relativePath={entry.relativePath}
              />
            ))}

          {listing && skipped > 0 && (
            <Typography.Text type="secondary">
              {t('skippedEntries', { count: skipped })}
            </Typography.Text>
          )}

          {listing && (offset > 0 || listing.nextOffset !== null) && (
            <Space wrap size="small">
              <Button
                size="small"
                disabled={offset === 0}
                onClick={(): void => {
                  setOffset(Math.max(0, offset - PAGE_SIZE))
                }}
              >
                {t('previousPage')}
              </Button>

              <Button
                size="small"
                disabled={listing.nextOffset === null}
                onClick={(): void => {
                  if (listing.nextOffset !== null) {
                    setOffset(listing.nextOffset)
                  }
                }}
              >
                {t('nextPage')}
              </Button>
            </Space>
          )}
        </div>
      )}
    </div>
  )
}

export function DirectoryTree(props: DirectoryTreeProps): ReactElement {
  const { t } = useTranslation('files')

  return (
    <div className="ff-directory-tree">
      <Typography.Text strong>{t('directoryTree')}</Typography.Text>

      <DirectoryNode {...props} name={props.workspaceName} relativePath="." />
    </div>
  )
}
