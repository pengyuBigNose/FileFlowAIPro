'文件管理状态'
import { create } from 'zustand'
import type { AppError, Result, ScanSnapshot, CatalogSummary } from '@fileflow/protocol'

import * as discoveryAPI from '../../shared/api/discovery'
import { useWorkspaceStore } from '../workspace/store'

export interface DiscoveryScope {
  readonly workspaceId: string
  readonly generation: number
}

type ScanOperation = 'refresh' | 'start' | 'cancel'

interface DiscoveryStore {
  scope: DiscoveryScope | null
  scan: ScanSnapshot | null
  summary: CatalogSummary | null
  busy: ScanOperation | null
  error: AppError | null
  syncWorkspace: () => void
  refreshScan: () => Promise<void>
  startScan: (includeHidden: boolean) => Promise<void>
  cancelScan: () => Promise<void>
}

let generation = 0

/**
 * 只有已经授权且没有正在切换、关闭的工作空间
 * 才能成为当前文件业务范围。
 */
function getWorkspaceId(): string | null {
  const state = useWorkspaceStore.getState()

  if (state.busy === 'select' || state.busy === 'close') {
    return null
  }

  if (state.snapshot.status !== 'authorized') {
    return null
  }

  return state.snapshot.workspace?.id ?? null
}

export const useDiscoveryStore = create<DiscoveryStore>((set, get) => {
  async function run(
    operation: ScanOperation,
    request: () => Promise<Result<ScanSnapshot | null>>
  ): Promise<void> {
    const scope = get().scope

    if (!scope || get().busy !== null) {
      return
    }

    set({
      busy: operation,
      error: null
    })

    try {
      const result = await request()

      // 工作空间切换后不接收旧请求结果。
      if (get().scope !== scope) {
        return
      }

      if (!result.success) {
        set({
          error: result.error,
          scan: null,
          summary: null
        })

        return
      }

      const scan = result.data

      const previousSummary = get().summary

      const summary =
        scan?.status === 'completed' && previousSummary?.taskId === scan.taskId
          ? previousSummary
          : null

      set({
        scan,
        summary
      })

      if (scan?.status === 'completed' && !summary) {
        const response = await discoveryAPI.getCatalogSummary(scope.workspaceId)

        if (get().scope !== scope) {
          return
        }

        if (!response.success) {
          set({
            error: response.error
          })

          return
        }

        // 统计数据必须属于同一个扫描版本。
        if (response.data?.taskId === scan.taskId) {
          set({
            summary: response.data
          })
        } else {
          set({
            scan: null,
            summary: null
          })
        }
      }
    } catch {
      if (get().scope === scope) {
        set({
          scan: null,
          summary: null,

          error: {
            code: 'INTERNAL_ERROR',
            message: 'Discovery request failed'
          }
        })
      }
    } finally {
      // 旧请求结束时不得清除新请求的 busy 状态。
      if (get().scope === scope) {
        set({
          busy: null
        })
      }
    }
  }

  return {
    scope: null,

    scan: null,

    summary: null,

    busy: null,

    error: null,

    syncWorkspace: (): void => {
      const workspaceId = getWorkspaceId()

      if ((get().scope?.workspaceId ?? null) === workspaceId) {
        return
      }

      set({
        scope: workspaceId
          ? Object.freeze({
              workspaceId,
              generation: ++generation
            })
          : null,

        scan: null,

        summary: null,

        busy: null,

        error: null
      })
    },

    refreshScan: async (): Promise<void> => {
      const scope = get().scope

      if (!scope) {
        return
      }

      await run(
        'refresh',

        () => discoveryAPI.getCurrentScan(scope.workspaceId)
      )
    },

    startScan: async (includeHidden): Promise<void> => {
      const scope = get().scope

      if (!scope) {
        return
      }

      await run(
        'start',

        () =>
          discoveryAPI.startScan({
            workspaceId: scope.workspaceId,
            includeHidden
          })
      )
    },

    cancelScan: async (): Promise<void> => {
      const scan = get().scan

      if (!scan || scan.status !== 'running') {
        return
      }

      await run(
        'cancel',

        () => discoveryAPI.cancelScan(scan.taskId)
      )
    }
  }
})

// 监听现有 Workspace Store，不需要修改它的接口。
const unsubscribeWorkspace = useWorkspaceStore.subscribe(() => {
  useDiscoveryStore.getState().syncWorkspace()
})

useDiscoveryStore.getState().syncWorkspace()

// 开发环境热更新时释放旧订阅。
if (import.meta.hot) {
  import.meta.hot.dispose(unsubscribeWorkspace)
}
