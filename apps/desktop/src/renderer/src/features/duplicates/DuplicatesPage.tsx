'重复文件页面'

import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { PlaceholderPage } from '../../shared/components/PlaceholderPage'

export function DuplicatesPage(): ReactElement {
  const { t } = useTranslation(['navigation', 'duplicates'])

  return <PlaceholderPage title={t('duplicates')} description={t('duplicates:empty')} />
}
