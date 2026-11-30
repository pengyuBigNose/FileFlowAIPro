import { useEffect } from 'react'
import { create } from 'zustand'

import type { AppError, RuntimeInfo } from '@fileflow/protocol'

import { getRuntimeInfo } from '../api/desktop'

/**
 * Core 运行时状态。
 */
type RuntimeState =
  | {
      status: 'idle'
    }
  | {
      status: 'loading'
    }
  | {
      status: 'connected'
      info: RuntimeInfo
    }
  | {
      status: 'error'
      error: AppError
    }

/**
 * Runtime Store。
 */
interface RuntimeStore {
  state: RuntimeState

  load: (force?: boolean) => Promise<void>
}

/**
 * 全局共享 Runtime Store。
 */
const useRuntimeStore = create<RuntimeStore>((set, get) => ({
  state: {
    status: 'idle'
  },

  load: async (force = false): Promise<void> => {
    const currentStatus = get().state.status

    // 防止多个组件同时发起重复请求。
    if (currentStatus === 'loading') {
      return
    }

    // 已经加载过时，默认使用现有状态。
    if (!force && currentStatus !== 'idle') {
      return
    }

    set({
      state: {
        status: 'loading'
      }
    })

    try {
      const result = await getRuntimeInfo()

      if (result.success) {
        set({
          state: {
            status: 'connected',
            info: result.data
          }
        })
      } else {
        set({
          state: {
            status: 'error',
            error: result.error
          }
        })
      }
    } catch {
      set({
        state: {
          status: 'error',
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Failed to communicate with FileFlow Core'
          }
        }
      })
    }
  }
}))

interface UseRuntimeInfoResult {
  state: RuntimeState

  refresh: () => void
}

/**
 * React 运行时信息 Hook。
 */
export function useRuntimeInfo(): UseRuntimeInfoResult {
  const state = useRuntimeStore((store) => store.state)

  const load = useRuntimeStore((store) => store.load)

  useEffect(() => {
    void load()
  }, [load])

  return {
    state,

    refresh: (): void => {
      void load(true)
    }
  }
}
