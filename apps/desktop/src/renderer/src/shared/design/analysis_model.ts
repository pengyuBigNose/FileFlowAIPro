import type {
  CatalogSummary,
  CatalogQuery,
  CatalogPage,
  RegularFileCategory
} from '@fileflow/protocol'

export type AnalysisTarget =
  { mode: 'largest' } | { mode: 'category'; category: RegularFileCategory }
export type CatalogIntent = AnalysisTarget & {
  workspaceId: string
  taskId: string
  generation: number
}

export function createCatalogIntent(
  summary: CatalogSummary,
  generation: number,
  target: AnalysisTarget
): CatalogIntent {
  return { ...target, workspaceId: summary.workspaceId, taskId: summary.taskId, generation }
}

export function resolveCatalogIntent(
  intent: CatalogIntent | null,
  generation: number,
  summary: CatalogSummary | null
): CatalogIntent | null {
  return intent &&
    summary &&
    intent.generation === generation &&
    intent.workspaceId === summary.workspaceId &&
    intent.taskId === summary.taskId
    ? intent
    : null
}

export function initialCatalogFilters(intent: CatalogIntent | null): {
  category: RegularFileCategory | 'all' | 'files'
  sortBy: 'name' | 'size'
  sortDirection: 'asc' | 'desc'
  directoriesFirst: boolean
} {
  if (intent?.mode === 'largest')
    return { category: 'files', sortBy: 'size', sortDirection: 'desc', directoriesFirst: false }
  return {
    category: intent?.mode === 'category' ? intent.category : 'all',
    sortBy: 'name',
    sortDirection: 'asc',
    directoriesFirst: true
  }
}

export function largestFilesQuery(
  summary: Pick<CatalogSummary, 'workspaceId' | 'taskId'>
): CatalogQuery {
  return {
    workspaceId: summary.workspaceId,
    taskId: summary.taskId,
    kind: 'file',
    sortBy: 'size',
    sortDirection: 'desc',
    directoriesFirst: false,
    offset: 0,
    limit: 8
  }
}

export function matchesAnalysisPage(page: CatalogPage, summary: CatalogSummary): boolean {
  return (
    page.workspaceId === summary.workspaceId &&
    page.taskId === summary.taskId &&
    page.coverage === summary.coverage &&
    page.offset === 0 &&
    page.limit === 8 &&
    page.entries.every(
      (entry) => entry.workspaceId === summary.workspaceId && entry.kind === 'file'
    )
  )
}

const CATEGORY_COLORS: Record<RegularFileCategory, string> = {
  document: '#527fe2',
  image: '#269c95',
  audio: '#d183b4',
  video: '#937bd3',
  archive: '#bc8b3d',
  spreadsheet: '#4c9b64',
  presentation: '#d47755',
  code: '#647bd7',
  data: '#32a4c7',
  executable: '#c76c7a',
  other: '#8997ad'
}

export function categoryMetrics(statistics: CatalogSummary['statistics']): Array<{
  category: RegularFileCategory
  count: number
  totalBytes: string
  countPercent: number
  bytePercent: number
  color: string
}> {
  const totalBytes = BigInt(statistics.totalBytes)
  return statistics.categories
    .filter((entry) => entry.count > 0)
    .map((entry) => ({
      ...entry,
      countPercent: statistics.totalFiles > 0 ? (entry.count / statistics.totalFiles) * 100 : 0,
      bytePercent:
        totalBytes > 0n ? Number((BigInt(entry.totalBytes) * 10000n) / totalBytes) / 100 : 0,
      color: CATEGORY_COLORS[entry.category]
    }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
}

/** Split duration into numeric parts; the UI formats values using shared i18n resources. */
export function getElapsedParts(
  ms: number
): { kind: 'seconds'; seconds: number } | { kind: 'minutes'; minutes: number; seconds: number } {
  if (ms < 60_000) return { kind: 'seconds', seconds: ms / 1000 }
  const seconds = Math.floor(ms / 1000)
  return { kind: 'minutes', minutes: Math.floor(seconds / 60), seconds: seconds % 60 }
}
