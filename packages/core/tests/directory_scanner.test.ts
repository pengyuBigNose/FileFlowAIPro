import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'

import { symlink, link, writeFile } from 'node:fs/promises'

import { join } from 'node:path'

import {
  DirectoryScanner,
  FileMetadataReader,
  PathGuard,
  type ScanPolicy,
  type ScanProgressListener
} from '@fileflow/core'

import { ErrorCode } from '@fileflow/protocol'

import { createScanFixture, type ScanFixture } from './scan_fixture'

describe('Directory Scanner', () => {
  let fixture: ScanFixture

  beforeEach(async () => {
    fixture = await createScanFixture()
  })

  afterEach(async () => {
    vi.restoreAllMocks()

    if (fixture) {
      await fixture.cleanup()
    }
  })

  function runScan(
    policy: Partial<ScanPolicy> = {},

    includeHidden = false,

    signal?: AbortSignal,

    onProgress?: ScanProgressListener
  ) {
    const scanner = new DirectoryScanner(
      fixture.guard,

      policy
    )

    const grant = fixture.manager.getAuthorization(fixture.workspace.id)

    return scanner.scan(
      {
        workspaceId: fixture.workspace.id,

        includeHidden
      },

      grant,

      signal,

      onProgress
    )
  }

  // ---------------------------------------
  // 正常扫描
  // ---------------------------------------

  it('recursively discovers files and directories', async () => {
    const result = await runScan()

    expect(result.coverage).toBe('complete')

    expect(result.progress).toMatchObject({
      files: 4,

      directories: 3,

      scannedDirectories: 4,

      examinedEntries: 9,

      hiddenSkipped: 2
    })

    expect(result.entries.map((entry) => entry.relativePath).sort()).toEqual([
      'data',
      'data/result.csv',
      'main.py',
      'papers',
      'papers/2026',
      'papers/2026/paper.pdf',
      'papers/report.txt'
    ])

    expect(result.progress.issues).toEqual([])
  })

  it('includes hidden files and directories when requested', async () => {
    const result = await runScan(
      {},

      true
    )

    expect(result.progress).toMatchObject({
      files: 6,

      directories: 4,

      scannedDirectories: 5,

      hiddenSkipped: 0
    })

    expect(result.entries.some((entry) => entry.relativePath === '.cache/cache.txt')).toBe(true)
  })

  it('does not include the workspace root as a file entry', async () => {
    const result = await runScan()

    expect(result.entries.some((entry) => entry.relativePath === '.')).toBe(false)

    expect(result.entries.every((entry) => !('absolutePath' in entry))).toBe(true)
  })

  // ---------------------------------------
  // 资源上限
  // ---------------------------------------

  it('marks scans truncated by the entry limit as partial', async () => {
    const result = await runScan({
      maxEntries: 1
    })

    expect(result.coverage).toBe('partial')

    expect(result.progress.entryLimitReached).toBe(true)

    expect(result.progress.examinedEntries).toBe(1)

    expect(result.entries.length).toBeLessThanOrEqual(1)
  })

  it('does not mark an exact entry limit as truncated', async () => {
    const result = await runScan({
      maxEntries: 9
    })

    expect(result.progress.examinedEntries).toBe(9)

    expect(result.progress.entryLimitReached).toBe(false)

    expect(result.coverage).toBe('complete')
  })

  it('respects the configured traversal depth', async () => {
    const result = await runScan({
      maxDepth: 1
    })

    expect(result.coverage).toBe('partial')

    expect(result.progress).toMatchObject({
      files: 1,

      directories: 2,

      scannedDirectories: 1,

      depthLimitedDirectories: 2
    })

    expect(result.entries.some((entry) => entry.relativePath === 'papers/report.txt')).toBe(false)
  })

  // ---------------------------------------
  // 安全过滤
  // ---------------------------------------

  it('does not follow external directory links', async () => {
    await symlink(
      fixture.outsideRoot,

      join(fixture.workspaceRoot, 'external-link'),

      process.platform === 'win32' ? 'junction' : 'dir'
    )

    const result = await runScan()

    expect(result.coverage).toBe('partial')

    expect(result.entries.some((entry) => entry.relativePath.startsWith('external-link'))).toBe(
      false
    )

    expect(result.progress.issues).toContainEqual({
      code: ErrorCode.PERMISSION_DENIED,

      count: 1
    })
  })

  it('rejects hard-linked files', async () => {
    await link(
      join(fixture.outsideRoot, 'secret.txt'),

      join(fixture.workspaceRoot, 'linked-secret.txt')
    )

    const result = await runScan()

    expect(result.coverage).toBe('partial')

    expect(result.entries.some((entry) => entry.name === 'linked-secret.txt')).toBe(false)
  })

  it('does not scan protected application directories', async () => {
    const guard = new PathGuard(
      fixture.manager,

      [join(fixture.workspaceRoot, 'data')]
    )

    const scanner = new DirectoryScanner(guard)

    const result = await scanner.scan(
      {
        workspaceId: fixture.workspace.id,

        includeHidden: false
      },

      fixture.manager.getAuthorization(fixture.workspace.id)
    )

    expect(result.coverage).toBe('partial')

    expect(
      result.entries.some(
        (entry) => entry.relativePath === 'data' || entry.relativePath.startsWith('data/')
      )
    ).toBe(false)
  })

  it.skipIf(process.platform === 'win32')(
    'does not reinterpret POSIX names containing backslashes',
    async () => {
      await writeFile(
        join(
          fixture.workspaceRoot,

          'papers\\report.txt'
        ),

        'Literal backslash filename'
      )

      const result = await runScan()

      expect(result.coverage).toBe('partial')

      expect(
        result.entries.filter((entry) => entry.relativePath === 'papers/report.txt')
      ).toHaveLength(1)

      expect(result.progress.issues).toContainEqual({
        code: ErrorCode.INVALID_ARGUMENT,

        count: 1
      })
    }
  )

  // ---------------------------------------
  // 取消与授权
  // ---------------------------------------

  it('rejects a scan cancelled before starting', async () => {
    const controller = new AbortController()

    controller.abort()

    await expect(
      runScan(
        {},

        false,

        controller.signal
      )
    ).rejects.toMatchObject({
      code: ErrorCode.CANCELLED
    })
  })

  it('cancels scanning after opening a directory', async () => {
    const controller = new AbortController()

    const original = fixture.guard.revalidate.bind(fixture.guard)

    let calls = 0

    vi.spyOn(
      fixture.guard,

      'revalidate'
    ).mockImplementation(async (checked) => {
      calls++

      const result = await original(checked)

      // 第二次 revalidate 发生在
      // 根目录枚举句柄打开之后。
      if (calls === 2) {
        controller.abort()
      }

      return result
    })

    await expect(
      runScan(
        {},

        false,

        controller.signal
      )
    ).rejects.toMatchObject({
      code: ErrorCode.CANCELLED
    })

    // 取消后，扫描器仍可正常工作。
    const result = await runScan()

    expect(result.progress.files).toBe(4)
  })

  it('rejects authorization revoked during scanning', async () => {
    const pending = runScan()

    fixture.manager.close()

    await expect(pending).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects reauthorization of the same workspace during scanning', async () => {
    const original = fixture.guard.check.bind(fixture.guard)

    let changed = false

    vi.spyOn(
      fixture.guard,

      'check'
    ).mockImplementation(async (workspaceId, relativePath, intent, expectedGrant) => {
      if (!changed && relativePath !== '.') {
        changed = true

        fixture.manager.close()

        const reopened = await fixture.manager.openDirectory(fixture.workspaceRoot)

        expect(reopened.id).toBe(fixture.workspace.id)
      }

      return original(
        workspaceId,

        relativePath,

        intent,

        expectedGrant
      )
    })

    await expect(
      runScan({
        concurrency: 1
      })
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  // ---------------------------------------
  // 并发与进度
  // ---------------------------------------

  it('never exceeds the configured metadata concurrency', async () => {
    const original = FileMetadataReader.prototype.read

    let active = 0

    let peak = 0

    vi.spyOn(
      FileMetadataReader.prototype,

      'read'
    ).mockImplementation(async function (
      this: FileMetadataReader,

      ...args: Parameters<FileMetadataReader['read']>
    ) {
      active++

      peak = Math.max(
        peak,

        active
      )

      try {
        return await original.apply(
          this,

          args
        )
      } finally {
        active--
      }
    })

    const result = await runScan({
      concurrency: 2
    })

    expect(result.progress.files).toBe(4)

    expect(peak).toBe(2)

    expect(active).toBe(0)
  })

  it('publishes progress and final scan statistics', async () => {
    const listener = vi.fn()

    const result = await runScan(
      {
        progressIntervalMs: 0
      },

      false,

      undefined,

      listener
    )

    expect(listener.mock.calls.length).toBeGreaterThan(1)

    expect(listener).toHaveBeenLastCalledWith(result.progress)

    expect(result.progress.currentDirectory).toBeNull()

    expect(result.progress.elapsedMs).toBeGreaterThanOrEqual(0)
  })
})
