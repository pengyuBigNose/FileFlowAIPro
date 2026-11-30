'全局 Provider 和主题配置'

import type { PropsWithChildren, ReactElement } from 'react'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'

export function AppProviders({ children }: PropsWithChildren): ReactElement {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#2563eb',
          colorBgLayout: '#f6f8fa',
          borderRadius: 8,
          fontSize: 14,
          fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif'
        }
      }}
    >
      {children}
    </ConfigProvider>
  )
}
