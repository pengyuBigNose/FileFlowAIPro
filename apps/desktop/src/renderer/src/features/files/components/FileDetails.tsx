import type { ReactElement } from 'react'

import { Button, Card, Descriptions, Typography } from 'antd'

import { CloseOutlined } from '@ant-design/icons'

import { useTranslation } from 'react-i18next'

import type { FileEntry } from '@fileflow/protocol'

import { formatBytes, formatFileDate } from '../format'

interface FileDetailsProps {
  entry: FileEntry

  onClose: () => void
}

export function FileDetails({ entry, onClose }: FileDetailsProps): ReactElement {
  const { t, i18n } = useTranslation(['files', 'common'])

  const locale = i18n.resolvedLanguage ?? 'en-US'

  return (
    <Card
      title={t('details')}
      size="small"
      extra={
        <Button
          type="text"
          icon={<CloseOutlined />}
          aria-label={t('common:close')}
          onClick={onClose}
        />
      }
    >
      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label={t('name')}>{entry.name}</Descriptions.Item>

        <Descriptions.Item label={t('path')}>
          <Typography.Text copyable style={{ overflowWrap: 'anywhere' }}>
            {entry.relativePath}
          </Typography.Text>
        </Descriptions.Item>

        <Descriptions.Item label={t('category')}>
          {t(`category_${entry.category}`)}
        </Descriptions.Item>

        <Descriptions.Item label={t('extension')}>{entry.extension || '—'}</Descriptions.Item>

        <Descriptions.Item label={t('size')}>{formatBytes(entry.size, locale)}</Descriptions.Item>

        <Descriptions.Item label={t('createdAt')}>
          {formatFileDate(entry.createdAt, locale)}
        </Descriptions.Item>

        <Descriptions.Item label={t('modifiedAt')}>
          {formatFileDate(entry.modifiedAt, locale)}
        </Descriptions.Item>
      </Descriptions>
    </Card>
  )
}
