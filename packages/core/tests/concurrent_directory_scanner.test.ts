import assert from 'node:assert/strict'
import { test } from 'vitest'
import { link, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import {
  DirectoryScanner,
  PathGuard,
  PerformanceProfiler,
  runWithProfiler,
  type ScanPolicy
} from '@fileflow/core'
import { createScanPolicy } from '../dist/discovery/scan_policy.js'
import { createScanFixture, type ScanFixture } from './scan_fixture'

type Mode = 'strict' | 'discovery-metadata' | 'directory-context'

async function withFixture(body: (fixture: ScanFixture) => Promise<void>): Promise<void> {
  const fixture = await createScanFixture()
  try {
    await body(fixture)
  } finally {
    await fixture.cleanup()
  }
}

function run(fixture: ScanFixture, guard: PathGuard, policy: Partial<ScanPolicy>,
  signal?: AbortSignal) {
  return new DirectoryScanner(guard, policy).scan(
    { workspaceId: fixture.workspace.id, includeHidden: false },
    fixture.manager.getAuthorization(fixture.workspace.id),
    signal
  )
}

function count(profiler: PerformanceProfiler, operation: string): number {
  return profiler.getMetrics().find((item) => item.operation === operation)?.calls ?? 0
}

test('keeps serial default and validates combined concurrency', () => {
  assert.equal(createScanPolicy().directoryConcurrency, 1)
  for (const directoryConcurrency of [0, -1, 1.5, 17, NaN]) {
    assert.throws(() => createScanPolicy({ directoryConcurrency }), { code: 'INVALID_ARGUMENT' })
  }
  assert.throws(() => createScanPolicy({ concurrency: 4, directoryConcurrency: 5 }), { code: 'INVALID_ARGUMENT' })
  assert.equal(createScanPolicy({ concurrency: 2, directoryConcurrency: 8 }).directoryConcurrency, 8)
})

for (const mode of ['strict', 'discovery-metadata', 'directory-context'] as const satisfies readonly Mode[]) {
  test(`preserves complete results and profiling counts in ${mode}`, async () => {
    await withFixture(async (fixture) => {
      const guard = new PathGuard(fixture.manager, [], mode)
      const serialProfiler = new PerformanceProfiler()
      const concurrentProfiler = new PerformanceProfiler()
      const serial = await runWithProfiler(serialProfiler, () => run(fixture, guard, { concurrency: 2 }))
      const concurrent = await runWithProfiler(concurrentProfiler, () => run(fixture, guard, { concurrency: 2, directoryConcurrency: 2 }))
      const sortEntries = (entries: typeof serial.entries) => [...entries].sort((a,b) => a.relativePath.localeCompare(b.relativePath))
      assert.deepEqual(sortEntries(concurrent.entries), sortEntries(serial.entries))
      assert.equal(concurrent.coverage, 'complete')
      assert.deepEqual(concurrent.progress, { ...serial.progress, elapsedMs: concurrent.progress.elapsedMs })
      assert.equal(concurrent.progress.currentDirectory, null)
      const metrics = (profiler: PerformanceProfiler) => profiler.getMetrics().map(({operation,calls,errors})=>({operation,calls,errors})).sort((a,b)=>a.operation.localeCompare(b.operation))
      assert.deepEqual(metrics(concurrentProfiler), metrics(serialProfiler))
      assert.ok(count(concurrentProfiler, 'path.check') > 0)
    })
  })
}

test('runs independent directories at the same time within the configured limit', async () => {
  await withFixture(async (fixture) => {
    const guard = new PathGuard(fixture.manager, [], 'directory-context')
    const original = guard.check.bind(guard)
    let active = 0
    let peak = 0
    guard.check = async (...args: Parameters<PathGuard['check']>) => {
      if (args[1] === '.' || args[2] !== 'list-directory') return original(...args)
      active++
      peak = Math.max(peak, active)
      try { return await original(...args) } finally { active-- }
    }
    const result = await run(fixture, guard, { concurrency: 2, directoryConcurrency: 2 })
    assert.equal(result.coverage, 'complete')
    assert.equal(peak, 2)
    assert.equal(active, 0)
  })
})

test('shares one entry budget, including exact-limit EOF detection', async () => {
  await withFixture(async (fixture) => {
    const guard = new PathGuard(fixture.manager, [], 'directory-context')
    for (const maxEntries of [1, 5, 6, 8, 9, 10]) {
      const result = await run(fixture, guard, { concurrency: 2, directoryConcurrency: 4, maxEntries })
      assert.equal(result.progress.examinedEntries, Math.min(maxEntries, 9))
      assert.ok(result.entries.length <= result.progress.examinedEntries)
      assert.equal(result.entries.length, result.progress.files + result.progress.directories)
      assert.equal(new Set(result.entries.map(e => e.relativePath)).size, result.entries.length)
      assert.equal(result.progress.entryLimitReached, maxEntries < 9)
      assert.equal(result.coverage, maxEntries < 9 ? 'partial' : 'complete')
    }
  })
})

test('preserves maximum depth and hidden-name policy', async () => {
  await withFixture(async (fixture) => {
    const result = await run(fixture, new PathGuard(fixture.manager, [], 'directory-context'), { concurrency: 2, directoryConcurrency: 2, maxDepth: 1 })
    assert.equal(result.coverage, 'partial')
    assert.equal(result.progress.depthLimitedDirectories, 2)
    assert.equal(result.progress.scannedDirectories, 1)
    assert.equal(result.progress.hiddenSkipped, 2)
    assert.deepEqual(result.entries.map(e => e.relativePath).sort(), ['data','main.py','papers'])
  })
})

test('does not publish linked or protected children', async () => {
  await withFixture(async (fixture) => {
    await link(join(fixture.outsideRoot, 'secret.txt'), join(fixture.workspaceRoot, 'papers', 'hard.txt'))
    await symlink(fixture.outsideRoot, join(fixture.workspaceRoot, 'external-link'), process.platform === 'win32' ? 'junction' : 'dir')
    const guard = new PathGuard(fixture.manager, [join(fixture.workspaceRoot, 'data')], 'directory-context')
    const result = await run(fixture, guard, { concurrency: 2, directoryConcurrency: 2 })
    assert.equal(result.coverage, 'partial')
    assert.ok(result.progress.issues.some(i => i.code === 'PERMISSION_DENIED'))
    assert.ok(result.entries.some(e => e.relativePath === 'papers/report.txt'))
    assert.ok(result.entries.every(e => !['external-link','papers/hard.txt','data'].includes(e.relativePath) && !e.relativePath.startsWith('data/')))
  })
})

// Both directory handles are already open at this first directory revalidation.
// A bounded rendezvous avoids a permanently hung test if scheduling regresses.
for (const scenario of ['cancel', 'revoke', 'fatal'] as const) {
  test(`drains all sibling directory work on ${scenario}`, async () => {
    await withFixture(async (fixture) => {
      const controller = new AbortController()
      const guard = new PathGuard(fixture.manager, [], 'directory-context')
      const original = guard.revalidate.bind(guard)
      const entered = new Set<string>()
      let release!: () => void
      const ready = new Promise<void>((resolve) => { release = resolve })
      let active = 0
      let siblingFinished = false
      const fatal = new Error('Synthetic directory failure')
      guard.revalidate = async (checked) => {
        const path = checked.relativePath
        if ((path !== 'data' && path !== 'papers') || entered.has(path)) return original(checked)
        entered.add(path)
        active++
        if (entered.size === 2) release()
        try {
          await ready
          if (entered.size !== 2) throw new Error('Directory rendezvous timed out')
          if (path === 'data') {
            if (scenario === 'cancel') controller.abort()
            else if (scenario === 'revoke') fixture.manager.close()
            else throw fatal
          } else {
            await delay(15)
            siblingFinished = true
          }
          return await original(checked)
        } finally { active-- }
      }
      const timeout = setTimeout(release, 3000)
      const profiler = new PerformanceProfiler()
      try {
        const result = runWithProfiler(profiler, () => run(fixture, guard, { concurrency: 2, directoryConcurrency: 2 }, controller.signal))
        if (scenario === 'fatal') await assert.rejects(result, (error) => error === fatal)
        else await assert.rejects(result, { code: scenario === 'cancel' ? 'CANCELLED' : 'PERMISSION_DENIED' })
        assert.equal(entered.size, 2)
        assert.equal(active, 0)
        assert.equal(siblingFinished, true)
        assert.equal(count(profiler, 'filesystem.opendir'), count(profiler, 'filesystem.directory.close'))
        if (scenario !== 'revoke') {
          guard.revalidate = original
          assert.equal((await run(fixture, guard, { concurrency: 2, directoryConcurrency: 2 })).coverage, 'complete')
        }
      } finally { clearTimeout(timeout) }
    })
  })
}
