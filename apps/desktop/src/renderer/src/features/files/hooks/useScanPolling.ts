import { useEffect } from 'react'
import { useDiscoveryStore } from '../store'
import { scanPollDelay } from '../catalog_view_model'

/** Poll after the previous request finishes, rather than queueing overlapping intervals. */
export function useScanPolling(): void {
  const workspaceId = useDiscoveryStore((state) => state.scope?.workspaceId)
  const generation = useDiscoveryStore((state) => state.scope?.generation)

  useEffect(() => {
    if (workspaceId === undefined || generation === undefined) return
    let active = true
    let timer: number | undefined
    function isCurrent(): boolean {
      const scope = useDiscoveryStore.getState().scope
      return (
        active &&
        scope !== null &&
        scope.workspaceId === workspaceId &&
        scope.generation === generation
      )
    }
    async function poll(): Promise<void> {
      if (!isCurrent()) return
      try {
        await useDiscoveryStore.getState().refreshScan()
      } finally {
        if (isCurrent()) {
          timer = window.setTimeout(() => {
            void poll()
          }, scanPollDelay(useDiscoveryStore.getState().scan?.status))
        }
      }
    }
    void poll()
    return () => {
      active = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [workspaceId, generation])
}
