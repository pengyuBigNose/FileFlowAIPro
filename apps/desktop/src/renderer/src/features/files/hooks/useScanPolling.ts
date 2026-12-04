import { useEffect } from 'react'

import { useDiscoveryStore } from '../store'

const POLL_INTERVAL_MS = 500

export function useScanPolling(): void {
  const scope = useDiscoveryStore((state) => state.scope)

  const refreshScan = useDiscoveryStore((state) => state.refreshScan)

  useEffect(() => {
    if (!scope) {
      return
    }

    void refreshScan()

    const timer = window.setInterval(() => {
      void refreshScan()
    }, POLL_INTERVAL_MS)

    return (): void => {
      window.clearInterval(timer)
    }
  }, [scope, refreshScan])
}
