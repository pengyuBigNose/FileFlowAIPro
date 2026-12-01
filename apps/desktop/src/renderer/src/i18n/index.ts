'这里使用真正的 i18next Namespace，而不是简单的字符串前缀。'

import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import {
  resources,
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  DEFAULT_NAMESPACE,
  NAMESPACES,
  type SupportedLanguage
} from '@fileflow/i18n'

export async function initI18n(language: SupportedLanguage): Promise<void> {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({
      resources,
      lng: language,
      fallbackLng: DEFAULT_LANGUAGE,
      supportedLngs: [...SUPPORTED_LANGUAGES],
      load: 'currentOnly',
      ns: NAMESPACES,
      defaultNS: DEFAULT_NAMESPACE,
      interpolation: {
        escapeValue: false
      }
    })
  } else {
    await i18n.changeLanguage(language)
  }

  document.documentElement.lang = language
}

export default i18n
