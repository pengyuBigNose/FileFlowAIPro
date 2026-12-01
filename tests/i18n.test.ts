import { describe, expect, it } from 'vitest'

import { resources, resolveLanguage, translateNative } from '../packages/i18n/dist/index.js'

describe('Internationalization', () => {
  it('contains matching namespaces', () => {
    expect(Object.keys(resources['zh-CN']).sort()).toEqual(Object.keys(resources['en-US']).sort())
  })

  it('contains matching translation keys', () => {
    const english = resources['en-US']
    const chinese = resources['zh-CN']

    const namespaces = Object.keys(english) as Array<keyof typeof english>

    for (const namespace of namespaces) {
      expect(Object.keys(chinese[namespace]).sort()).toEqual(Object.keys(english[namespace]).sort())
    }
  })

  it('contains no empty translations', () => {
    for (const locale of Object.values(resources)) {
      for (const namespace of Object.values(locale)) {
        for (const value of Object.values(namespace)) {
          expect(value.trim()).not.toBe('')
        }
      }
    }
  })

  it('prefers explicit user language', () => {
    expect(resolveLanguage('zh-CN', ['en-US'])).toBe('zh-CN')
  })

  it('resolves supported system languages', () => {
    expect(resolveLanguage('system', ['zh-Hans-CN'])).toBe('zh-CN')

    expect(resolveLanguage('system', ['en-GB'])).toBe('en-US')
  })

  it('uses English for unsupported languages', () => {
    expect(resolveLanguage('system', ['ja-JP'])).toBe('en-US')
  })

  it('translates native dialog labels', () => {
    expect(translateNative('zh-CN', 'selectButton')).toBe('选择目录')

    expect(translateNative('en-US', 'selectButton')).toBe('Select Folder')
  })
})
