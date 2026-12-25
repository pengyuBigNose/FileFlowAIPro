import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getDesignPalette, getCssTokens } from '../../apps/desktop/src/renderer/src/shared/design/theme.ts'
import { selectDashboardSummary } from '../../apps/desktop/src/renderer/src/shared/design/dashboard_model.ts'

const scope = { workspaceId: 'workspace-a', generation: 1 }
const scan = { workspaceId: scope.workspaceId, taskId: 'task-a', status: 'completed', coverage: 'complete' }
const summary = { workspaceId: scope.workspaceId, taskId: 'task-a', coverage: 'complete', statistics: { totalFiles: 0 } }
const pick = (overrides = {}) => {
  const input = { status: 'authorized', id: scope.workspaceId, busy: null, scope, scan, summary, ...overrides }
  return selectDashboardSummary(input.status, input.id, input.busy, input.scope, input.scan, input.summary)
}

test('FF01: authorized completed index including zero files is visible', () => {
  assert.equal(pick(), summary)
})
test('FF02: empty, pending and unavailable workspaces do not expose summary', () => {
  for (const status of ['empty', 'pending', 'unavailable']) assert.equal(pick({ status }), null)
  assert.equal(pick({ id: null }), null)
})
test('FF03: selection and close hide previous index', () => {
  for (const busy of ['select', 'close']) assert.equal(pick({ busy }), null)
})
test('FF04: scope must be current and present', () => {
  assert.equal(pick({ scope: null }), null)
  assert.equal(pick({ scope: { workspaceId: 'workspace-b' } }), null)
})
test('FF05: running, cancelling, failed or cancelled scans cannot expose prior summary', () => {
  for (const status of ['running', 'cancelling', 'failed', 'cancelled']) assert.equal(pick({ scan: { ...scan, status } }), null)
  assert.equal(pick({ scan: null }), null)
})
test('FF06: stale task or cross-workspace responses are rejected', () => {
  assert.equal(pick({ summary: { ...summary, taskId: 'old-task' } }), null)
  assert.equal(pick({ summary: { ...summary, workspaceId: 'workspace-b' } }), null)
  assert.equal(pick({ scan: { ...scan, workspaceId: 'workspace-b' } }), null)
  assert.equal(pick({ summary: null }), null)
})
test('FF07: valid partial is visible without changing its coverage', () => {
  const partial = { ...summary, coverage: 'partial' }
  assert.equal(pick({ scan: { ...scan, coverage: 'partial' }, summary: partial }), partial)
  assert.equal(pick({ summary: partial }), null)
})
test('FF08: shared bilingual resources have identical keys and nonempty labels', () => {
  const read = (locale) => JSON.parse(readFileSync(new URL(`../../packages/i18n/src/locales/${locale}.json`, import.meta.url), 'utf8'))
  const en = read('en-US'), zh = read('zh-CN')
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  for (const ns of Object.keys(en)) {
    assert.deepEqual(Object.keys(en[ns]).sort(), Object.keys(zh[ns]).sort(), ns)
    for (const key of Object.keys(en[ns])) for (const labels of [en, zh]) {
      assert.equal(typeof labels[ns][key], 'string')
      assert.ok(labels[ns][key].trim() && labels[ns][key] !== `${ns}:${key}`, `${ns}:${key}`)
    }
  }
  for (const key of ['expand', 'collapse', 'workspaceGroup', 'toolsGroup', 'settingsGroup']) assert.ok(en.navigation[key] && zh.navigation[key])
})
test('FF09: static CSS fallbacks match both runtime palettes', () => {
  const css = readFileSync(new URL('../../apps/desktop/src/renderer/src/styles/global.css', import.meta.url), 'utf8')
  const light = css.match(/:root\s*\{([^}]+)\}/)?.[1]
  const dark = css.match(/:root\[data-theme='dark'\]\s*\{([^}]+)\}/)?.[1]
  assert.ok(light && dark)
  for (const [mode, block] of [['light', light], ['dark', dark]]) {
    for (const [key, value] of Object.entries(getCssTokens(mode))) assert.ok(block.includes(`${key}: ${value};`), `${mode} ${key}`)
  }
})
function luminance(hex) {
  const [r,g,b] = hex.slice(1).match(/.{2}/g).map(x => parseInt(x,16)/255).map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4)
  return .2126*r + .7152*g + .0722*b
}
function contrast(a,b) {
  const values = [luminance(a),luminance(b)].sort((a,b)=>b-a)
  return (values[0]+.05)/(values[1]+.05)
}
test('FF10: primary and secondary shell text has >= 4.5:1 contrast', () => {
  for (const mode of ['light','dark']) {
    const p = getDesignPalette(mode)
    for (const bg of [p.background,p.surface,p.selected]) {
      for (const fg of [p.text,p.textSecondary,p.primary]) assert.ok(contrast(fg,bg)>=4.5, `${mode} ${fg} on ${bg}: ${contrast(fg,bg)}`)
    }
    assert.ok(contrast(p.primary,mode==='dark'?p.background:p.surface)>=4.5)
  }
})
