const test = require('node:test')
const assert = require('node:assert/strict')
const { createRequire } = require('node:module')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')

const root = resolve(__dirname, '../..')
const desktopRequire = createRequire(resolve(root, 'apps/desktop/package.json'))
const shared = desktopRequire('@fileflow/i18n')
const i18next = desktopRequire('i18next')

test('built localization resources equal both source JSON files', () => {
  assert.deepEqual([...shared.SUPPORTED_LANGUAGES].sort(), ['en-US', 'zh-CN'])
  assert.deepEqual(Object.keys(shared.resources).sort(), ['en-US', 'zh-CN'])
  for (const language of shared.SUPPORTED_LANGUAGES) {
    const source = JSON.parse(readFileSync(resolve(root, 'packages/i18n/src/locales', `${language}.json`), 'utf8'))
    assert.deepEqual(shared.resources[language], source, `Stale @fileflow/i18n build: ${language}`)
    assert.deepEqual([...shared.NAMESPACES].sort(), Object.keys(source).sort())
  }
})

test('real i18next loads namespaces and switches both languages without overlays', async () => {
  const instance = i18next.createInstance()
  await instance.init({
    resources: structuredClone(shared.resources),
    lng: shared.DEFAULT_LANGUAGE,
    fallbackLng: shared.DEFAULT_LANGUAGE,
    supportedLngs: [...shared.SUPPORTED_LANGUAGES],
    load: 'currentOnly',
    ns: shared.NAMESPACES,
    defaultNS: shared.DEFAULT_NAMESPACE,
    interpolation: { escapeValue: false }
  })
  for (const language of shared.SUPPORTED_LANGUAGES) {
    await instance.changeLanguage(language)
    assert.equal(instance.resolvedLanguage, language)
    for (const namespace of shared.NAMESPACES) {
      assert.ok(instance.hasResourceBundle(language, namespace), `${language}:${namespace}`)
      for (const [key, value] of Object.entries(shared.resources[language][namespace])) {
        if (!value.includes('{{') && !/_(one|other)$/.test(key)) {
          assert.equal(instance.t(`${namespace}:${key}`), value, `${language}:${namespace}:${key}`)
        }
      }
    }
    for (const count of [1, 2]) {
      for (const key of ['pageEntries', 'skippedEntries', 'totalMatches']) {
        const suffix = language === 'en-US' && count === 1 ? '_one' : '_other'
        const expected = shared.resources[language].files[key + suffix].replace('{{count}}', String(count))
        assert.equal(instance.t(`files:${key}`, { count }), expected)
      }
    }
    assert.equal(instance.t('files:durationMinutesSeconds', { minutes: '6', seconds: '43' }), language === 'zh-CN' ? '6 分 43 秒' : '6m 43s')
  }
})
