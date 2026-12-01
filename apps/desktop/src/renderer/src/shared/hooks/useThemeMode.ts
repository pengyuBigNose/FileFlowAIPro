import { useSyncExternalStore } from 'react'

import { useSettingsStore } from '../../features/settings/store'

const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)'

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(DARK_MEDIA_QUERY)
  media.addEventListener('change', onChange)
  return (): void => {
    media.removeEventListener('change', onChange)
  }
}

function getSnapshot(): boolean {
  return window.matchMedia(DARK_MEDIA_QUERY).matches
}

export function useThemeMode(): 'light' | 'dark' {
  const mode = useSettingsStore((state) => state.snapshot.preferences.theme)
  const prefersDark = useSyncExternalStore(subscribe, getSnapshot)
  if (mode === 'system') {
    return prefersDark ? 'dark' : 'light'
  }

  return mode
}
