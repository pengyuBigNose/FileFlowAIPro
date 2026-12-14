/** Reject stale summaries before displaying any aggregate metadata. */
export interface DashboardScope {
  workspaceId: string
}

interface DashboardScan extends DashboardScope {
  taskId: string
  status: string
  coverage: string | null
}

interface DashboardSummary extends DashboardScope {
  taskId: string
  coverage: string
}

export function selectDashboardSummary<T extends DashboardSummary>(
  workspaceStatus: string,
  workspaceId: string | null,
  workspaceBusy: string | null,
  scope: DashboardScope | null,
  scan: DashboardScan | null,
  summary: T | null
): T | null {
  if (
    workspaceStatus !== 'authorized' ||
    workspaceId === null ||
    workspaceBusy === 'select' ||
    workspaceBusy === 'close' ||
    !scope ||
    scope.workspaceId !== workspaceId ||
    !scan ||
    scan.workspaceId !== workspaceId ||
    scan.status !== 'completed' ||
    !summary ||
    summary.workspaceId !== workspaceId ||
    summary.taskId !== scan.taskId ||
    summary.coverage !== scan.coverage
  ) {
    return null
  }
  return summary
}
