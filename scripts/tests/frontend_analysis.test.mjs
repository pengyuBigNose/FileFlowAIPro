import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { categoryMetrics, createCatalogIntent, resolveCatalogIntent, initialCatalogFilters, largestFilesQuery, matchesAnalysisPage, getElapsedParts } from '../../apps/desktop/src/renderer/src/shared/design/analysis_model.ts'
const root = fileURLToPath(new URL('../../apps/desktop/src/renderer/src/', import.meta.url))
const statistics = { totalFiles: 4, totalDirectories: 1, totalEntries: 5, hiddenEntries: 0, totalBytes: '90071992547409930', categories: [
  { category: 'image', count: 3, totalBytes: '90071992547409929' },
  { category: 'document', count: 1, totalBytes: '1' },
  { category: 'audio', count: 0, totalBytes: '0' }
] }
const summary = { workspaceId: 'workspace-a', taskId: 'task-a', coverage: 'partial', includeHidden: false, scannedAt: '2026-12-13T01:00:00.000Z', statistics }
const files = ['document','image','audio','video','archive','spreadsheet','presentation','code','data','executable','other','directory']
const statuses = ['idle','running','cancelling','completed','cancelled','failed']
const errors = ['INVALID_ARGUMENT','PERMISSION_DENIED','NOT_FOUND','ALREADY_EXISTS','CONFLICT','CANCELLED','INTERNAL_ERROR']

const locales = Object.fromEntries(['en-US', 'zh-CN'].map((lang) => [lang, JSON.parse(readFileSync(new URL(`../../packages/i18n/src/locales/${lang}.json`, import.meta.url), 'utf8'))]))
test('FA01: shared resources include every category, status and coverage', () => {
  const keys = [...files.map((c) => `category_${c}`), ...statuses.map((s) => `status_${s}`), 'coverage_complete','coverage_partial','partialWarning','examinedEntries','scanIssues','elapsed']
  for (const [lang, resource] of Object.entries(locales)) for (const key of keys) assert.ok(resource.files[key] && resource.files[key] !== key, `${lang}:${key}`)
})
test('FA02: renderer initializes from the shared package without overlays', () => {
  const code = readFileSync(join(root, 'i18n/index.ts'), 'utf8')
  assert.match(code, /from '@fileflow\/i18n'/)
  assert.match(code, /ns: NAMESPACES/)
  assert.doesNotMatch(code, /addResourceBundle|discovery_locale/)
  function check(dir) {
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
      const p = join(dir, entry.name)
      if (entry.isDirectory()) check(p)
      else if (/\.tsx?$/.test(entry.name)) assert.doesNotMatch(readFileSync(p,'utf8'), /getShellCopy|getAnalysisCopy|missingDiscoveryLabels|missingErrorLabels|from ['"][^'"]*(?:discovery_locale|shell_copy|analysis_copy)['"]/)
    }
  }
  check(root)
})
test('FA03: explicit plural and duration interpolation keys match across languages', () => {
  const placeholders = (text) => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort()
  for (const ns of Object.keys(locales['en-US'])) for (const [key, value] of Object.entries(locales['en-US'][ns])) assert.deepEqual(placeholders(value), placeholders(locales['zh-CN'][ns][key]), `${ns}:${key}`)
  for (const key of ['pageEntries','totalMatches','skippedEntries']) for (const suffix of ['','_one','_other']) for (const resource of Object.values(locales)) assert.deepEqual(placeholders(resource.files[key+suffix]), ['count'])
  assert.deepEqual(placeholders(locales['en-US'].files.durationMinutesSeconds), ['minutes','seconds'])
})
test('FA04: static file labels and explicitly namespaced renderer labels exist', () => {
  const dir = join(root, 'features/files')
  const paths = ['FilesPage.tsx', ...readdirSync(join(dir,'components')).filter((name) => name.endsWith('.tsx')).map((name) => `components/${name}`)]
  for (const path of paths) {
    const code = readFileSync(join(dir,path),'utf8')
    for (const match of code.matchAll(/\bt\('([a-zA-Z][a-zA-Z_0-9]*)'/g)) for (const resource of Object.values(locales)) assert.ok(resource.files[match[1]], `${path}: ${match[1]}`)
  }
  function check(dir) {
    for (const entry of readdirSync(dir, {withFileTypes:true})) {
      const p = join(dir,entry.name)
      if (entry.isDirectory()) check(p)
      else if (/\.tsx?$/.test(entry.name)) for (const match of readFileSync(p,'utf8').matchAll(/\bt\('([a-z]+):([a-zA-Z_0-9]+)'/g)) for (const resource of Object.values(locales)) assert.ok(resource[match[1]]?.[match[2]], `${p}: ${match[1]}:${match[2]}`)
    }
  }
  check(root)
})
test('FA05: error labels and analysis labels are present in the shared resources', () => {
  for (const resource of Object.values(locales)) {
    for (const key of errors) assert.ok(resource.errors[key])
    for (const key of ['countTitle','sizeTitle','largest','viewAll','logicalNotice','noIndex']) assert.ok(resource.dashboard[key])
    for (const key of ['allFiles','issuesByType','noIssues','scanControls','unknownPartial']) assert.ok(resource.files[key])
  }
})
test('FA06: chart excludes empty categories, retains exact byte strings, and orders counts', () => {
  const rows = categoryMetrics(statistics)
  assert.deepEqual(rows.map((r) => r.category), ['image','document'])
  assert.equal(rows[0].countPercent,75)
  assert.equal(rows[0].totalBytes,'90071992547409929')
  assert.equal(rows[1].totalBytes,'1')
  assert.notEqual(rows[0].color,rows[1].color)
})
test('FA07: chart handles empty and all-zero-size indexes', () => {
  assert.deepEqual(categoryMetrics({...statistics,totalFiles:0,totalBytes:'0',categories:[]}),[])
  const rows = categoryMetrics({...statistics,totalFiles:1,totalBytes:'0',categories:[{category:'document',count:1,totalBytes:'0'}]})
  assert.equal(rows[0].countPercent,100)
  assert.equal(rows[0].bytePercent,0)
})
test('FA08: byte percentages do not convert total byte counts to Number before division', () => {
  const rows = categoryMetrics({...statistics,totalBytes:'20000000000000000000000000000000',categories:[{category:'image',count:3,totalBytes:'15000000000000000000000000000000'},{category:'document',count:1,totalBytes:'5000000000000000000000000000000'}]})
  assert.deepEqual(rows.map((r)=>r.bytePercent),[75,25])
})
test('FA09: category drill-down retains workspace/task/generation', () => {
  const intent = createCatalogIntent(summary,12,{mode:'category',category:'image'})
  assert.equal(resolveCatalogIntent(intent,12,summary),intent)
  assert.deepEqual(initialCatalogFilters(intent),{category:'image',sortBy:'name',sortDirection:'asc',directoriesFirst:true})
})
test('FA10: stale task, workspace and authorization generation reject intents', () => {
  const intent = createCatalogIntent(summary,12,{mode:'largest'})
  assert.equal(resolveCatalogIntent(intent,13,summary),null)
  assert.equal(resolveCatalogIntent(intent,12,{...summary,taskId:'task-b'}),null)
  assert.equal(resolveCatalogIntent(intent,12,{...summary,workspaceId:'workspace-b'}),null)
  assert.equal(resolveCatalogIntent(intent,12,null),null)
  assert.equal(resolveCatalogIntent(null,12,summary),null)
})
test('FA11: largest intent uses visible files-only filter and descending size', () => {
  const intent = createCatalogIntent(summary,12,{mode:'largest'})
  assert.deepEqual(initialCatalogFilters(intent),{category:'files',sortBy:'size',sortDirection:'desc',directoriesFirst:false})
  assert.deepEqual(initialCatalogFilters(null),{category:'all',sortBy:'name',sortDirection:'asc',directoriesFirst:true})
})
test('FA12: ranking is a bounded protocol-shaped query for regular files only', () => {
  assert.deepEqual(largestFilesQuery(summary),{workspaceId:'workspace-a',taskId:'task-a',kind:'file',sortBy:'size',sortDirection:'desc',directoriesFirst:false,offset:0,limit:8})
})
test('FA13: ranking rejects wrong version, coverage, scope, or directory response', () => {
  const page = { workspaceId:summary.workspaceId,taskId:summary.taskId,coverage:summary.coverage,offset:0,limit:8,entries:[{workspaceId:summary.workspaceId,kind:'file'}] }
  assert.ok(matchesAnalysisPage(page,summary))
  for (const wrong of [{taskId:'other'},{workspaceId:'other'},{coverage:'complete'},{offset:8},{limit:100},{entries:[{workspaceId:'other',kind:'file'}]},{entries:[{workspaceId:summary.workspaceId,kind:'directory'}]}]) assert.equal(matchesAnalysisPage({...page,...wrong},summary),false)
})
test('FA14: duration model returns numeric parts without embedded translations', () => {
  assert.deepEqual(getElapsedParts(403500), {kind:'minutes', minutes:6, seconds:43})
  assert.deepEqual(getElapsedParts(2500), {kind:'seconds',seconds:2.5})
  assert.deepEqual(getElapsedParts(60000), {kind:'minutes',minutes:1,seconds:0})
})
