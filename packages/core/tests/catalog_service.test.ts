import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'

import { ScanManager, FileCatalogService } from '@fileflow/core'

import { ErrorCode, type CatalogQuery } from '@fileflow/protocol'

import { createScanFixture, type ScanFixture } from './scan_fixture'

describe('File Catalog Service', () => {
  let fixture: ScanFixture

  let scanManager: ScanManager

  let service: FileCatalogService

  beforeEach(async () => {
    fixture = await createScanFixture()

    scanManager = new ScanManager(fixture.guard)

    service = new FileCatalogService(
      scanManager,

      fixture.guard
    )
  })

  afterEach(async () => {
    vi.restoreAllMocks()

    service?.clear()

    if (scanManager) {
      await scanManager.waitForIdle()

      scanManager.dispose()
    }

    if (fixture) {
      await fixture.cleanup()
    }
  })

  function startScan() {
    return scanManager.start({
      workspaceId: fixture.workspace.id,

      includeHidden: false
    })
  }

  async function completeScan() {
    const task = startScan()

    return scanManager.waitForCompletion(task.taskId)
  }

  function createQuery(taskId: string): CatalogQuery {
    return {
      workspaceId: fixture.workspace.id,

      taskId,

      sortBy: 'name',

      sortDirection: 'asc',

      directoriesFirst: true,

      offset: 0,

      limit: 100
    }
  }

  it('returns null before scanning', () => {
    expect(service.getSummary(fixture.workspace.id)).toBeNull()
  })

  it('does not publish an index while scanning', async () => {
    const task = startScan()

    expect(service.getSummary(fixture.workspace.id)).toBeNull()

    expect(() => {
      service.query(createQuery(task.taskId))
    }).toThrow('File catalog is not ready')

    await scanManager.waitForCompletion(task.taskId)
  })

  it('builds an index after scanning completes', async () => {
    const task = await completeScan()

    const summary = service.getSummary(fixture.workspace.id)

    expect(summary?.taskId).toBe(task.taskId)

    expect(summary?.statistics.totalFiles).toBe(4)

    const page = service.query(createQuery(task.taskId))

    expect(page.total).toBe(7)
  })

  it('reuses the same catalog for repeated queries', async () => {
    const task = await completeScan()

    const spy = vi.spyOn(
      scanManager,

      'getResult'
    )

    service.getSummary(fixture.workspace.id)

    service.query(createQuery(task.taskId))

    service.query(createQuery(task.taskId))

    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('invalidates the old catalog when a new scan starts', async () => {
    const first = await completeScan()

    service.getSummary(fixture.workspace.id)

    const second = startScan()

    expect(service.getSummary(fixture.workspace.id)).toBeNull()

    expect(() => {
      service.query(createQuery(first.taskId))
    }).toThrow('File catalog is not ready')

    await scanManager.waitForCompletion(second.taskId)

    const summary = service.getSummary(fixture.workspace.id)

    expect(summary?.taskId).toBe(second.taskId)

    expect(() => {
      service.query(createQuery(first.taskId))
    }).toThrow('Catalog version has changed')
  })

  it('rejects cached catalog access after authorization is revoked', async () => {
    const task = await completeScan()

    service.getSummary(fixture.workspace.id)

    fixture.manager.close()

    expect(() => {
      service.query(createQuery(task.taskId))
    }).toThrow('Workspace is not authorized')
  })

  it('invalidates old results after reauthorizing the same workspace', async () => {
    const first = await completeScan()

    service.getSummary(fixture.workspace.id)

    fixture.manager.close()

    const reopened = await fixture.manager.openDirectory(fixture.workspaceRoot)

    expect(reopened.id).toBe(fixture.workspace.id)

    expect(service.getSummary(reopened.id)).toBeNull()

    expect(() => {
      service.query(createQuery(first.taskId))
    }).toThrow('File catalog is not ready')

    const second = await completeScan()

    const summary = service.getSummary(reopened.id)

    expect(summary?.taskId).toBe(second.taskId)
  })

  it('does not build indexes for cancelled scans', async () => {
    const task = startScan()

    scanManager.cancel(task.taskId)

    const cancelled = await scanManager.waitForCompletion(task.taskId)

    expect(cancelled.status).toBe('cancelled')

    expect(service.getSummary(fixture.workspace.id)).toBeNull()
  })

  it('preserves partial scan coverage in catalog results', async () => {
    const limitedManager = new ScanManager(
      fixture.guard,

      {
        maxEntries: 1
      }
    )

    const limitedService = new FileCatalogService(
      limitedManager,

      fixture.guard
    )

    try {
      const task = limitedManager.start({
        workspaceId: fixture.workspace.id,

        includeHidden: false
      })

      await limitedManager.waitForCompletion(task.taskId)

      const summary = limitedService.getSummary(fixture.workspace.id)

      expect(summary?.coverage).toBe('partial')

      const page = limitedService.query(createQuery(task.taskId))

      expect(page.coverage).toBe('partial')
    } finally {
      limitedService.clear()

      await limitedManager.waitForIdle()

      limitedManager.dispose()
    }
  })

  it('rejects queries belonging to another workspace', async () => {
    const task = await completeScan()

    try {
      service.query({
        ...createQuery(task.taskId),

        workspaceId: 'd981e102-bd53-42dc-8bcf-5aed10c15c81'
      })

      throw new Error('Expected authorization failure')
    } catch (error) {
      expect(error).toMatchObject({
        code: ErrorCode.PERMISSION_DENIED
      })
    }
  })
})
