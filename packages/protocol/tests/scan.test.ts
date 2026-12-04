import { describe, expect, it } from 'vitest'

import {
  ScanOptionsSchema,
  ScanStartRequestSchema,
  ScanSnapshotSchema,
  ScanTaskRequestSchema,
  type ScanSnapshot
} from '@fileflow/protocol'

const workspaceId = '8db1c6a2-81e6-4f47-9fa4-f1d527bb7ef9'

const taskId = 'd981e102-bd53-42dc-8bcf-5aed10c15c81'

const running: ScanSnapshot = {
  taskId,

  workspaceId,

  includeHidden: false,

  status: 'running',

  coverage: null,

  startedAt: '2026-12-03T08:00:00.000Z',

  finishedAt: null,

  error: null,

  progress: {
    examinedEntries: 0,

    files: 0,

    directories: 0,

    scannedDirectories: 0,

    hiddenSkipped: 0,

    depthLimitedDirectories: 0,

    entryLimitReached: false,

    currentDirectory: null,

    elapsedMs: 0,

    issues: []
  }
}

describe('Scan Protocol', () => {
  it('accepts valid scan options', () => {
    expect(
      ScanOptionsSchema.safeParse({
        workspaceId,

        includeHidden: false
      }).success
    ).toBe(true)
  })

  it('rejects unsupported request fields', () => {
    expect(
      ScanOptionsSchema.safeParse({
        workspaceId,

        includeHidden: false,

        absolutePath: 'C:/Windows',

        concurrency: 1000
      }).success
    ).toBe(false)
  })

  it('accepts the scan start IPC tuple', () => {
    expect(
      ScanStartRequestSchema.safeParse([
        {
          workspaceId,

          includeHidden: true
        }
      ]).success
    ).toBe(true)
  })

  it('rejects invalid task identifiers', () => {
    expect(ScanTaskRequestSchema.safeParse(['invalid-task']).success).toBe(false)
  })

  it('accepts a running scan snapshot', () => {
    expect(ScanSnapshotSchema.safeParse(running).success).toBe(true)
  })

  it('rejects negative progress counters', () => {
    expect(
      ScanSnapshotSchema.safeParse({
        ...running,

        progress: {
          ...running.progress,

          files: -1
        }
      }).success
    ).toBe(false)
  })

  it('rejects completed scans without completion time', () => {
    expect(
      ScanSnapshotSchema.safeParse({
        ...running,

        status: 'completed',

        coverage: 'complete'
      }).success
    ).toBe(false)
  })

  it('accepts completed scans with partial coverage', () => {
    expect(
      ScanSnapshotSchema.safeParse({
        ...running,

        status: 'completed',

        coverage: 'partial',

        finishedAt: '2026-12-03T08:01:00.000Z',

        progress: {
          ...running.progress,

          entryLimitReached: true
        }
      }).success
    ).toBe(true)
  })

  it('rejects complete coverage after truncation', () => {
    expect(
      ScanSnapshotSchema.safeParse({
        ...running,

        status: 'completed',

        coverage: 'complete',

        finishedAt: '2026-12-03T08:01:00.000Z',

        progress: {
          ...running.progress,

          entryLimitReached: true
        }
      }).success
    ).toBe(false)
  })

  it('rejects failed scans without an error', () => {
    expect(
      ScanSnapshotSchema.safeParse({
        ...running,

        status: 'failed',

        finishedAt: '2026-12-03T08:01:00.000Z'
      }).success
    ).toBe(false)
  })
})
