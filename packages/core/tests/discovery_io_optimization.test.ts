import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { lstat, rename, writeFile } from 'node:fs/promises'
import { join, parse, sep } from 'node:path'
import {
  DirectoryBrowser,
  FileMetadataReader,
  PathGuard,
  PerformanceProfiler,
  runWithProfiler
} from '@fileflow/core'
import { ErrorCode } from '@fileflow/protocol'
import {
  inspectEntry,
  inspectDirectoryChain
} from '../dist/security/filesystem_inspector.js'
import { createScanFixture, type ScanFixture } from './scan_fixture'

describe('Discovery I/O optimization', () => {
  let fixture: ScanFixture

  beforeEach(async () => {
    fixture = await createScanFixture()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await fixture?.cleanup()
  })

  function count(profiler: PerformanceProfiler, operation: string): number {
    return profiler.getMetrics().find((metric) => metric.operation === operation)?.calls ?? 0
  }

  it('profiles both lstat calls of a successful inspection', async () => {
    const profiler = new PerformanceProfiler()
    await runWithProfiler(profiler, () => inspectEntry(fixture.workspace.rootPath))
    expect(count(profiler, 'filesystem.lstat')).toBe(2)
    expect(count(profiler, 'filesystem.realpath')).toBe(1)
  })

  it('profiles every ancestor lstat in a directory-chain inspection', async () => {
    const path = fixture.workspace.rootPath
    const root = parse(path).root
    const expected = 1 + path.slice(root.length).split(sep).filter(Boolean).length
    const profiler = new PerformanceProfiler()
    await runWithProfiler(profiler, () => inspectDirectoryChain(path))
    expect(count(profiler, 'filesystem.lstat')).toBe(expected)
  })

  it('returns immutable metadata from a fresh full revalidation', async () => {
    const checked = await fixture.guard.check(
      fixture.workspace.id,
      'papers/report.txt',
      'read-file'
    )
    const snapshot = await fixture.guard.revalidateWithMetadata(checked)
    const stats = await lstat(checked.absolutePath, { bigint: true })
    expect(snapshot.kind).toBe('file')
    expect(snapshot.size).toBe(stats.size)
    expect(snapshot.modifiedAtMs).toBe(stats.mtime.getTime())
    expect(Object.isFrozen(snapshot)).toBe(true)
  })

  it('rejects copied checks and checks issued by a different guard', async () => {
    const checked = await fixture.guard.check(
      fixture.workspace.id,
      'papers/report.txt',
      'read-file'
    )
    await expect(fixture.guard.revalidateWithMetadata({ ...checked })).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
    const other = new PathGuard(fixture.manager)
    await expect(other.revalidateWithMetadata(checked)).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('does not expose parent metadata for a create-preview', async () => {
    const checked = await fixture.guard.check(
      fixture.workspace.id,
      'papers/new.txt',
      'create-preview'
    )
    await expect(fixture.guard.revalidateWithMetadata(checked)).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('uses no additional filesystem inspection beyond check and revalidate', async () => {
    const workspaceId = fixture.workspace.id
    const path = 'papers/report.txt'
    const control = new PerformanceProfiler()
    await runWithProfiler(control, async () => {
      const checked = await fixture.guard.check(workspaceId, path, 'read-file')
      await fixture.guard.revalidate(checked)
    })

    const measured = new PerformanceProfiler()
    const reader = new FileMetadataReader(fixture.guard)
    const entry = await runWithProfiler(measured, () => reader.read(workspaceId, path, 'file'))

    expect(entry.kind).toBe('file')
    expect(count(measured, 'metadata.read')).toBe(1)
    expect(count(measured, 'path.check')).toBe(2)
    expect(count(measured, 'path.revalidate')).toBe(1)
    for (const operation of ['filesystem.lstat', 'filesystem.realpath']) {
      expect(count(control, operation)).toBeGreaterThan(0)
      expect(count(measured, operation)).toBe(count(control, operation))
    }
  })

  it('rejects a replacement between initial validation and metadata revalidation', async () => {
    const original = fixture.guard.revalidate.bind(fixture.guard)
    const path = join(fixture.workspaceRoot, 'papers', 'report.txt')
    vi.spyOn(fixture.guard, 'revalidate').mockImplementationOnce(async (checked) => {
      await rename(path, join(fixture.workspaceRoot, 'papers', 'old-report.txt'))
      await writeFile(path, 'Replacement')
      return original(checked)
    })

    const reader = new FileMetadataReader(fixture.guard)
    await expect(reader.read(fixture.workspace.id, 'papers/report.txt', 'file')).rejects.toMatchObject({
      code: ErrorCode.CONFLICT
    })
  })

  it('rejects authorization revoked after revalidation but before metadata publication', async () => {
    const original = fixture.guard.revalidate.bind(fixture.guard)
    vi.spyOn(fixture.guard, 'revalidate').mockImplementationOnce(async (checked) => {
      const latest = await original(checked)
      fixture.manager.close()
      return latest
    })

    const reader = new FileMetadataReader(fixture.guard)
    await expect(reader.read(fixture.workspace.id, 'papers/report.txt', 'file')).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  async function prepareBrowser() {
    for (const name of ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt']) {
      await writeFile(join(fixture.workspaceRoot, name), name)
    }
    return {
      browser: new DirectoryBrowser(fixture.guard),
      query: {
        workspaceId: fixture.workspace.id,
        relativePath: '.',
        includeHidden: false,
        directoriesOnly: false,
        offset: 0,
        limit: 4
      }
    }
  }

  it('bounds browser metadata concurrency and preserves candidate pagination order', async () => {
    const { browser, query } = await prepareBrowser()
    const original = FileMetadataReader.prototype.read
    let active = 0
    let peak = 0
    vi.spyOn(FileMetadataReader.prototype, 'read').mockImplementation(async function (
      this: FileMetadataReader,
      ...args: Parameters<FileMetadataReader['read']>
    ) {
      active++
      peak = Math.max(peak, active)
      try {
        return await original.apply(this, args)
      } finally {
        active--
      }
    })

    const first = await browser.list(query)
    const second = await browser.list({ ...query, offset: 4 })

    expect(peak).toBe(4)
    expect(active).toBe(0)
    expect(first.entries.map((entry) => entry.name)).toEqual(['data', 'papers', 'a.txt', 'b.txt'])
    expect(first.nextOffset).toBe(4)
    expect(second.entries.map((entry) => entry.name)).toEqual(['c.txt', 'd.txt', 'e.txt', 'main.py'])
    expect(second.nextOffset).toBeNull()
    expect(first.skipped).toEqual([])
    expect(second.skipped).toEqual([])
  })

  it('waits for the current browser batch to settle after cancellation', async () => {
    const { browser, query } = await prepareBrowser()
    const controller = new AbortController()
    const original = FileMetadataReader.prototype.read
    let active = 0
    let started = 0
    vi.spyOn(FileMetadataReader.prototype, 'read').mockImplementation(async function (
      this: FileMetadataReader,
      ...args: Parameters<FileMetadataReader['read']>
    ) {
      active++
      started++
      if (started === 4) {
        controller.abort()
      }
      try {
        return await original.apply(this, args)
      } finally {
        active--
      }
    })

    await expect(browser.list(query, controller.signal)).rejects.toMatchObject({
      code: ErrorCode.CANCELLED
    })
    expect(started).toBe(4)
    expect(active).toBe(0)
  })

  it('rejects the whole browser request after authorization is revoked', async () => {
    const { browser, query } = await prepareBrowser()
    const original = FileMetadataReader.prototype.read
    let active = 0
    let started = 0
    vi.spyOn(FileMetadataReader.prototype, 'read').mockImplementation(async function (
      this: FileMetadataReader,
      ...args: Parameters<FileMetadataReader['read']>
    ) {
      active++
      started++
      if (started === 4) {
        fixture.manager.close()
      }
      try {
        return await original.apply(this, args)
      } finally {
        active--
      }
    })

    await expect(browser.list(query)).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
    expect(started).toBe(4)
    expect(active).toBe(0)
  })
})
