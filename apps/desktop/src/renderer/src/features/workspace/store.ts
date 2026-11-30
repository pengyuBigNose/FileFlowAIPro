import { create } from 'zustand'
import type { Workspace, AppError, Result } from '@fileflow/protocol'
import * as workspaceAPI from '../../shared/api/workspace'

type WorkspaceOperation = 'load' | 'select' | 'close'

interface WorkspaceStore {
  workspace: Workspace | null
  busy: WorkspaceOperation | null
  error: AppError | null
  load: () => Promise<void>
  selectDirectory: () => Promise<boolean>
  closeWorkspace: () => Promise<void>
}

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => {
  /**
   * 执行一次 Workspace 操作。
   */
  async function run(
    operation: WorkspaceOperation,
    request: () => Promise<Result<Workspace | null>>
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
        set({
          error: result.error
        })
        return false
      }

      // 取消目录选择时保留之前的工作空间。
      if (operation === 'select' && result.data === null) {
        return false
      }
      set({
        workspace: result.data
      })
      return true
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
    workspace: null,
    busy: null,
    error: null,
    load: async (): Promise<void> => {
      await run('load', workspaceAPI.getCurrentWorkspace)
    },
    selectDirectory: (): Promise<boolean> => {
      return run('select', workspaceAPI.selectDirectory)
    },
    closeWorkspace: async (): Promise<void> => {
      await run('close', workspaceAPI.closeWorkspace)
    }
  }
})
