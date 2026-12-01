'自动化操作页面'

import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { PlaceholderPage } from '../../shared/components/PlaceholderPage'

export function AutomationPage(): ReactElement {
  const { t } = useTranslation(['navigation', 'automation'])

  return <PlaceholderPage title={t('automation')} description={t('automation:empty')} />
}
