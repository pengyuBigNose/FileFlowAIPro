'全局 Provider 和主题配置'

import { useLayoutEffect, type PropsWithChildren, type ReactElement } from 'react'
import { ConfigProvider, theme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import enUS from 'antd/locale/en_US'

import { useTranslation } from 'react-i18next'
import { useThemeMode } from '../shared/hooks/useThemeMode'
import { getCssTokens, getDesignPalette } from '../shared/design/theme'

export function AppProviders({ children }: PropsWithChildren): ReactElement {
  const { i18n } = useTranslation()
  const themeMode = useThemeMode()
  const isDark = themeMode === 'dark'
  const locale = i18n.resolvedLanguage === 'zh-CN' ? zhCN : enUS

  const colors = getDesignPalette(themeMode)

  useLayoutEffect((): void => {
    document.documentElement.dataset.theme = themeMode
    document.documentElement.style.colorScheme = themeMode
    for (const [key, value] of Object.entries(getCssTokens(themeMode))) {
      document.documentElement.style.setProperty(key, value)
    }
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
          colorTextLightSolid: isDark ? colors.background : colors.surface,
          colorSuccess: colors.success,
          colorWarning: colors.warning,
          colorError: colors.error,
          borderRadius: 10,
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
