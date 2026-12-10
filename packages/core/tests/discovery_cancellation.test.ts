import assert from 'node:assert/strict'
import { test } from 'vitest'

import { createRequire } from 'node:module'
import { Dir } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  DirectoryBrowser,
  DirectoryScanner,
  PathGuard,
  ResourceBudget,
  DirectoryCleanupError,
  runWithResourceBudget,
  PerformanceProfiler,
  runWithProfiler
} from '@fileflow/core'

import { createScanFixture } from './scan_fixture'

// 统一使用 Node.js CommonJS 加载器加载 Core 内部模块。
const requireCore = createRequire(import.meta.url)

const { runWithFilesystemScope, captureFilesystemScope } = requireCore(
  '../dist/concurrency/filesystem_scope.js'
) as typeof import('../dist/concurrency/filesystem_scope.js')

const { runFilesystemIO, openBudgetedDirectory, withDirectoryCleanup } = requireCore(
  '../dist/concurrency/filesystem_io.js'
) as typeof import('../dist/concurrency/filesystem_io.js')

const { PermissionRegistry, getGrantRevocationSignal } = requireCore(
  '../dist/security/permission_registry.js'
) as typeof import('../dist/security/permission_registry.js')

// 验证公共入口与内部模块是否共享同一个资源上下文。
const nativeBudget = requireCore(
  '../dist/concurrency/resource_budget.js'
) as typeof import('../dist/concurrency/resource_budget.js')

assert.equal(
  runWithResourceBudget,
  nativeBudget.runWithResourceBudget,
  'Core resource context module instance mismatch'
)

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

async function until(predicate: () => boolean): Promise<void> {
  const deadline = Date.now() + 3000
  while (!predicate()) {
    if (Date.now() >= deadline) assert.fail('Timed out waiting for resource state')
    await new Promise<void>((r) => setTimeout(r, 5))
  }
}

// A deadline is a test assertion, not a production timeout or forced release.
async function promptly<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Request did not settle while resource was held')),
          3000
        )
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

function idle(budget: ResourceBudget): void {
  const m = budget.getMetrics()
  assert.equal(m.healthy, true)
  assert.equal(m.closeFailures, 0)
  for (const pool of [m.io, m.traversal, m.validation, m.cleanup]) {
    assert.equal(pool.active, 0)
    assert.equal(pool.waiting, 0)
    assert.equal(pool.acquired, pool.released)
  }
}

function query(workspaceId: string) {
  return {
    workspaceId,
    relativePath: '.',
    includeHidden: false,
    directoriesOnly: false,
    offset: 0,
    limit: 10
  }
}

test('revokes exactly the previous grant, including same-ID reauthorization', () => {
  const registry = new PermissionRegistry()
  registry.replace('workspace', '/fixture', { dev: 1n, ino: 2n })
  const first = registry.getGrant('workspace')!
  const signal = getGrantRevocationSignal(first)!
  assert.equal(signal.aborted, false)
  registry.replace('workspace', '/fixture', { dev: 1n, ino: 2n })
  const second = registry.getGrant('workspace')!
  assert.notEqual(first, second)
  assert.equal(signal.aborted, true)
  assert.equal(signal.reason.code, 'PERMISSION_DENIED')
  const next = getGrantRevocationSignal(second)!
  assert.equal(next.aborted, false)
  registry.revoke()
  assert.equal(next.aborted, true)
  assert.equal(registry.getGrant('workspace'), null)
  assert.equal(getGrantRevocationSignal({ ...second }), undefined)
})

test('removes a queued leaf operation on cancellation without starting I/O', async () => {
  const budget = new ResourceBudget({ ioConcurrency: 1 })
  const release = await budget.io.acquire()
  const stop = new AbortController()
  const reason = new Error('stop')
  const pending = runWithResourceBudget(budget, () =>
    runWithFilesystemScope(
      stop.signal,
      () => {},
      () => runFilesystemIO('filesystem.stat', async () => assert.fail('must not execute'))
    )
  )
  const observed = assert.rejects(pending, (e) => e === reason)
  try {
    assert.equal(budget.getMetrics().io.waiting, 1)
    stop.abort(reason)
    await promptly(observed)
    assert.equal(budget.getMetrics().io.active, 1)
    assert.equal(budget.getMetrics().io.waiting, 0)
  } finally {
    release()
    await observed
  }
  idle(budget)
})

test('rechecks authorization after a queued leaf gets a permit', async () => {
  const budget = new ResourceBudget({ ioConcurrency: 1 })
  const release = await budget.io.acquire()
  let allowed = true
  const pending = runWithResourceBudget(budget, () =>
    runWithFilesystemScope(
      new AbortController().signal,
      () => {
        if (!allowed) throw new Error('revoked')
      },
      () => runFilesystemIO('filesystem.stat', async () => assert.fail('must not execute'))
    )
  )
  const observed = assert.rejects(pending, /revoked/)
  allowed = false
  release()
  await observed
  idle(budget)
})

test('in-flight I/O retains its permit until it actually finishes', async () => {
  const budget = new ResourceBudget({ ioConcurrency: 1 })
  const stop = new AbortController()
  const gate = deferred()
  const running = runWithResourceBudget(budget, () =>
    runWithFilesystemScope(
      stop.signal,
      () => {},
      async () => {
        await runFilesystemIO('filesystem.stat', () => gate.promise)
        await runFilesystemIO('filesystem.stat', async () => assert.fail('must not execute'))
      }
    )
  )
  const observed = assert.rejects(running)
  try {
    stop.abort()
    assert.equal(budget.getMetrics().io.active, 1)
  } finally {
    gate.resolve()
    await observed
  }
  idle(budget)
})

test('cancelled directory open releases a reserved handle while waiting for I/O', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ff-cancel-'))
  const budget = new ResourceBudget({ ioConcurrency: 1, traversalHandles: 1 })
  const stop = new AbortController()
  const release = await budget.io.acquire()
  const profiler = new PerformanceProfiler()
  const pending = runWithResourceBudget(budget, () =>
    runWithProfiler(profiler, () =>
      runWithFilesystemScope(
        stop.signal,
        () => {},
        () => openBudgetedDirectory(root, 'traversal')
      )
    )
  )
  const observed = assert.rejects(pending)
  try {
    assert.equal(budget.getMetrics().traversal.active, 1)
    assert.equal(budget.getMetrics().io.waiting, 1)
    stop.abort()
    await promptly(observed)
    assert.equal(budget.getMetrics().traversal.active, 0)
    assert.equal(profiler.getMetrics().length, 0)
  } finally {
    release()
    await observed
    await rm(root, { recursive: true, force: true })
  }
  idle(budget)
})

test('cleanup remains available after cancellation; read is refused', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ff-cancel-'))
  const budget = new ResourceBudget({ ioConcurrency: 1, traversalHandles: 1 })
  const stop = new AbortController()
  try {
    await runWithResourceBudget(budget, () =>
      runWithFilesystemScope(
        stop.signal,
        () => {},
        async () => {
          const dir = await openBudgetedDirectory(root, 'traversal')
          try {
            stop.abort()
            await assert.rejects(dir.read())
          } finally {
            await dir.close()
            await dir.close()
          }
        }
      )
    )
    idle(budget)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

for (const mode of ['strict', 'discovery-metadata', 'directory-context'] as const) {
  test(`scan cancellation removes traversal waiter before unrelated handle is released (${mode})`, async () => {
    const fixture = await createScanFixture()
    const budget = new ResourceBudget({
      ioConcurrency: 2,
      traversalHandles: 1,
      validationHandles: 1
    })
    const stop = new AbortController()
    const release = await budget.traversal.acquire()
    const guard = new PathGuard(fixture.manager, [], mode)
    const grant = fixture.manager.getAuthorization(fixture.workspace.id)
    const profiler = new PerformanceProfiler()
    const running = runWithResourceBudget(budget, () =>
      runWithProfiler(profiler, () =>
        new DirectoryScanner(guard, { directoryConcurrency: 2 }).scan(
          { workspaceId: grant.workspaceId, includeHidden: false },
          grant,
          stop.signal
        )
      )
    )
    const observed = assert.rejects(running, { code: 'CANCELLED' })
    try {
      await until(() => budget.getMetrics().traversal.waiting === 1)
      const before = profiler.getMetrics().find((m) => m.operation === 'filesystem.opendir')?.calls
      stop.abort()
      await promptly(observed)
      assert.equal(budget.getMetrics().traversal.waiting, 0)
      assert.equal(budget.getMetrics().traversal.active, 1)
      assert.equal(
        profiler.getMetrics().find((m) => m.operation === 'filesystem.opendir')?.calls,
        before
      )
    } finally {
      stop.abort()
      release()
      await observed
      await fixture.cleanup()
    }
    idle(budget)
  }, 15_000)
}

test('authorization revocation wakes a scanner waiting for a traversal lease', async () => {
  const fixture = await createScanFixture()
  const budget = new ResourceBudget({ traversalHandles: 1 })
  const release = await budget.traversal.acquire()
  const grant = fixture.manager.getAuthorization(fixture.workspace.id)
  const running = runWithResourceBudget(budget, () =>
    new DirectoryScanner(fixture.guard).scan(
      { workspaceId: grant.workspaceId, includeHidden: false },
      grant
    )
  )
  const observed = assert.rejects(running, { code: 'PERMISSION_DENIED' })
  try {
    await until(() => budget.getMetrics().traversal.waiting === 1)
    fixture.manager.close()
    await promptly(observed)
    assert.equal(budget.getMetrics().traversal.waiting, 0)
    assert.equal(budget.getMetrics().traversal.active, 1)
  } finally {
    release()
    await observed
    await fixture.cleanup()
  }
  idle(budget)
}, 15_000)

test('revocation wakes a browser waiting at its first filesystem operation', async () => {
  const fixture = await createScanFixture()
  const budget = new ResourceBudget({ ioConcurrency: 1 })
  const release = await budget.io.acquire()
  const running = runWithResourceBudget(budget, () =>
    new DirectoryBrowser(fixture.guard).list(query(fixture.workspace.id))
  )
  const observed = assert.rejects(running, { code: 'PERMISSION_DENIED' })
  try {
    await until(() => budget.getMetrics().io.waiting === 1)
    fixture.manager.close()
    await promptly(observed)
    assert.equal(budget.getMetrics().io.waiting, 0)
    assert.equal(budget.getMetrics().io.active, 1)
  } finally {
    release()
    await observed
    await fixture.cleanup()
  }
  idle(budget)
}, 15_000)

test('cancelling one browser does not cancel another request sharing its budget', async () => {
  const fixture = await createScanFixture()
  const budget = new ResourceBudget({ ioConcurrency: 1 })
  const release = await budget.io.acquire()
  const stop = new AbortController()
  const browser = new DirectoryBrowser(fixture.guard)
  const first = runWithResourceBudget(budget, () =>
    browser.list(query(fixture.workspace.id), stop.signal)
  )
  const second = runWithResourceBudget(budget, () => browser.list(query(fixture.workspace.id)))
  const observed = assert.rejects(first, { code: 'CANCELLED' })
  // Observe both promises immediately, including on a failed assertion.
  const other = second.then(
    (value) => ({ value }),
    (error) => ({ error })
  )
  try {
    await until(() => budget.getMetrics().io.waiting === 2)
    stop.abort()
    await promptly(observed)
    assert.equal(budget.getMetrics().io.waiting, 1)
    release()
    const result = await other
    if ('error' in result) throw result.error
    assert.deepEqual(
      result.value.entries.map((e) => e.name),
      ['data', 'papers', 'main.py']
    )
  } finally {
    stop.abort()
    release()
    await observed
    await other
    await fixture.cleanup()
  }
  idle(budget)
}, 15_000)

test('a real close failure poisons admission, wakes waiters, and retains the uncertain lease', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ff-close-'))
  const budget = new ResourceBudget({ ioConcurrency: 1, traversalHandles: 1, validationHandles: 1 })
  const original = Dir.prototype.close
  let failedDir: Dir | undefined
  const injected = new Error('synthetic close fault')
  try {
    await runWithResourceBudget(budget, async () => {
      const first = await openBudgetedDirectory(root, 'traversal')
      const second = await openBudgetedDirectory(root, 'validation')
      const waiting = openBudgetedDirectory(root, 'traversal')
      const observed = assert.rejects(waiting, DirectoryCleanupError)
      const release = await budget.io.acquire()
      const queuedIO = runFilesystemIO('filesystem.stat', async () =>
        assert.fail('must not execute')
      )
      const observedIO = assert.rejects(queuedIO, DirectoryCleanupError)
      // Single fault injection, restore immediately; keep real Dir for test teardown.
      Reflect.set(Dir.prototype, 'close', function (this: Dir) {
        failedDir = this
        return Promise.reject(injected)
      })
      try {
        await assert.rejects(
          first.close(),
          (e) => e instanceof DirectoryCleanupError && e.cause === injected
        )
      } finally {
        Reflect.set(Dir.prototype, 'close', original)
      }
      try {
        await promptly(Promise.all([observed, observedIO]))
        await assert.rejects(first.close(), DirectoryCleanupError)
        await assert.rejects(openBudgetedDirectory(root, 'validation'), DirectoryCleanupError)
        await second.close()
        const m = budget.getMetrics()
        assert.equal(m.healthy, false)
        assert.equal(m.closeFailures, 1)
        assert.equal(m.lastCloseFailureKind, 'traversal')
        assert.equal(m.traversal.active, 1)
        assert.equal(m.traversal.waiting, 0)
        assert.equal(m.validation.active, 0)
        assert.equal(m.cleanup.active, 0)
      } finally {
        release()
        await second.close()
        await observed
        await observedIO
      }
    })
  } finally {
    Reflect.set(Dir.prototype, 'close', original)
    if (failedDir) await Reflect.apply(original, failedDir, [])
    await rm(root, { recursive: true, force: true })
  }
})

test('cleanup errors do not replace the primary task error', async () => {
  const primary = new Error('primary')
  const secondary = new Error('cleanup')
  const dir = {
    read: async () => null,
    close: async () => {
      throw secondary
    }
  }
  await assert.rejects(
    withDirectoryCleanup(dir, async () => {
      throw primary
    }),
    (e) => e === primary
  )
  await assert.rejects(
    withDirectoryCleanup(dir, async () => 42),
    (e) => e === secondary
  )
})

test('close drains a cancelled queued read without waiting for unrelated normal I/O', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ff-read-'))
  const budget = new ResourceBudget({ ioConcurrency: 1, traversalHandles: 1 })
  const stop = new AbortController()
  try {
    await runWithResourceBudget(budget, () =>
      runWithFilesystemScope(
        stop.signal,
        () => {},
        async () => {
          const dir = await openBudgetedDirectory(root, 'traversal')
          const release = await budget.io.acquire()
          const read = dir.read()
          const observed = assert.rejects(read)
          try {
            assert.equal(budget.getMetrics().io.waiting, 1)
            const close = dir.close()
            stop.abort()
            await promptly(Promise.all([observed, close]))
            assert.equal(budget.getMetrics().io.active, 1)
            assert.equal(budget.getMetrics().traversal.active, 0)
          } finally {
            stop.abort()
            release()
            await observed
            await dir.close()
          }
        }
      )
    )
    idle(budget)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('reauthorization of the same workspace invalidates the previous waiting request', async () => {
  const fixture = await createScanFixture()
  const budget = new ResourceBudget({ ioConcurrency: 1 })
  const release = await budget.io.acquire()
  const oldGrant = fixture.manager.getAuthorization(fixture.workspace.id)
  const scanner = new DirectoryScanner(fixture.guard)
  const running = runWithResourceBudget(budget, () =>
    scanner.scan({ workspaceId: oldGrant.workspaceId, includeHidden: false }, oldGrant)
  )
  const observed = assert.rejects(running, { code: 'PERMISSION_DENIED' })
  try {
    await until(() => budget.getMetrics().io.waiting === 1)
    // The manager's reauthorization is intentionally outside the isolated test budget.
    const reopened = await fixture.manager.openDirectory(fixture.workspaceRoot)
    assert.equal(reopened.id, oldGrant.workspaceId)
    await promptly(observed)
    assert.equal(budget.getMetrics().io.waiting, 0)
    assert.equal(budget.getMetrics().io.active, 1)
    release()
    const nextGrant = fixture.manager.getAuthorization(reopened.id)
    const next = await runWithResourceBudget(budget, () =>
      scanner.scan({ workspaceId: reopened.id, includeHidden: false }, nextGrant)
    )
    assert.equal(next.coverage, 'complete')
  } finally {
    release()
    await observed
    await fixture.cleanup()
  }
  idle(budget)
}, 15_000)

test('captures the same filesystem request context', async () => {
  const budget = new ResourceBudget({
    ioConcurrency: 1
  })

  const stop = new AbortController()

  await runWithResourceBudget(budget, () =>
    runWithFilesystemScope(
      stop.signal,

      () => {},

      async (signal) => {
        const captured = captureFilesystemScope(budget)

        // 验证获取到的是同一个请求信号。
        assert.equal(captured.signal, signal)

        assert.equal(captured.signal.aborted, false)

        stop.abort(new Error('diagnostic stop'))

        assert.equal(captured.signal.aborted, true)

        assert.throws(() => captured.assertActive(), /diagnostic stop/)

        await assert.rejects(
          runFilesystemIO(
            'filesystem.stat',

            async () => {
              assert.fail('must not execute')
            }
          ),

          /diagnostic stop/
        )
      }
    )
  )
})
