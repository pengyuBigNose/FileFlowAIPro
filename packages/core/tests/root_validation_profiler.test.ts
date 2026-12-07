import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parse, sep } from 'node:path'
import { PerformanceProfiler, runWithProfiler } from '@fileflow/core'
import { inspectWorkspaceRoot } from '../dist/workspace/directory_validator.js'
import { createScanFixture, type ScanFixture } from './scan_fixture'

function count(profiler: PerformanceProfiler, operation: string): number {
  return profiler.getMetrics().find((metric) => metric.operation === operation)?.calls ?? 0
}

function chainLength(path: string): number {
  return 1 + path.slice(parse(path).root.length).split(sep).filter(Boolean).length
}

describe('Root validation profiling', () => {
  let fixture: ScanFixture

  beforeEach(async () => {
    fixture = await createScanFixture()
  })

  afterEach(async () => {
    await fixture?.cleanup()
  })

  it('counts all filesystem operations in a canonical root inspection', async () => {
    const profiler = new PerformanceProfiler()
    const rootPath = fixture.workspace.rootPath
    const grant = fixture.manager.getAuthorization(fixture.workspace.id)
    const result = await runWithProfiler(profiler, () => inspectWorkspaceRoot(rootPath))
    expect(result.rootPath).toBe(rootPath)
    expect(result.identity).toEqual(grant.identity)
    expect(count(profiler, 'workspace.root.inspect')).toBe(1)
    expect(count(profiler, 'workspace.root.chain')).toBe(3)
    expect(count(profiler, 'filesystem.lstat')).toBe(3 * chainLength(rootPath) + 2)
    expect(count(profiler, 'filesystem.realpath')).toBe(2)
    expect(count(profiler, 'filesystem.opendir')).toBe(1)
    expect(count(profiler, 'filesystem.directory.close')).toBe(1)
  })

  it('measures both root inspections in a complete path check', async () => {
    const profiler = new PerformanceProfiler()
    const checked = await runWithProfiler(profiler, () =>
      fixture.guard.check(fixture.workspace.id, 'papers/report.txt', 'read-file')
    )
    expect(checked.exists).toBe(true)
    expect(count(profiler, 'path.check')).toBe(1)
    expect(count(profiler, 'workspace.root.inspect')).toBe(2)
    expect(count(profiler, 'workspace.root.chain')).toBe(6)
    expect(count(profiler, 'filesystem.opendir')).toBe(2)
    expect(count(profiler, 'filesystem.directory.close')).toBe(2)
    // Two root inspections, two relative path components, one final inspection.
    expect(count(profiler, 'filesystem.lstat')).toBe(
      2 * (3 * chainLength(fixture.workspace.rootPath) + 2) + 6
    )
    expect(count(profiler, 'filesystem.realpath')).toBe(7)
  })

  it('records a rejected invalid root inspection without touching the filesystem', async () => {
    const profiler = new PerformanceProfiler()
    await expect(
      runWithProfiler(profiler, () => inspectWorkspaceRoot('not-an-absolute-path'))
    ).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' })
    expect(profiler.getMetrics()).toEqual([
      expect.objectContaining({ operation: 'workspace.root.inspect', calls: 1, errors: 1 })
    ])
  })

  it('does not collect root operations outside the profiling context', async () => {
    const profiler = new PerformanceProfiler()
    await inspectWorkspaceRoot(fixture.workspace.rootPath)
    expect(profiler.getMetrics()).toEqual([])
  })

  it('rejects revoked authorization before performing root I/O', async () => {
    const profiler = new PerformanceProfiler()
    fixture.manager.close()
    await expect(
      runWithProfiler(profiler, () =>
        fixture.guard.check(fixture.workspace.id, 'papers/report.txt', 'read-file')
      )
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' })
    expect(count(profiler, 'workspace.root.inspect')).toBe(0)
    expect(count(profiler, 'filesystem.lstat')).toBe(0)
    expect(count(profiler, 'filesystem.realpath')).toBe(0)
  })
})
