import { describe, expect, it, beforeEach, afterEach } from 'vitest'

import { ScanManager, type ScanResult } from '@fileflow/core'

import { ErrorCode, type CatalogQuery } from '@fileflow/protocol'

import { FileCatalog } from '../src/discovery/file_catalog'

import { createScanFixture, type ScanFixture } from './scan_fixture'

describe('File Catalog', () => {
  let fixture: ScanFixture

  let manager: ScanManager

  let result: ScanResult

  let catalog: FileCatalog

  beforeEach(async () => {
    fixture = await createScanFixture()

    manager = new ScanManager(fixture.guard)

    const task = manager.start({
      workspaceId: fixture.workspace.id,

      includeHidden: false
    })

    await manager.waitForCompletion(task.taskId)

    result = manager.getResult(task.taskId)

    catalog = new FileCatalog(result)
  })

  afterEach(async () => {
    if (manager) {
      await manager.waitForIdle()

      manager.dispose()
    }

    if (fixture) {
      await fixture.cleanup()
    }
  })

  function createQuery(overrides: Partial<CatalogQuery> = {}): CatalogQuery {
    return {
      workspaceId: fixture.workspace.id,

      taskId: result.snapshot.taskId,

      sortBy: 'name',

      sortDirection: 'asc',

      directoriesFirst: true,

      offset: 0,

      limit: 100,

      ...overrides
    }
  }

  it('builds statistics from real scan results', () => {
    const summary = catalog.getSummary()

    expect(summary.coverage).toBe('complete')

    expect(summary.statistics).toMatchObject({
      totalFiles: 4,

      totalDirectories: 3,

      totalEntries: 7
    })
  })

  it('looks up a file by its exact relative path', () => {
    const entry = catalog.lookup({
      workspaceId: fixture.workspace.id,

      taskId: result.snapshot.taskId,

      relativePath: 'papers/report.txt'
    })

    expect(entry).toMatchObject({
      kind: 'file',

      category: 'document',

      name: 'report.txt'
    })
  })

  it('returns null for an unknown path', () => {
    expect(
      catalog.lookup({
        workspaceId: fixture.workspace.id,

        taskId: result.snapshot.taskId,

        relativePath: 'missing.txt'
      })
    ).toBeNull()
  })

  it('searches names without case sensitivity', () => {
    const page = catalog.query(
      createQuery({
        search: 'REPORT.TXT'
      })
    )

    expect(page.total).toBe(1)

    expect(page.entries[0]?.relativePath).toBe('papers/report.txt')
  })

  it('searches relative directory paths', () => {
    const page = catalog.query(
      createQuery({
        search: 'papers/2026',

        kind: 'file'
      })
    )

    expect(page.total).toBe(1)

    expect(page.entries[0]?.relativePath).toBe('papers/2026/paper.pdf')
  })

  it('filters files using the category index', () => {
    const page = catalog.query(
      createQuery({
        category: 'document'
      })
    )

    expect(page.total).toBe(2)

    expect(page.entries.every((entry) => entry.category === 'document')).toBe(true)
  })

  it('combines category and extension filters', () => {
    const page = catalog.query(
      createQuery({
        category: 'document',

        extension: 'PDF'
      })
    )

    expect(page.total).toBe(1)

    expect(page.entries[0]?.name).toBe('paper.pdf')
  })

  it('filters regular files by size', () => {
    const page = catalog.query(
      createQuery({
        minSize: 15,

        maxSize: 30
      })
    )

    expect(page.total).toBeGreaterThan(0)

    expect(
      page.entries.every((entry) => entry.kind === 'file' && entry.size >= 15 && entry.size <= 30)
    ).toBe(true)
  })

  it('sorts files by descending size', () => {
    const page = catalog.query(
      createQuery({
        kind: 'file',

        sortBy: 'size',

        sortDirection: 'desc'
      })
    )

    const sizes = page.entries.map((entry) => entry.size)

    expect(sizes).toEqual([...sizes].sort((a, b) => (b ?? 0) - (a ?? 0)))
  })

  it('keeps directories first during descending sorting', () => {
    const page = catalog.query(
      createQuery({
        sortBy: 'name',

        sortDirection: 'desc',

        directoriesFirst: true
      })
    )

    expect(page.entries.slice(0, 3).every((entry) => entry.kind === 'directory')).toBe(true)
  })

  it('returns stable non-overlapping pages', () => {
    const first = catalog.query(
      createQuery({
        limit: 3
      })
    )

    expect(first.total).toBe(7)

    expect(first.nextOffset).toBe(3)

    const second = catalog.query(
      createQuery({
        offset: first.nextOffset!,

        limit: 3
      })
    )

    expect(second.nextOffset).toBe(6)

    const third = catalog.query(
      createQuery({
        offset: second.nextOffset!,

        limit: 3
      })
    )

    const paths = [...first.entries, ...second.entries, ...third.entries].map(
      (entry) => entry.relativePath
    )

    expect(paths).toHaveLength(7)

    expect(new Set(paths).size).toBe(7)

    expect(third.nextOffset).toBeNull()
  })

  it('returns an empty page when no entries match', () => {
    const page = catalog.query(
      createQuery({
        search: 'does-not-exist'
      })
    )

    expect(page.entries).toEqual([])

    expect(page.total).toBe(0)

    expect(page.nextOffset).toBeNull()
  })

  it('protects internal metadata from external mutation', () => {
    const first = catalog.query(createQuery())

    first.entries[0]!.name = 'modified'

    const second = catalog.query(createQuery())

    expect(second.entries.some((entry) => entry.name === 'modified')).toBe(false)
  })

  it('rejects duplicated relative paths during indexing', () => {
    expect(() => {
      new FileCatalog({
        snapshot: result.snapshot,

        entries: [...result.entries, result.entries[0]!]
      })
    }).toThrow('Duplicate relative path')
  })

  it('rejects entries from another workspace', () => {
    const entries = result.entries.map((entry) => ({
      ...entry,

      workspaceId: 'd981e102-bd53-42dc-8bcf-5aed10c15c81'
    }))

    expect(() => {
      new FileCatalog({
        snapshot: result.snapshot,

        entries
      })
    }).toThrow('Catalog contains a different workspace')
  })

  it('rejects inconsistent scan counters', () => {
    expect(() => {
      new FileCatalog({
        ...result,

        snapshot: {
          ...result.snapshot,

          progress: {
            ...result.snapshot.progress,

            files: 999
          }
        }
      })
    }).toThrow('Scan counters do not match catalog entries')
  })

  it('rejects an outdated catalog version', () => {
    try {
      catalog.query(
        createQuery({
          taskId: 'd981e102-bd53-42dc-8bcf-5aed10c15c81'
        })
      )

      throw new Error('Expected a version conflict')
    } catch (error) {
      expect(error).toMatchObject({
        code: ErrorCode.CONFLICT
      })
    }
  })
})
