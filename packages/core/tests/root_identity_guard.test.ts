import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, rename, symlink, writeFile } from 'node:fs/promises'
import { join, parse, sep } from 'node:path'
import { PathGuard, PerformanceProfiler, runWithProfiler, ScanManager } from '@fileflow/core'
import { ErrorCode } from '@fileflow/protocol'
import { verifyGrantedRootForDiscovery } from '../dist/security/root_identity_guard.js'
import { createScanFixture, type ScanFixture } from './scan_fixture'

function count(profiler: PerformanceProfiler, name: string): number {
  return profiler.getMetrics().find((metric) => metric.operation === name)?.calls ?? 0
}

function depth(path: string): number {
  return 1 + path.slice(parse(path).root.length).split(sep).filter(Boolean).length
}

describe('Experimental discovery root identity guard', () => {
  let fixture: ScanFixture
  let guard: PathGuard

  beforeEach(async () => {
    fixture = await createScanFixture()
    guard = new PathGuard(fixture.manager, [], 'discovery-metadata')
  })

  afterEach(async () => {
    await fixture?.cleanup()
  })

  it('preserves strict mode by default and saves exactly two ancestor sweeps per check in discovery mode', async () => {
    const strict = new PerformanceProfiler()
    const fast = new PerformanceProfiler()
    const id = fixture.workspace.id
    const path = 'papers/report.txt'
    const expected = await runWithProfiler(strict, () => fixture.guard.check(id, path, 'read-file'))
    const actual = await runWithProfiler(fast, () => guard.check(id, path, 'read-file'))
    expect(actual).toEqual(expected)
    expect(count(strict, 'workspace.root.inspect')).toBe(2)
    expect(count(strict, 'workspace.root.chain')).toBe(6)
    expect(count(fast, 'workspace.root.inspect')).toBe(0)
    expect(count(fast, 'workspace.root.access')).toBe(2)
    expect(count(fast, 'workspace.root.chain')).toBe(4)
    expect(count(strict, 'filesystem.lstat') - count(fast, 'filesystem.lstat')).toBe(
      2 * depth(fixture.workspaceRoot)
    )
    for (const op of ['filesystem.realpath', 'filesystem.opendir', 'filesystem.directory.close']) {
      expect(count(fast, op)).toBe(count(strict, op))
    }
  })

  it('preserves metadata revalidation and directory root access', async () => {
    const id = fixture.workspace.id
    const checked = await guard.check(id, 'papers/report.txt', 'read-file')
    expect(await guard.revalidateWithMetadata(checked)).toMatchObject({ kind: 'file', size: 15n })
    expect((await guard.check(id, '.', 'list-directory')).absolutePath).toBe(fixture.workspaceRoot)
  })

  it('rejects create-preview without filesystem I/O', async () => {
    const profiler = new PerformanceProfiler()
    await expect(runWithProfiler(profiler, () =>
      guard.check(fixture.workspace.id, 'new.txt', 'create-preview')
    )).rejects.toMatchObject({ code: ErrorCode.PERMISSION_DENIED })
    expect(count(profiler, 'filesystem.lstat')).toBe(0)
    expect(count(profiler, 'workspace.root.access')).toBe(0)
  })

  it('rejects a replaced root before accessing a child', async () => {
    const root = fixture.workspaceRoot
    await rename(root, join(fixture.root, 'workspace-original'))
    await mkdir(root)
    await writeFile(join(root, 'new.txt'), 'replacement')
    await expect(guard.check(fixture.workspace.id, 'new.txt', 'read-file')).rejects.toMatchObject({
      code: ErrorCode.CONFLICT
    })
  })

  it('rejects a root replaced by a directory link', async () => {
    await rename(fixture.workspaceRoot, join(fixture.root, 'workspace-original'))
    await symlink(fixture.outsideRoot, fixture.workspaceRoot, process.platform === 'win32' ? 'junction' : 'dir')
    await expect(guard.check(fixture.workspace.id, 'secret.txt', 'read-file')).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects a linked ancestor of the granted root', async () => {
    const parent = join(fixture.root, 'nested-parent')
    const root = join(parent, 'workspace')
    await mkdir(root, { recursive: true })
    const workspace = await fixture.manager.openDirectory(root)
    await rename(parent, join(fixture.root, 'nested-parent-original'))
    await symlink(join(fixture.root, 'nested-parent-original'), parent, process.platform === 'win32' ? 'junction' : 'dir')
    await expect(guard.check(workspace.id, '.', 'list-directory')).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects protected paths before root I/O', async () => {
    const protectedGuard = new PathGuard(fixture.manager, [join(fixture.workspaceRoot, 'papers')], 'discovery-metadata')
    const profiler = new PerformanceProfiler()
    await expect(runWithProfiler(profiler, () => protectedGuard.check(
      fixture.workspace.id, 'papers/report.txt', 'read-file'
    ))).rejects.toMatchObject({ code: ErrorCode.PERMISSION_DENIED })
    expect(count(profiler, 'workspace.root.access')).toBe(0)
  })

  it('does not reuse root results after authorization is revoked', async () => {
    await guard.check(fixture.workspace.id, '.', 'list-directory')
    fixture.manager.close()
    const profiler = new PerformanceProfiler()
    await expect(runWithProfiler(profiler, () => guard.check(fixture.workspace.id, '.', 'list-directory')))
      .rejects.toMatchObject({ code: ErrorCode.PERMISSION_DENIED })
    expect(count(profiler, 'filesystem.lstat')).toBe(0)
  })

  it('stops between root verification stages on authorization revocation', async () => {
    const grant = fixture.manager.getAuthorization(fixture.workspace.id)
    let checks = 0
    const profiler = new PerformanceProfiler()
    await expect(runWithProfiler(profiler, () => verifyGrantedRootForDiscovery(grant, () => {
      if (++checks === 2) fixture.manager.close()
      guard.assertAuthorization(grant)
    }))).rejects.toMatchObject({ code: ErrorCode.PERMISSION_DENIED })
    expect(count(profiler, 'workspace.root.chain')).toBe(1)
    expect(count(profiler, 'filesystem.realpath')).toBe(0)
    expect(count(profiler, 'filesystem.opendir')).toBe(0)
  })

  it('scans the entire fixture using the discovery guard', async () => {
    const manager = new ScanManager(guard)
    try {
      const profiler = new PerformanceProfiler()
      const result = await runWithProfiler(profiler, async () => {
        const task = manager.start({ workspaceId: fixture.workspace.id, includeHidden: false })
        return manager.waitForCompletion(task.taskId)
      })
      expect(result.status).toBe('completed')
      expect(result.coverage).toBe('complete')
      expect(result.progress.files).toBe(4)
      expect(result.progress.directories).toBe(3)
      expect(result.progress.issues).toEqual([])
      expect(count(profiler, 'workspace.root.access')).toBe(2 * count(profiler, 'path.check'))
      expect(count(profiler, 'workspace.root.access')).toBeGreaterThan(0)
      expect(count(profiler, 'workspace.root.inspect')).toBe(0)
    } finally {
      await manager.waitForIdle()
      manager.dispose()
    }
  })
})
