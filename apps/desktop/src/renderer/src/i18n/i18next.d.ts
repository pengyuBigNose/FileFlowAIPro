'i18n类型增强'

import 'i18next'

import type { resources } from '@fileflow/i18n'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: (typeof resources)['en-US']
    strictKeyChecks: true
    enableSelector: false
  }
}
