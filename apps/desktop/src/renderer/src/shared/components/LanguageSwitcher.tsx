import type { ReactElement } from 'react'

import { Select } from 'antd'

import { useTranslation } from 'react-i18next'

import type { LanguagePreference } from '@fileflow/protocol'

import { useSettingsStore } from '../../features/settings/store'

export function LanguageSwitcher(): ReactElement {
  const { t } = useTranslation('settings')

  const preferences = useSettingsStore((state) => state.snapshot.preferences)

  const save = useSettingsStore((state) => state.save)

  const busy = useSettingsStore((state) => state.busy)

  function handleChange(language: LanguagePreference): void {
    void save({
      ...preferences,
      language
    })
  }

  return (
    <Select<LanguagePreference>
      aria-label={t('language')}
      value={preferences.language}
      disabled={busy}
      onChange={handleChange}
      style={{ minWidth: 140 }}
      options={[
        {
          value: 'system',
          label: t('system')
        },
        {
          value: 'zh-CN',
          label: '简体中文'
        },
        {
          value: 'en-US',
          label: 'English'
        }
      ]}
    />
  )
}
