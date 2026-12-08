import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { link, mkdir, rename, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DirectoryBrowser, DirectoryScanner, FileMetadataReader, PathGuard, PerformanceProfiler, runWithProfiler } from '@fileflow/core'
import { ErrorCode } from '@fileflow/protocol'
import { createScanFixture, type ScanFixture } from './scan_fixture'

function count(profiler: PerformanceProfiler, operation: string): number {
  return profiler.getMetrics().find((metric) => metric.operation === operation)?.calls ?? 0
}

describe('Experimental Directory Context', () => {
  let fixture: ScanFixture
  let guard: PathGuard

  beforeEach(async () => {
    fixture = await createScanFixture()
    guard = new PathGuard(fixture.manager, [], 'directory-context')
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await fixture?.cleanup()
  })

  const candidate = { name: 'report.txt', kind: 'file' } as const
  const parent = () => guard.check(fixture.workspace.id, 'papers', 'list-directory')

  it('keeps strict and discovery-metadata modes on the original per-entry path', async () => {
    for (const other of [fixture.guard, new PathGuard(fixture.manager, [], 'discovery-metadata')]) {
      expect(other.usesDirectoryContext()).toBe(false)
      const checked = await other.check(fixture.workspace.id, 'papers', 'list-directory')
      await expect(other.readDirectoryBatchMetadata(checked, [candidate])).rejects.toMatchObject({ code: ErrorCode.PERMISSION_DENIED })
    }
    expect(guard.usesDirectoryContext()).toBe(true)
    await expect(guard.check(fixture.workspace.id, 'new.txt', 'create-preview')).rejects.toMatchObject({ code: ErrorCode.PERMISSION_DENIED })
  })

  it('returns the same FileEntry and preserves input order', async () => {
    const checked = await parent()
    const reader = new FileMetadataReader(guard)
    const expected = await Promise.all([
      reader.read(fixture.workspace.id, 'papers/report.txt', 'file'),
      reader.read(fixture.workspace.id, 'papers/2026', 'directory')
    ])
    expect(await reader.readDirectoryBatch(checked, [candidate, { name: '2026', kind: 'directory' }])).toEqual(expected.map(value => ({ status: 'fulfilled', value })))
  })

  it('rejects copied, foreign and non-directory check objects', async () => {
    const checked = await parent()
    const other = new PathGuard(fixture.manager, [], 'directory-context')
    const file = await guard.check(fixture.workspace.id, 'papers/report.txt', 'read-file')
    for (const invalid of [{ ...checked }, await other.check(fixture.workspace.id, 'papers', 'list-directory'), file]) {
      await expect(guard.readDirectoryBatchMetadata(invalid, [candidate])).rejects.toMatchObject({ code: ErrorCode.PERMISSION_DENIED })
    }
  })

  it('rejects invalid names, nested paths, and protected children', async () => {
    const protectedGuard = new PathGuard(fixture.manager, [join(fixture.workspaceRoot, 'papers', 'report.txt')], 'directory-context')
    const checked = await protectedGuard.check(fixture.workspace.id, 'papers', 'list-directory')
    const results = await protectedGuard.readDirectoryBatchMetadata(checked, [
      candidate, ...['../main.py', '2026/paper.pdf', '2026\\paper.pdf', 'C:/Windows', '.', 'CON.txt', 'report.txt:stream'].map(name => ({ name, kind: 'file' as const }))
    ])
    expect(results.every(result => result.status === 'rejected')).toBe(true)
    expect(results[0]).toMatchObject({ status: 'rejected', reason: { code: ErrorCode.PERMISSION_DENIED } })
  })

  it('rejects hard-linked files and directory links without dropping valid siblings', async () => {
    const path = join(fixture.workspaceRoot, 'papers')
    await link(join(fixture.outsideRoot, 'secret.txt'), join(path, 'hard.txt'))
    await symlink(fixture.outsideRoot, join(path, 'linked'), process.platform === 'win32' ? 'junction' : 'dir')
    const results = await guard.readDirectoryBatchMetadata(await parent(), [candidate, { name: 'hard.txt', kind: 'file' }, { name: 'linked', kind: 'directory' }])
    expect(results[0]?.status).toBe('fulfilled')
    expect(results.slice(1)).toEqual([expect.objectContaining({ status: 'rejected', reason: expect.objectContaining({ code: ErrorCode.PERMISSION_DENIED }) }), expect.objectContaining({ status: 'rejected', reason: expect.objectContaining({ code: ErrorCode.PERMISSION_DENIED }) })])
  })

  it('rejects invalid batch sizes before performing I/O', async () => {
    const checked = await parent()
    const profiler = new PerformanceProfiler()
    for (const candidates of [[], Array.from({ length: 17 }, () => candidate)]) {
      await expect(runWithProfiler(profiler, () => guard.readDirectoryBatchMetadata(checked, candidates))).rejects.toMatchObject({ code: ErrorCode.INVALID_ARGUMENT })
    }
    expect(count(profiler, 'filesystem.lstat')).toBe(0)
  })

  it('rejects a directory replaced after the first boundary check', async () => {
    const checked = await parent()
    const original = guard.revalidate.bind(guard)
    let calls = 0
    vi.spyOn(guard, 'revalidate').mockImplementation(async (value) => {
      const result = await original(value)
      if (++calls === 1) {
        const directory = join(fixture.workspaceRoot, 'papers')
        await rename(directory, join(fixture.workspaceRoot, 'papers-original'))
        await mkdir(directory)
        await writeFile(join(directory, 'report.txt'), 'replacement')
      }
      return result
    })
    await expect(guard.readDirectoryBatchMetadata(checked, [candidate])).rejects.toMatchObject({ code: ErrorCode.CONFLICT })
  })

  it('rejects authorization revocation after the first boundary check', async () => {
    const checked = await parent()
    const original = guard.revalidate.bind(guard)
    vi.spyOn(guard, 'revalidate').mockImplementation(async (value) => {
      const result = await original(value)
      fixture.manager.close()
      return result
    })
    await expect(guard.readDirectoryBatchMetadata(checked, [candidate])).rejects.toMatchObject({ code: ErrorCode.PERMISSION_DENIED })
  })

  it('rejects cancellation after the first boundary check', async () => {
    const checked = await parent()
    const controller = new AbortController()
    const original = guard.revalidate.bind(guard)
    vi.spyOn(guard, 'revalidate').mockImplementation(async (value) => {
      const result = await original(value)
      controller.abort()
      return result
    })
    const profiler = new PerformanceProfiler()
    await expect(runWithProfiler(profiler, () => guard.readDirectoryBatchMetadata(checked, [candidate], controller.signal))).rejects.toMatchObject({ code: ErrorCode.CANCELLED })
    expect(count(profiler, 'directory.context.child')).toBe(0)
  })

  it('does not return completed child metadata when the final boundary fails', async () => {
    const checked = await parent()
    const original = guard.revalidate.bind(guard)
    let calls = 0
    vi.spyOn(guard, 'revalidate').mockImplementation(async (value) => {
      if (++calls === 2) {
        const directory = join(fixture.workspaceRoot, 'papers')
        await rename(directory, join(fixture.workspaceRoot, 'papers-original'))
        await mkdir(directory)
      }
      return original(value)
    })
    const profiler = new PerformanceProfiler()
    await expect(runWithProfiler(profiler, () => guard.readDirectoryBatchMetadata(checked, [candidate])))
      .rejects.toMatchObject({ code: ErrorCode.CONFLICT })
    expect(count(profiler, 'directory.context.child')).toBe(1)
    expect(profiler.getMetrics().find(metric => metric.operation === 'directory.context.child')?.errors).toBe(0)
  })

  it('scans identical entries and removes exactly two full checks per successful child', async () => {
    const options = { workspaceId: fixture.workspace.id, includeHidden: false }
    const grant = fixture.manager.getAuthorization(options.workspaceId)
    const legacy = new PerformanceProfiler()
    const context = new PerformanceProfiler()
    const baseline = await runWithProfiler(legacy, () => new DirectoryScanner(new PathGuard(fixture.manager, [], 'discovery-metadata')).scan(options, grant))
    const actual = await runWithProfiler(context, () => new DirectoryScanner(guard).scan(options, grant))
    expect(actual.coverage).toBe('complete')
    expect(actual.progress.issues).toEqual([])
    expect([...actual.entries].sort((a, b) => a.relativePath.localeCompare(b.relativePath))).toEqual(
      [...baseline.entries].sort((a, b) => a.relativePath.localeCompare(b.relativePath))
    )
    expect(count(context, 'directory.context.child')).toBe(7)
    expect(count(context, 'directory.context.batch')).toBeGreaterThan(0)
    expect(count(legacy, 'path.check') - count(context, 'path.check')).toBe(14)
    expect(count(context, 'filesystem.lstat')).toBeLessThan(count(legacy, 'filesystem.lstat'))
  })

  it('preserves directory browser sorting and pagination', async () => {
    const query = { workspaceId: fixture.workspace.id, relativePath: '.', includeHidden: false, directoriesOnly: false, offset: 0, limit: 2 }
    const browser = new DirectoryBrowser(guard)
    const original = new DirectoryBrowser(fixture.guard)
    expect(await browser.list(query)).toEqual(await original.list(query))
    expect(await browser.list({ ...query, offset: 2 })).toEqual(await original.list({ ...query, offset: 2 }))
  })

  it('preserves scan limits and hidden filtering', async () => {
    const grant = fixture.manager.getAuthorization(fixture.workspace.id)
    const scanner = new DirectoryScanner(guard, { maxEntries: 3, maxDepth: 1 })
    const result = await scanner.scan({ workspaceId: fixture.workspace.id, includeHidden: false }, grant)
    expect(result.coverage).toBe('partial')
    expect(result.progress.examinedEntries).toBe(3)
    expect(result.progress.entryLimitReached).toBe(true)
    expect(result.entries.every(entry => !entry.name.startsWith('.'))).toBe(true)
  })
})
