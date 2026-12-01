'全局 Provider 和主题配置'

import { useLayoutEffect, type PropsWithChildren, type ReactElement } from 'react'
import { ConfigProvider, theme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import enUS from 'antd/locale/en_US'

import { useTranslation } from 'react-i18next'

import { useThemeMode } from '../shared/hooks/useThemeMode'

export function AppProviders({ children }: PropsWithChildren): ReactElement {
  const { i18n } = useTranslation()
  const themeMode = useThemeMode()
  const isDark = themeMode === 'dark'
  const locale = i18n.resolvedLanguage === 'zh-CN' ? zhCN : enUS

  const colors = {
    primary: isDark ? '#6695ff' : '#2563eb',
    background: isDark ? '#141414' : '#f5f7fa',
    surface: isDark ? '#1f1f1f' : '#ffffff',
    border: isDark ? '#303030' : '#e5e7eb',
    text: isDark ? '#e8e8e8' : '#172033',
    textSecondary: isDark ? '#a6a6a6' : '#64748b',
    hover: isDark ? '#252b36' : '#f0f5ff',
    selected: isDark ? '#253858' : '#e8f1ff'
  }

  useLayoutEffect((): void => {
    document.documentElement.dataset.theme = themeMode
    document.documentElement.style.colorScheme = themeMode
  }, [themeMode])

  return (
    <ConfigProvider
      locale={locale}
      theme={{
        algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,

        token: {
          colorPrimary: colors.primary,
          colorBgLayout: colors.background,
          colorBgContainer: colors.surface,
          colorBorder: colors.border,
          colorText: colors.text,
          colorTextSecondary: colors.textSecondary,
          borderRadius: 8,
          fontFamily: "'Segoe UI', 'Microsoft YaHei', sans-serif"
        },

        components: {
          Layout: {
            bodyBg: colors.background,
            headerBg: colors.surface,
            siderBg: colors.surface,
            lightSiderBg: colors.surface
          },
          Menu: {
            itemBg: colors.surface,
            itemColor: colors.textSecondary,
            itemHoverBg: colors.hover,
            itemSelectedBg: colors.selected,
            itemSelectedColor: colors.primary,
            darkItemBg: colors.surface,
            darkSubMenuItemBg: colors.surface,
            darkItemColor: colors.textSecondary,
            darkItemHoverBg: colors.hover,
            darkItemSelectedBg: colors.selected,
            darkItemSelectedColor: colors.primary,
            itemBorderRadius: 8
          },
          Card: {
            colorBgContainer: colors.surface
          }
        }
      }}
    >
      {children}
    </ConfigProvider>
  )
}
