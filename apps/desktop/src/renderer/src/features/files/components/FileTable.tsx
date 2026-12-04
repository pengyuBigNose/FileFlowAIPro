import type { ReactElement } from 'react'

import { Button, Table, Space, Typography, type TableColumnsType } from 'antd'

import {
  FolderOutlined,
  FileOutlined,
  FileTextOutlined,
  FileImageOutlined,
  FileExcelOutlined,
  FileZipOutlined,
  CodeOutlined,
  VideoCameraOutlined,
  SoundOutlined,
  DatabaseOutlined
} from '@ant-design/icons'

import { useTranslation } from 'react-i18next'

import type { FileCategory, FileEntry } from '@fileflow/protocol'

import { formatBytes, formatFileDate } from '../format'

interface FileTableProps {
  entries: FileEntry[]

  loading: boolean

  showPath?: boolean

  onOpenDirectory: (path: string) => void

  onSelect: (entry: FileEntry) => void
}

export function FileIcon({ category }: { category: FileCategory }): ReactElement {
  switch (category) {
    case 'directory':
      return <FolderOutlined className="ff-folder-icon" />

    case 'document':
    case 'presentation':
      return <FileTextOutlined />

    case 'image':
      return <FileImageOutlined />

    case 'spreadsheet':
      return <FileExcelOutlined />

    case 'archive':
      return <FileZipOutlined />

    case 'code':
    case 'executable':
      return <CodeOutlined />

    case 'audio':
      return <SoundOutlined />

    case 'video':
      return <VideoCameraOutlined />

    case 'data':
      return <DatabaseOutlined />

    default:
      return <FileOutlined />
  }
}

export function FileTable({
  entries,
  loading,
  showPath = false,
  onOpenDirectory,
  onSelect
}: FileTableProps): ReactElement {
  const { t, i18n } = useTranslation('files')

  const locale = i18n.resolvedLanguage ?? 'en-US'

  const columns: TableColumnsType<FileEntry> = [
    {
      title: t('name'),

      dataIndex: 'name',

      key: 'name',

      render: (name: string, entry: FileEntry): ReactElement => (
        <Space>
          <FileIcon category={entry.category} />

          <Button
            type="link"
            className="ff-file-name"
            onClick={(): void => {
              if (entry.kind === 'directory') {
                onOpenDirectory(entry.relativePath)
              } else {
                onSelect(entry)
              }
            }}
          >
            {name}
          </Button>
        </Space>
      )
    },

    {
      title: t('category'),

      key: 'category',

      width: 130,

      render: (_value: unknown, entry: FileEntry): ReactElement => (
        <Typography.Text>{t(`category_${entry.category}`)}</Typography.Text>
      )
    },

    {
      title: t('size'),

      key: 'size',

      width: 110,

      align: 'right',

      render: (_value: unknown, entry: FileEntry): string => formatBytes(entry.size, locale)
    },

    {
      title: t('modifiedAt'),

      key: 'modifiedAt',

      width: 185,

      render: (_value: unknown, entry: FileEntry): string =>
        formatFileDate(entry.modifiedAt, locale)
    },

    {
      title: t('details'),

      key: 'details',

      width: 95,

      render: (_value: unknown, entry: FileEntry): ReactElement => (
        <Button size="small" type="text" onClick={(): void => onSelect(entry)}>
          {t('details')}
        </Button>
      )
    }
  ]

  if (showPath) {
    columns.splice(1, 0, {
      title: t('path'),
      dataIndex: 'relativePath',
      key: 'relativePath',
      width: 220,
      ellipsis: true
    })
  }

  return (
    <Table<FileEntry>
      rowKey="relativePath"
      columns={columns}
      dataSource={entries}
      loading={loading}
      pagination={false}
      size="middle"
      scroll={{
        x: showPath ? 950 : 730
      }}
      locale={{
        emptyText: t(showPath ? 'noMatches' : 'noEntries')
      }}
    />
  )
}
