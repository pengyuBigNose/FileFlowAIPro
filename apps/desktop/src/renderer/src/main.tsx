import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './app/App'
import { useSettingsStore } from './features/settings/store'
import { useWorkspaceStore } from './features/workspace/store'

import 'antd/dist/reset.css'
import './styles/global.css'

async function bootstrap(): Promise<void> {
  const rootElement = document.getElementById('root')
  if (!rootElement) {
    throw new Error('Renderer root element not found')
  }
  await useSettingsStore.getState().load()
  // 恢复工作空间展示状态。
  await useWorkspaceStore.getState().load()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}

void bootstrap().catch((error: unknown): void => {
  console.error('[FileFlow] Renderer startup failed', error)
})
