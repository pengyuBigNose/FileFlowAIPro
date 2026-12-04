import { useEffect, useState } from 'react'

import type { Result } from '@fileflow/protocol'

type Request<T> = () => Promise<Result<T>>

interface RequestState<T> {
  request: Request<T>

  result: Result<T>
}

interface RequestView<T> {
  loading: boolean

  result: Result<T> | null
}

/**
 * 只有属于当前请求的响应才允许显示。
 *
 * 组件卸载或请求条件变化时忽略旧响应。
 */
export function useDiscoveryRequest<T>(request: Request<T> | null): RequestView<T> {
  const [state, setState] = useState<RequestState<T> | null>(null)

  useEffect(() => {
    if (!request) {
      return
    }

    let active = true

    async function execute(): Promise<void> {
      if (!request) {
        return
      }

      try {
        const result = await request()

        if (active) {
          setState({
            request,
            result
          })
        }
      } catch {
        if (active) {
          setState({
            request,
            result: {
              success: false,
              error: {
                code: 'INTERNAL_ERROR',
                message: 'Discovery request failed'
              }
            }
          })
        }
      }
    }

    void execute()

    return (): void => {
      active = false
    }
  }, [request])

  if (!request) {
    return {
      loading: false,
      result: null
    }
  }

  if (state?.request !== request) {
    return {
      loading: true,
      result: null
    }
  }

  return {
    loading: false,
    result: state.result
  }
}
