import { describe, expect, it, beforeEach, afterEach } from 'vitest'

import { rename, mkdir } from 'node:fs/promises'

import { join } from 'node:path'

import { ScanManager } from '@fileflow/core'

import { ErrorCode, ScanSnapshotSchema } from '@fileflow/protocol'

import { createScanFixture, type ScanFixture } from './scan_fixture'

describe('Scan Manager', () => {
  let fixture: ScanFixture

  let scanManager: ScanManager

  beforeEach(async () => {
    fixture = await createScanFixture()

    scanManager = new ScanManager(fixture.guard)
  })

  afterEach(async () => {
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

  // ---------------------------------------
  // 任务生命周期
  // ---------------------------------------

  it('starts without a current scan task', () => {
    expect(scanManager.getCurrent(fixture.workspace.id)).toBeNull()
  })

  it('starts a scan and publishes its completed result', async () => {
    const initial = startScan()

    expect(initial.status).toBe('running')

    expect(initial.finishedAt).toBeNull()

    const completed = await scanManager.waitForCompletion(initial.taskId)

    expect(completed.status).toBe('completed')

    expect(completed.coverage).toBe('complete')

    expect(completed.finishedAt).not.toBeNull()

    expect(completed.progress.files).toBe(4)

    expect(ScanSnapshotSchema.safeParse(completed).success).toBe(true)

    const result = scanManager.getResult(initial.taskId)

    expect(result.entries).toHaveLength(7)

    expect(scanManager.getCurrent(fixture.workspace.id)?.taskId).toBe(initial.taskId)
  })

  it('rejects concurrent scan tasks', async () => {
    const initial = startScan()

    expect(() => {
      startScan()
    }).toThrow('Another scan is still running')

    await scanManager.waitForCompletion(initial.taskId)
  })

  it('creates a new task ID for a subsequent scan', async () => {
    const first = startScan()

    await scanManager.waitForCompletion(first.taskId)

    const second = startScan()

    expect(second.taskId).not.toBe(first.taskId)

    expect(() => {
      scanManager.getSnapshot(first.taskId)
    }).toThrow('Scan task does not exist')

    await scanManager.waitForCompletion(second.taskId)
  })

  // ---------------------------------------
  // 取消机制
  // ---------------------------------------

  it('transitions from running to cancelled', async () => {
    const initial = startScan()

    const cancelling = scanManager.cancel(initial.taskId)

    expect(cancelling.status).toBe('cancelling')

    const cancelled = await scanManager.waitForCompletion(initial.taskId)

    expect(cancelled.status).toBe('cancelled')

    expect(cancelled.finishedAt).not.toBeNull()

    expect(cancelled.coverage).toBeNull()

    expect(cancelled.error).toBeNull()

    expect(() => {
      scanManager.getResult(initial.taskId)
    }).toThrow('Scan result is not available')
  })

  it('allows another scan after cancellation', async () => {
    const first = startScan()

    scanManager.cancel(first.taskId)

    await scanManager.waitForCompletion(first.taskId)

    const second = startScan()

    const completed = await scanManager.waitForCompletion(second.taskId)

    expect(completed.status).toBe('completed')
  })

  it('does not change completed tasks when cancelled', async () => {
    const initial = startScan()

    await scanManager.waitForCompletion(initial.taskId)

    const snapshot = scanManager.cancel(initial.taskId)

    expect(snapshot.status).toBe('completed')
  })

  // ---------------------------------------
  // 结果管理
  // ---------------------------------------

  it('rejects result access while scanning', async () => {
    const initial = startScan()

    expect(() => {
      scanManager.getResult(initial.taskId)
    }).toThrow('Scan result is not available')

    await scanManager.waitForCompletion(initial.taskId)
  })

  it('protects stored snapshots and entries from mutation', async () => {
    const initial = startScan()

    initial.progress.files = 999

    const completed = await scanManager.waitForCompletion(initial.taskId)

    expect(completed.progress.files).toBe(4)

    const first = scanManager.getResult(initial.taskId)

    first.snapshot.progress.files = 1000

    first.entries[0]!.name = 'modified'

    first.entries.length = 0

    const second = scanManager.getResult(initial.taskId)

    expect(second.snapshot.progress.files).toBe(4)

    expect(second.entries).toHaveLength(7)

    expect(second.entries.some((entry) => entry.name === 'modified')).toBe(false)
  })

  it('publishes partial coverage when resource limits are reached', async () => {
    const limitedManager = new ScanManager(
      fixture.guard,

      {
        maxEntries: 1
      }
    )

    try {
      const task = limitedManager.start({
        workspaceId: fixture.workspace.id,

        includeHidden: false
      })

      const completed = await limitedManager.waitForCompletion(task.taskId)

      expect(completed.status).toBe('completed')

      expect(completed.coverage).toBe('partial')

      expect(completed.progress.entryLimitReached).toBe(true)

      const result = limitedManager.getResult(task.taskId)

      expect(result.snapshot.coverage).toBe('partial')
    } finally {
      await limitedManager.waitForIdle()

      limitedManager.dispose()
    }
  })

  // ---------------------------------------
  // 安全与授权生命周期
  // ---------------------------------------

  it('rejects scan requests without authorization', () => {
    fixture.manager.close()

    expect(() => {
      startScan()
    }).toThrow('Workspace is not authorized')
  })

  it('invalidates completed results after authorization is revoked', async () => {
    const initial = startScan()

    await scanManager.waitForCompletion(initial.taskId)

    fixture.manager.close()

    scanManager.invalidateStale()

    expect(scanManager.getCurrent(fixture.workspace.id)).toBeNull()

    expect(() => {
      scanManager.getResult(initial.taskId)
    }).toThrow('Scan authorization has expired')
  })

  it('invalidates running tasks and allows scanning after reauthorization', async () => {
    const initial = startScan()

    fixture.manager.close()

    scanManager.invalidateStale()

    expect(scanManager.getCurrent(fixture.workspace.id)).toBeNull()

    // 等待旧扫描任务完全停止。
    await scanManager.waitForIdle()

    const reopened = await fixture.manager.openDirectory(fixture.workspaceRoot)

    expect(reopened.id).toBe(fixture.workspace.id)

    expect(() => {
      scanManager.getSnapshot(initial.taskId)
    }).toThrow('Scan authorization has expired')

    const second = startScan()

    const completed = await scanManager.waitForCompletion(second.taskId)

    expect(completed.status).toBe('completed')
  })

  it('fails a scan if the workspace root is replaced', async () => {
    await rename(
      fixture.workspaceRoot,

      join(
        fixture.root,

        'old-workspace'
      )
    )

    await mkdir(fixture.workspaceRoot)

    const initial = startScan()

    const failed = await scanManager.waitForCompletion(initial.taskId)

    expect(failed.status).toBe('failed')

    expect(failed.coverage).toBeNull()

    expect(failed.error?.code).toBe(ErrorCode.CONFLICT)

    expect(() => {
      scanManager.getResult(initial.taskId)
    }).toThrow('Scan result is not available')
  })

  it('rejects new tasks after the service is disposed', async () => {
    startScan()

    // 在 dispose 前捕获正在运行任务的完成 Promise。
    const pending = scanManager.waitForIdle()

    scanManager.dispose()

    await pending

    expect(() => {
      startScan()
    }).toThrow('Scan manager is closed')
  })
})
