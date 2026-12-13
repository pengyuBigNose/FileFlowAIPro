import assert from 'node:assert/strict'
import { test } from 'vitest'
import { mkdir, writeFile, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { DirectoryScanner, PathGuard, type ScanPolicy } from '@fileflow/core'
import { createScanPolicy } from '../dist/discovery/scan_policy.js'
import { createScanExclusionMatcher, normalizeScanExclusions } from '../dist/discovery/scan_exclusion.js'
import { createScanFixture, type ScanFixture } from './scan_fixture'

async function withFixture(body: (fixture: ScanFixture) => Promise<void>): Promise<void> {
  const fixture = await createScanFixture()
  try { await body(fixture) } finally { await fixture.cleanup() }
}

function scan(fixture: ScanFixture, policy: Partial<ScanPolicy>, guard = fixture.guard, includeHidden = false) {
  return new DirectoryScanner(guard, policy).scan(
    { workspaceId: fixture.workspace.id, includeHidden },
    fixture.manager.getAuthorization(fixture.workspace.id)
  )
}

test('validates rules and freezes a detached canonical snapshot', () => {
  const rules = [{ kind: 'relative-path' as const, value: 'papers\\2026' }]
  const policy = createScanPolicy({ exclusions: rules })
  rules[0]!.value = 'data'
  assert.deepEqual(policy.exclusions, [{ kind: 'relative-path', value: 'papers/2026' }])
  assert.ok(Object.isFrozen(policy.exclusions))
  assert.ok(Object.isFrozen(policy.exclusions![0]))
  assert.equal(normalizeScanExclusions([{ kind: 'directory-name', value: 'data' }, { kind: 'directory-name', value: 'data' }]).length, 1)
})

test('rejects absolute, root, traversal, glob and malformed rules', () => {
  for (const value of ['.', '..', 'a/../b', '/tmp', 'C:\\temp', 'C:temp', '\\\\server\\share', 'a//b', 'a/*', 'a?', 'CON', 'a/', 'a\0b']) {
    assert.throws(() => normalizeScanExclusions([{ kind: 'relative-path', value }]), { code: 'INVALID_ARGUMENT' })
  }
  for (const value of [null, {}, [null], [{ kind: 'unknown', value: 'a' }], [{ kind: 'directory-name', value: 'a/b' }], [{ kind: 'relative-path', value: 5 }], Array.from({ length: 257 }, () => ({ kind: 'directory-name', value: 'a' }))]) {
    assert.throws(() => normalizeScanExclusions(value), { code: 'INVALID_ARGUMENT' })
  }
})

test('matches exact path and directory name without prefix or case folding', () => {
  const matches = createScanExclusionMatcher([{ kind: 'directory-name', value: 'cache' }, { kind: 'relative-path', value: 'papers/report.txt' }])
  assert.equal(matches('a/cache', 'directory'), true)
  assert.equal(matches('a/cache', 'file'), false)
  assert.equal(matches('a/Cache', 'directory'), false)
  assert.equal(matches('a/cache2', 'directory'), false)
  assert.equal(matches('papers/report.txt', 'file'), true)
  assert.equal(matches('other/report.txt', 'file'), false)
})

test('keeps default scan behavior with no rules', async () => {
  await withFixture(async (fixture) => {
    const result = await scan(fixture, {})
    assert.equal(result.coverage, 'complete')
    assert.equal(result.progress.examinedEntries, 9)
    assert.equal(result.exclusions, undefined)
  })
})

for (const mode of ['strict', 'discovery-metadata', 'directory-context'] as const) {
  test(`prunes directories and exact files in ${mode}, serial and concurrent`, async () => {
    await withFixture(async (fixture) => {
      const guard = new PathGuard(fixture.manager, [], mode)
      for (const directoryConcurrency of [1, 2]) {
        const result = await scan(fixture, {
          directoryConcurrency,
          exclusions: [{ kind: 'directory-name', value: '2026' }, { kind: 'relative-path', value: 'data/result.csv' }]
        }, guard)
        assert.equal(result.coverage, 'partial')
        assert.deepEqual(result.exclusions, { skippedFiles: 1, skippedDirectories: 1 })
        assert.deepEqual(result.entries.map(e => e.relativePath).sort(), ['data', 'main.py', 'papers', 'papers/report.txt'])
        assert.equal(result.progress.examinedEntries, 8)
        assert.equal(result.progress.scannedDirectories, 3)
        assert.deepEqual(result.progress.issues, [])
      }
    })
  })
}

test('prunes before child metadata and preserves ordinary directory access', async () => {
  await withFixture(async (fixture) => {
    await mkdir(join(fixture.workspaceRoot, 'papers', 'cache'))
    await writeFile(join(fixture.workspaceRoot, 'papers', 'cache', 'one.txt'), 'ignored')
    const guard = fixture.guard
    const original = guard.check.bind(guard)
    const paths: string[] = []
    guard.check = async (...args: Parameters<PathGuard['check']>) => {
      paths.push(args[1])
      return original(...args)
    }
    const result = await scan(fixture, { exclusions: [{ kind: 'directory-name', value: 'cache' }] }, guard)
    assert.equal(result.exclusions?.skippedDirectories, 1)
    assert.ok(!paths.some(p => p.includes('papers/cache')))
    assert.equal((await guard.check(fixture.workspace.id, 'papers/cache/one.txt', 'read-file')).exists, true)
  })
})

test('nonmatching rules do not turn a complete scan into partial', async () => {
  await withFixture(async (fixture) => {
    const result = await scan(fixture, { exclusions: [{ kind: 'directory-name', value: 'not-present' }] })
    assert.equal(result.coverage, 'complete')
    assert.deepEqual(result.exclusions, { skippedFiles: 0, skippedDirectories: 0 })
  })
})

test('preserves hidden filtering precedence and the global entry budget', async () => {
  await withFixture(async (fixture) => {
    const rules = [{ kind: 'directory-name' as const, value: '.cache' }]
    const hidden = await scan(fixture, { exclusions: rules })
    assert.equal(hidden.progress.hiddenSkipped, 2)
    assert.equal(hidden.exclusions?.skippedDirectories, 0)
    const included = await scan(fixture, { exclusions: rules }, fixture.guard, true)
    assert.equal(included.exclusions?.skippedDirectories, 1)
    assert.equal(included.progress.hiddenSkipped, 0)
    const rootOnly = await scan(fixture, { maxEntries: 5, directoryConcurrency: 2, exclusions: [{ kind: 'directory-name', value: 'data' }, { kind: 'directory-name', value: 'papers' }] })
    assert.equal(rootOnly.progress.examinedEntries, 5)
    assert.equal(rootOnly.progress.entryLimitReached, false)
    assert.equal(rootOnly.exclusions?.skippedDirectories, 2)
    assert.equal(rootOnly.coverage, 'partial')
  })
})

test('does not convert visible symbolic links into ordinary exclusions', async () => {
  await withFixture(async (fixture) => {
    await symlink(fixture.outsideRoot, join(fixture.workspaceRoot, 'external-link'), process.platform === 'win32' ? 'junction' : 'dir')
    const result = await scan(fixture, { exclusions: [{ kind: 'relative-path', value: 'external-link' }] })
    assert.equal(result.coverage, 'partial')
    assert.deepEqual(result.exclusions, { skippedFiles: 0, skippedDirectories: 0 })
    assert.ok(result.progress.issues.some(issue => issue.code === 'PERMISSION_DENIED'))
  })
})
