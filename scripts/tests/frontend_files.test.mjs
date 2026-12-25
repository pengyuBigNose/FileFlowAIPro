import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultCatalogFilters, normalizeExtension, validExtension, validSizeRange, changeFilters, changePage, buildCatalogRequest, matchesCatalogRequest, matchesCatalogPage, executeCatalogRequest, scanPollDelay, scanEntriesPerSecond, SEARCH_DEBOUNCE_MS } from '../../apps/desktop/src/renderer/src/features/files/catalog_view_model.ts'
import { initialCatalogFilters } from '../../apps/desktop/src/renderer/src/shared/design/analysis_model.ts'

const summary = { workspaceId: 'workspace-a', taskId: 'task-a', coverage: 'partial' }
const make = (filters = {}, revision = 0) => buildCatalogRequest(summary, 7, { ...defaultCatalogFilters(), ...filters }, revision)
const entry = (n, fields = {}) => ({ workspaceId: summary.workspaceId, relativePath: `file-${n}`, kind: 'file', category: 'image', ...fields })
const makePage = (request, total = 2) => {
  const { query, coverage } = request
  const size = Math.min(query.limit, Math.max(0, total - query.offset))
  return { workspaceId: query.workspaceId, taskId: query.taskId, coverage, offset: query.offset, limit: query.limit, total, nextOffset: query.offset + size < total ? query.offset + size : null, entries: Array.from({ length: size }, (_, n) => entry(query.offset + n)) }
}

test('FE01: bounded default page and debounce policy', () => {
  const defaults = defaultCatalogFilters()
  assert.equal(defaults.limit, 50)
  assert.equal(defaults.offset, 0)
  assert.equal(SEARCH_DEBOUNCE_MS, 300)
  assert.notEqual(defaults, defaultCatalogFilters())
  assert.deepEqual(make().query, { workspaceId: summary.workspaceId, taskId: summary.taskId, search: '', extension: undefined, kind: undefined, category: undefined, minSize: undefined, maxSize: undefined, sortBy: 'name', sortDirection: 'asc', directoriesFirst: true, offset: 0, limit: 50 })
})
test('FE02: extension normalization is precise and rejects path input', () => {
  assert.equal(normalizeExtension(' .PDF '), 'pdf')
  for (const v of ['pdf', '.PDF', '', '   ']) assert.equal(validExtension(v), true)
  for (const v of ['.', '../pdf', 'a/b', 'a\\b', 'a:b', 'a.b', 'a\0b', 'a'.repeat(256)]) assert.equal(validExtension(v), false)
  assert.equal(make({ extension: ' .PDF ' }).query.extension, 'pdf')
  assert.equal(make({ extension: '../pdf' }), null)
})
test('FE03: numeric filters reject unsafe, fractional or inverted values', () => {
  for (const [a,b] of [[null,null],[0,0],[0,100],[Number.MAX_SAFE_INTEGER,null]]) assert.ok(validSizeRange(a,b))
  for (const [a,b] of [[-1,null],[1.5,null],[NaN,null],[null,Infinity],[100,99],[Number.MAX_SAFE_INTEGER+1,null]]) assert.equal(validSizeRange(a,b),false)
  assert.equal(make({ minSize: 2, maxSize: 1 }), null)
})
test('FE04: any filter change resets the offset without mutating prior state', () => {
  const previous = { ...defaultCatalogFilters(), offset: 500 }
  for (const update of [{search:'test'},{extension:'pdf'},{category:'image'},{minSize:10},{sortBy:'size'},{directoriesFirst:false}]) {
    const next = changeFilters(previous,update)
    assert.equal(next.offset,0)
    for (const [k,v] of Object.entries(update)) assert.equal(next[k],v)
  }
  assert.equal(previous.offset,500)
})
test('FE05: jump, last page, resize and empty pagination', () => {
  const previous = defaultCatalogFilters()
  assert.equal(changePage(previous,3,50,120).offset,100)
  assert.equal(changePage(previous,999,50,120).offset,100)
  assert.equal(changePage(previous,1,50,0).offset,0)
  assert.deepEqual(changePage({...previous,offset:100},3,200,120),{...previous,offset:0,limit:200})
  assert.equal(changePage(previous,1,201,120),previous)
  assert.equal(changePage(previous,NaN,50,120),previous)
})
test('FE06: chart intents still initialize category or largest-file sorting', () => {
  const largest = initialCatalogFilters({mode:'largest'})
  const image = initialCatalogFilters({mode:'category',category:'image'})
  assert.equal(make(largest).query.kind,'file')
  assert.equal(make(largest).query.sortDirection,'desc')
  assert.equal(make(largest).query.directoriesFirst,false)
  assert.equal(make(image).query.category,'image')
})
test('FE07: invalid page sizes, offsets and text lengths are rejected', () => {
  for (const filter of [{limit:201},{offset:-1},{offset:1},{offset:NaN},{search:'x'.repeat(257)}]) assert.equal(make(filter),null)
})
test('FE08: identity includes generation, task, workspace, coverage and revision', () => {
  const req = make()
  assert.ok(matchesCatalogRequest(req,7,summary))
  assert.equal(matchesCatalogRequest(req,8,summary),false)
  for (const wrong of [{taskId:'other'},{workspaceId:'other'},{coverage:'complete'}]) assert.equal(matchesCatalogRequest(req,7,{...summary,...wrong}),false)
  assert.equal(matchesCatalogRequest(req,7,null),false)
  assert.notEqual(JSON.stringify(req),JSON.stringify(make({},1)))
})
test('FE09: exact empty, full and last pages are accepted', () => {
  for (const [offset,total] of [[0,0],[0,100],[50,51],[100,100],[50,49]]) {
    const req=make({offset})
    assert.ok(matchesCatalogPage(makePage(req,total),req))
  }
})
test('FE10: wrong version, coverage, page shape and entry identity are rejected', () => {
  const req=make({category:'image'})
  const page=makePage(req,52)
  for (const wrong of [{taskId:'other'},{workspaceId:'other'},{coverage:'complete'},{offset:50},{limit:25},{total:-1},{nextOffset:49},{entries:[]},{entries:[...page.entries.slice(1),entry(51,{workspaceId:'other'})]},{entries:[...page.entries.slice(1),entry(51,{category:'data'})]},{entries:[...page.entries.slice(1),page.entries[1]]}]) assert.equal(matchesCatalogPage({...page,...wrong},req),false)
})
test('FE11: stale requests are never sent, late responses are discarded', async () => {
  const req=make();let invoked=0;let active=false
  assert.equal(await executeCatalogRequest(req,async()=>{invoked++;return {success:true,data:makePage(req)}},()=>active),null)
  assert.equal(invoked,0)
  active=true
  let resolve
  const pending=executeCatalogRequest(req,()=>new Promise(r=>{resolve=r}),()=>active)
  active=false
  resolve({success:true,data:makePage(req)})
  assert.equal(await pending,null)
})
test('FE12: valid responses survive, mismatches return conflict', async () => {
  const req=make(), data=makePage(req)
  assert.deepEqual(await executeCatalogRequest(req,async()=>({success:true,data}),()=>true),{success:true,data})
  const bad=await executeCatalogRequest(req,async()=>({success:true,data:{...data,taskId:'old'}}),()=>true)
  assert.equal(bad.success,false); assert.equal(bad.error.code,'CONFLICT')
})
test('FE13: IPC failure and rejected promise are handled, stale errors discarded', async () => {
  const req=make(), error={success:false,error:{code:'PERMISSION_DENIED',message:'denied'}}
  assert.deepEqual(await executeCatalogRequest(req,async()=>error,()=>true),error)
  assert.equal((await executeCatalogRequest(req,async()=>{throw Error('broken')},()=>true)).error.code,'INTERNAL_ERROR')
  let active=true
  assert.equal(await executeCatalogRequest(req,async()=>{active=false;throw Error('stale')},()=>active),null)
})
test('FE14: polling cadence distinguishes active and terminal scans', () => {
  for (const status of ['running','cancelling']) assert.equal(scanPollDelay(status),500)
  for (const status of [undefined,'completed','failed','cancelled']) assert.equal(scanPollDelay(status),2500)
})
test('FE15: enumeration rate is based on actual counters, not an ETA', () => {
  assert.equal(scanEntriesPerSecond(45312,403500),45312/403.5)
  assert.equal(scanEntriesPerSecond(0,1000),0)
  for (const pair of [[10,0],[10,999],[-1,1000],[10,Infinity]]) assert.equal(scanEntriesPerSecond(...pair),null)
})
