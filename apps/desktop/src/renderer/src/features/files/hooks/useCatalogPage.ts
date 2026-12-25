import { useEffect, useState } from 'react'
import type { CatalogPage, Result } from '@fileflow/protocol'
import { queryCatalog } from '../../../shared/api/discovery'
import { selectDashboardSummary } from '../../../shared/design/dashboard_model'
import { useWorkspaceStore } from '../../workspace/store'
import { useDiscoveryStore } from '../store'
import {
  executeCatalogRequest,
  matchesCatalogRequest,
  type CatalogRequest
} from '../catalog_view_model'

/** Value-keyed requests avoid a dependency on manual callback memoization. */
export function useCatalogPage(request: CatalogRequest | null): {
  loading: boolean
  result: Result<CatalogPage> | null
} {
  const key = request ? JSON.stringify(request) : null
  const [state, setState] = useState<{ key: string; result: Result<CatalogPage> } | null>(null)
  useEffect(() => {
    if (key === null) return
    // Only parses a locally serialized, typed request, never external input.
    const currentRequest = JSON.parse(key) as CatalogRequest
    let active = true
    function isCurrent(): boolean {
      if (!active) return false
      const workspace = useWorkspaceStore.getState()
      const discovery = useDiscoveryStore.getState()
      const summary = selectDashboardSummary(
        workspace.snapshot.status,
        workspace.snapshot.workspace?.id ?? null,
        workspace.busy,
        discovery.scope,
        discovery.scan,
        discovery.busy === 'start' ? null : discovery.summary
      )
      return matchesCatalogRequest(currentRequest, discovery.scope?.generation, summary)
    }
    void executeCatalogRequest(currentRequest, queryCatalog, isCurrent).then((result) => {
      if (result && isCurrent()) setState({ key, result })
    })
    return () => {
      active = false
    }
  }, [key])
  return {
    loading: key !== null && state?.key !== key,
    result: key !== null && state?.key === key ? state.result : null
  }
}
