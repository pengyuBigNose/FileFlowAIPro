import { create } from 'zustand'
import type { WorkspaceSnapshot, AppError, Result } from '@fileflow/protocol'
import * as workspaceAPI from '../../shared/api/workspace'

type WorkspaceOperation = 'load' | 'select' | 'close'

interface WorkspaceStore {
  snapshot: WorkspaceSnapshot
  busy: WorkspaceOperation | null
  error: AppError | null
  load: () => Promise<void>
  selectDirectory: () => Promise<boolean>
  openRecent: (id: string) => Promise<boolean>
  closeWorkspace: () => Promise<void>
}

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => {
  /**
   * 执行一次 Workspace 操作。
   */
  async function run<T>(
    operation: WorkspaceOperation,
    request: () => Promise<Result<T>>,
    apply: (data: T) => boolean
  ): Promise<boolean> {
    if (get().busy !== null) {
      return false
    }
    set({
      busy: operation,
      error: null
    })
    try {
      const result = await request()
      if (!result.success) {
        // 关闭失败时可能已经撤销内存授权，
        // 因此重新查询 Core 的实际状态。
        if (operation === 'close') {
          const current = await workspaceAPI.getCurrentWorkspace()
          if (current.success) {
            set({
              snapshot: current.data
            })
          }
        }
        set({
          error: result.error
        })
        return false
      }
      return apply(result.data)
    } catch {
      set({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Workspace operation failed'
        }
      })
      return false
    } finally {
      set({
        busy: null
      })
    }
  }

  return {
    snapshot: {
      status: 'empty',
      workspace: null,
      recent: []
    },
    busy: null,
    error: null,
    load: async (): Promise<void> => {
      await run('load', workspaceAPI.getCurrentWorkspace, (snapshot): boolean => {
        set({ snapshot })
        return true
      })
    },
    selectDirectory: (): Promise<boolean> => {
      return run('select', workspaceAPI.selectDirectory, (selection): boolean => {
        set({ snapshot: selection.snapshot })
        return selection.selected
      })
    },
    openRecent: (id): Promise<boolean> => {
      return run(
        'select',
        () => workspaceAPI.openRecentWorkspace(id),
        (selection): boolean => {
          set({
            snapshot: selection.snapshot
          })
          return selection.selected
        }
      )
    },
    closeWorkspace: async (): Promise<void> => {
      await run('close', workspaceAPI.closeWorkspace, (snapshot): boolean => {
        set({ snapshot })
        return true
      })
    }
  }
})
