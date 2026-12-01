import enUS from './locales/en-US.json'
import zhCN from './locales/zh-CN.json'

type LocaleResources = {
  [N in keyof typeof enUS]: Record<keyof (typeof enUS)[N], string>
}

const chineseResources: LocaleResources = zhCN

export const resources = {
  'en-US': enUS,
  'zh-CN': chineseResources
}

export type SupportedLanguage = keyof typeof resources
export const SUPPORTED_LANGUAGES = ['en-US', 'zh-CN'] as const
export const DEFAULT_LANGUAGE: SupportedLanguage = 'en-US'
export const DEFAULT_NAMESPACE = 'common'
export const NAMESPACES = Object.keys(enUS)

/**
 * 将用户语言偏好解析为实际界面语言。
 */
export function resolveLanguage(
  preference: SupportedLanguage | 'system',
  systemLanguages: readonly string[]
): SupportedLanguage {
  if (preference !== 'system') {
    return preference
  }

  for (const language of systemLanguages) {
    const normalized = language.toLowerCase().replace(/_/g, '-')

    if (
      normalized === 'zh' ||
      normalized === 'zh-cn' ||
      normalized === 'zh-sg' ||
      normalized.startsWith('zh-hans')
    ) {
      return 'zh-CN'
    }

    if (normalized === 'en' || normalized.startsWith('en-')) {
      return 'en-US'
    }
  }

  return DEFAULT_LANGUAGE
}

/**
 * Main Process 原生界面翻译。
 */
export function translateNative(
  language: SupportedLanguage,
  key: keyof typeof enUS.native
): string {
  return resources[language].native[key]
}
