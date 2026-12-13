import assert from 'node:assert/strict'
import { test } from 'vitest'
import { symlink } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DirectoryScanner, PathGuard, ResourceBudget, runWithResourceBudget,
  type ScanPolicy
} from '@fileflow/core'
import { createScanPolicy, createScanProfile, SCAN_PROFILES } from '../dist/discovery/scan_policy.js'
import { createScanFixture, type ScanFixture } from './scan_fixture'

async function withFixture(body: (fixture: ScanFixture) => Promise<void>): Promise<void> {
  const fixture = await createScanFixture()
  try { await body(fixture) } finally { await fixture.cleanup() }
}

function scan(fixture: ScanFixture, policy: Partial<ScanPolicy>, guard = fixture.guard) {
  return new DirectoryScanner(guard, policy).scan(
    { workspaceId: fixture.workspace.id, includeHidden: false },
    fixture.manager.getAuthorization(fixture.workspace.id)
  )
}

test('preserves standard defaults and resolves immutable presets', () => {
  assert.deepEqual(createScanProfile('standard'), createScanPolicy())
  for (const [name, entries] of [['quick', 10_000], ['standard', 50_000], ['large', 100_000]] as const) {
    const policy = createScanProfile(name)
    assert.equal(policy.maxEntries, entries)
    assert.equal(policy.maxCatalogEntries, entries)
    assert.equal(policy.directoryConcurrency, 1)
    assert.equal(policy.concurrency, 4)
    assert.equal(policy.maxDepth, 32)
    assert.ok(Object.isFrozen(policy))
    assert.ok(Object.isFrozen(SCAN_PROFILES[name]))
  }
  assert.equal(createScanProfile('large').maxPendingDirectories, 50_000)
  assert.ok(Object.isFrozen(SCAN_PROFILES))
})

test('accepts 100000 enumerated entries but rejects invalid capacities', () => {
  assert.equal(createScanPolicy({ maxEntries: 100_000 }).maxCatalogEntries, 100_000)
  for (const v of [0, -1, 1.2, NaN, Infinity, 100_001]) {
    assert.throws(() => createScanPolicy({ maxEntries: v }), { code: 'INVALID_ARGUMENT' })
    assert.throws(() => createScanPolicy({ maxCatalogEntries: v }), { code: 'INVALID_ARGUMENT' })
  }
  assert.throws(() => createScanPolicy({ maxPendingDirectories: 50_001 }), { code: 'INVALID_ARGUMENT' })
  assert.throws(() => createScanPolicy({ concurrency: 4, directoryConcurrency: 5 }), { code: 'INVALID_ARGUMENT' })
  assert.throws(() => createScanProfile('extended' as 'large'), { code: 'INVALID_ARGUMENT' })
})

test('presets accept explicit host overrides and snapshot exclusion rules', () => {
  const rules = [{ kind: 'directory-name' as const, value: 'cache' }]
  const policy = createScanProfile('large', { maxCatalogEntries: 25_000, directoryConcurrency: 4, exclusions: rules })
  rules[0]!.value = 'changed'
  assert.equal(policy.maxEntries, 100_000)
  assert.equal(policy.maxCatalogEntries, 25_000)
  assert.equal(policy.directoryConcurrency, 4)
  assert.deepEqual(policy.exclusions, [{ kind: 'directory-name', value: 'cache' }])
})

test('large preset produces the same complete result on a small workspace', async () => {
  await withFixture(async (fixture) => {
    const standard = await scan(fixture, {})
    const large = await scan(fixture, createScanProfile('large'))
    assert.deepEqual(large.entries, standard.entries)
    assert.equal(large.coverage, 'complete')
    assert.equal(large.capacity?.maxEntries, 100_000)
    assert.deepEqual(large.capacity?.reasons, [])
    assert.equal(large.capacity?.retainedEntries, 7)
  })
})

for (const mode of ['strict', 'discovery-metadata', 'directory-context'] as const) {
  test(`catalog capacity is global and exact-limit completion is correct in ${mode}`, async () => {
    await withFixture(async (fixture) => {
      const guard = new PathGuard(fixture.manager, [], mode)
      for (const directoryConcurrency of [1, 2]) {
        for (const maxCatalogEntries of [1, 3, 6, 7, 8]) {
          const outcome = await scan(fixture, { maxEntries: 100, maxCatalogEntries, directoryConcurrency }, guard)
          assert.equal(outcome.entries.length, Math.min(maxCatalogEntries, 7))
          assert.equal(outcome.entries.length, outcome.progress.files + outcome.progress.directories)
          assert.equal(outcome.progress.entryLimitReached, false)
          assert.equal(outcome.capacity?.catalogLimitReached, maxCatalogEntries < 7)
          assert.equal(outcome.coverage, maxCatalogEntries < 7 ? 'partial' : 'complete')
          assert.deepEqual(outcome.capacity?.reasons, maxCatalogEntries < 7 ? ['catalog-limit'] : [])
          assert.equal(outcome.capacity?.retainedEntries, outcome.entries.length)
          assert.ok((outcome.capacity?.peakPendingDirectories ?? Infinity) <= 50_000)
          assert.equal(new Set(outcome.entries.map(e => e.relativePath)).size, outcome.entries.length)
        }
      }
    })
  })
}

test('enumeration limit remains distinct from catalog limit', async () => {
  await withFixture(async (fixture) => {
    const outcome = await scan(fixture, { maxEntries: 1, maxCatalogEntries: 100 })
    assert.equal(outcome.progress.examinedEntries, 1)
    assert.equal(outcome.progress.entryLimitReached, true)
    assert.equal(outcome.capacity?.catalogLimitReached, false)
    assert.deepEqual(outcome.capacity?.reasons, ['entry-limit'])
  })
})

test('exclusions and depth limits retain separate coverage reasons', async () => {
  await withFixture(async (fixture) => {
    const outcome = await scan(fixture, { maxDepth: 1, exclusions: [{ kind: 'directory-name', value: 'data' }] })
    assert.equal(outcome.coverage, 'partial')
    assert.deepEqual(outcome.capacity?.reasons, ['depth-limit', 'exclusions'])
    assert.equal(outcome.exclusions?.skippedDirectories, 1)
    assert.equal(outcome.capacity?.catalogLimitReached, false)
  })
})

test('visible symbolic links still report filesystem issues', async () => {
  await withFixture(async (fixture) => {
    await symlink(fixture.outsideRoot, join(fixture.workspaceRoot, 'external-link'), process.platform === 'win32' ? 'junction' : 'dir')
    const outcome = await scan(fixture, createScanProfile('large'))
    assert.equal(outcome.coverage, 'partial')
    assert.deepEqual(outcome.capacity?.reasons, ['filesystem-issues'])
    assert.ok(outcome.progress.issues.some(issue => issue.code === 'PERMISSION_DENIED'))
  })
})

test('catalog truncation drains all managed resources', async () => {
  await withFixture(async (fixture) => {
    const budget = new ResourceBudget({ ioConcurrency: 2, traversalHandles: 2, validationHandles: 1 })
    const guard = new PathGuard(fixture.manager, [], 'directory-context')
    const outcome = await runWithResourceBudget(budget, () => scan(fixture, { maxCatalogEntries: 4, directoryConcurrency: 4 }, guard))
    assert.equal(outcome.coverage, 'partial')
    assert.equal(outcome.entries.length, 4)
    const metrics = budget.getMetrics()
    assert.equal(metrics.healthy, true)
    assert.equal(metrics.closeFailures, 0)
    for (const pool of [metrics.io, metrics.traversal, metrics.validation, metrics.cleanup]) {
      assert.ok(pool.acquired > 0)
      assert.equal(pool.active, 0)
      assert.equal(pool.waiting, 0)
      assert.equal(pool.acquired, pool.released)
      assert.ok(pool.peakActive <= pool.capacity)
    }
  })
})

test('frontier overflow still rejects rather than silently dropping directories', async () => {
  await withFixture(async (fixture) => {
    const budget = new ResourceBudget({ ioConcurrency: 2, traversalHandles: 1, validationHandles: 1 })
    await runWithResourceBudget(budget, async () => {
      await assert.rejects(scan(fixture, { maxPendingDirectories: 1, directoryConcurrency: 2 }), { code: 'CONFLICT' })
    })
    const metrics = budget.getMetrics()
    for (const pool of [metrics.io, metrics.traversal, metrics.validation, metrics.cleanup]) {
      assert.equal(pool.active, 0)
      assert.equal(pool.waiting, 0)
      assert.equal(pool.acquired, pool.released)
    }
  })
})
