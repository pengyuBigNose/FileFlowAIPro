'历史操作页面'

import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { PlaceholderPage } from '../../shared/components/PlaceholderPage'

export function HistoryPage(): ReactElement {
  const { t } = useTranslation(['navigation', 'history'])

  return <PlaceholderPage title={t('history')} description={t('history:empty')} />
}
