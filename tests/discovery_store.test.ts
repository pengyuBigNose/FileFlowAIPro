import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'

import type {
  Workspace,
  ScanSnapshot,
  CatalogSummary,
  Result
} from '../packages/protocol/dist/index.js'

import * as discoveryAPI from '../apps/desktop/src/renderer/src/shared/api/discovery'

import { useWorkspaceStore } from '../apps/desktop/src/renderer/src/features/workspace/store'

import { useDiscoveryStore } from '../apps/desktop/src/renderer/src/features/files/store'

vi.mock(
  '../apps/desktop/src/renderer/src/shared/api/discovery',

  () => ({
    getCurrentScan: vi.fn(),
    getCatalogSummary: vi.fn(),
    startScan: vi.fn(),
    cancelScan: vi.fn()
  })
)

const workspace: Workspace = {
  id: '8db1c6a2-81e6-4f47-9fa4-f1d527bb7ef9',

  name: 'Research',

  rootPath: 'D:/Research',

  createdAt: '2026-12-01T08:00:00.000Z'
}

const taskId = 'd981e102-bd53-42dc-8bcf-5aed10c15c81'

const running: ScanSnapshot = {
  taskId,

  workspaceId: workspace.id,

  includeHidden: false,

  status: 'running',

  coverage: null,

  startedAt: '2026-12-04T08:00:00.000Z',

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

const completed: ScanSnapshot = {
  ...running,

  status: 'completed',

  coverage: 'complete',

  finishedAt: '2026-12-04T08:01:00.000Z'
}

const summary: CatalogSummary = {
  workspaceId: workspace.id,

  taskId,

  coverage: 'complete',

  includeHidden: false,

  scannedAt: '2026-12-04T08:01:00.000Z',

  statistics: {
    totalEntries: 0,
    totalFiles: 0,
    totalDirectories: 0,
    totalBytes: '0',
    hiddenEntries: 0,
    categories: []
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void

  const promise = new Promise<T>((callback) => {
    resolve = callback
  })

  return {
    promise,
    resolve
  }
}

function authorizeWorkspace(): void {
  useWorkspaceStore.setState({
    snapshot: {
      status: 'authorized',
      workspace,
      recent: [workspace]
    },

    busy: null
  })
}

function clearWorkspace(): void {
  useWorkspaceStore.setState({
    snapshot: {
      status: 'empty',
      workspace: null,
      recent: []
    },

    busy: null
  })
}

describe('Discovery Store', () => {
  beforeEach(() => {
    vi.resetAllMocks()

    clearWorkspace()

    authorizeWorkspace()
  })

  afterEach(() => {
    clearWorkspace()
  })

  it('creates a discovery scope for an authorized workspace', () => {
    expect(useDiscoveryStore.getState().scope?.workspaceId).toBe(workspace.id)
  })

  it('does not start scans without authorization', async () => {
    clearWorkspace()

    await useDiscoveryStore.getState().startScan(false)

    expect(discoveryAPI.startScan).not.toHaveBeenCalled()
  })

  it('does not run overlapping scan polling requests', async () => {
    const pending = deferred<Result<ScanSnapshot | null>>()

    vi.mocked(discoveryAPI.getCurrentScan).mockReturnValueOnce(pending.promise)

    const first = useDiscoveryStore.getState().refreshScan()

    await useDiscoveryStore.getState().refreshScan()

    expect(discoveryAPI.getCurrentScan).toHaveBeenCalledTimes(1)

    pending.resolve({
      success: true,
      data: running
    })

    await first
  })

  it('invalidates the scope during workspace selection', () => {
    const original = useDiscoveryStore.getState().scope

    useWorkspaceStore.setState({
      busy: 'select'
    })

    expect(useDiscoveryStore.getState().scope).toBeNull()

    useWorkspaceStore.setState({
      busy: null
    })

    const latest = useDiscoveryStore.getState().scope

    expect(latest?.workspaceId).toBe(original?.workspaceId)

    expect(latest?.generation).not.toBe(original?.generation)
  })

  it('discards stale responses without clearing a new request', async () => {
    const oldResponse = deferred<Result<ScanSnapshot | null>>()

    const newResponse = deferred<Result<ScanSnapshot | null>>()

    vi.mocked(discoveryAPI.getCurrentScan)
      .mockReturnValueOnce(oldResponse.promise)
      .mockReturnValueOnce(newResponse.promise)

    const oldRequest = useDiscoveryStore.getState().refreshScan()

    // 模拟同一 Workspace 重新授权。
    useWorkspaceStore.setState({
      busy: 'select'
    })

    useWorkspaceStore.setState({
      busy: null
    })

    const newRequest = useDiscoveryStore.getState().refreshScan()

    oldResponse.resolve({
      success: true,
      data: running
    })

    await oldRequest

    expect(useDiscoveryStore.getState().scan).toBeNull()

    expect(useDiscoveryStore.getState().busy).toBe('refresh')

    newResponse.resolve({
      success: true,
      data: null
    })

    await newRequest

    expect(useDiscoveryStore.getState().busy).toBeNull()
  })

  it('loads and reuses statistics for the same scan version', async () => {
    vi.mocked(discoveryAPI.getCurrentScan).mockResolvedValue({
      success: true,
      data: completed
    })

    vi.mocked(discoveryAPI.getCatalogSummary).mockResolvedValue({
      success: true,
      data: summary
    })

    await useDiscoveryStore.getState().refreshScan()

    await useDiscoveryStore.getState().refreshScan()

    expect(useDiscoveryStore.getState().summary?.taskId).toBe(taskId)

    expect(discoveryAPI.getCatalogSummary).toHaveBeenCalledTimes(1)
  })

  it('rejects statistics from another scan version', async () => {
    vi.mocked(discoveryAPI.getCurrentScan).mockResolvedValue({
      success: true,
      data: completed
    })

    vi.mocked(discoveryAPI.getCatalogSummary).mockResolvedValue({
      success: true,

      data: {
        ...summary,

        taskId: 'a18f36cb-dae7-4ab2-9a44-b3da91e91234'
      }
    })

    await useDiscoveryStore.getState().refreshScan()

    expect(useDiscoveryStore.getState().summary).toBeNull()
  })
})
