import type {
  CatalogPage,
  CatalogQuery,
  CatalogSortDirection,
  CatalogSortField,
  CatalogSummary,
  FileCategory,
  Result,
  ScanSnapshot
} from '@fileflow/protocol'

export const CATALOG_PAGE_SIZES = [25, 50, 100, 200] as const
export const DEFAULT_CATALOG_PAGE_SIZE = 50
export const SEARCH_DEBOUNCE_MS = 300

export interface CatalogFilters {
  search: string
  extension: string
  category: FileCategory | 'all' | 'files'
  minSize: number | null
  maxSize: number | null
  sortBy: CatalogSortField
  sortDirection: CatalogSortDirection
  directoriesFirst: boolean
  offset: number
  limit: number
}

export function defaultCatalogFilters(): CatalogFilters {
  return {
    search: '',
    extension: '',
    category: 'all',
    minSize: null,
    maxSize: null,
    sortBy: 'name',
    sortDirection: 'asc',
    directoriesFirst: true,
    offset: 0,
    limit: DEFAULT_CATALOG_PAGE_SIZE
  }
}

export function normalizeExtension(value: string): string {
  return value.trim().replace(/^\./, '').toLowerCase()
}

export function validExtension(value: string): boolean {
  const extension = normalizeExtension(value)
  return (
    (value.trim() === '' || extension !== '') &&
    extension.length <= 255 &&
    !/[./\\:]/.test(extension) &&
    !extension.includes('\0')
  )
}

export function validSizeRange(min: number | null, max: number | null): boolean {
  const valid = (value: number | null): boolean =>
    value === null || (Number.isSafeInteger(value) && value >= 0)
  return valid(min) && valid(max) && (min === null || max === null || min <= max)
}

export function changeFilters(
  filters: CatalogFilters,
  update: Partial<CatalogFilters>
): CatalogFilters {
  return { ...filters, ...update, offset: 0 }
}

export function changePage(
  filters: CatalogFilters,
  page: number,
  limit: number,
  total: number
): CatalogFilters {
  if (
    !CATALOG_PAGE_SIZES.some((size) => size === limit) ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(total) ||
    total < 0
  )
    return filters
  if (limit !== filters.limit) return { ...filters, limit, offset: 0 }
  const last = Math.max(1, Math.ceil(total / limit))
  return { ...filters, offset: (Math.min(page, last) - 1) * limit }
}

export interface CatalogRequest {
  query: CatalogQuery
  coverage: CatalogSummary['coverage']
  generation: number
  revision: number
}

export function buildCatalogRequest(
  summary: Pick<CatalogSummary, 'workspaceId' | 'taskId' | 'coverage'>,
  generation: number,
  filters: CatalogFilters,
  revision: number
): CatalogRequest | null {
  if (
    !validExtension(filters.extension) ||
    !validSizeRange(filters.minSize, filters.maxSize) ||
    filters.search.length > 256 ||
    !CATALOG_PAGE_SIZES.some((size) => size === filters.limit) ||
    !Number.isSafeInteger(filters.offset) ||
    filters.offset < 0 ||
    filters.offset % filters.limit !== 0
  )
    return null
  return {
    generation,
    revision,
    coverage: summary.coverage,
    query: {
      workspaceId: summary.workspaceId,
      taskId: summary.taskId,
      search: filters.search,
      extension: normalizeExtension(filters.extension) || undefined,
      kind: filters.category === 'files' ? 'file' : undefined,
      category:
        filters.category === 'all' || filters.category === 'files' ? undefined : filters.category,
      minSize: filters.minSize ?? undefined,
      maxSize: filters.maxSize ?? undefined,
      sortBy: filters.sortBy,
      sortDirection: filters.sortDirection,
      directoriesFirst: filters.directoriesFirst,
      offset: filters.offset,
      limit: filters.limit
    }
  }
}

export function matchesCatalogRequest(
  request: CatalogRequest,
  generation: number | undefined,
  summary: Pick<CatalogSummary, 'workspaceId' | 'taskId' | 'coverage'> | null
): boolean {
  return (
    summary !== null &&
    request.generation === generation &&
    request.query.workspaceId === summary.workspaceId &&
    request.query.taskId === summary.taskId &&
    request.coverage === summary.coverage
  )
}

export function matchesCatalogPage(page: CatalogPage, request: CatalogRequest): boolean {
  const { query, coverage } = request
  const expectedCount = Math.min(query.limit, Math.max(0, page.total - query.offset))
  const next = query.offset + expectedCount < page.total ? query.offset + expectedCount : null
  return (
    page.workspaceId === query.workspaceId &&
    page.taskId === query.taskId &&
    page.coverage === coverage &&
    page.offset === query.offset &&
    page.limit === query.limit &&
    Number.isSafeInteger(page.total) &&
    page.total >= 0 &&
    page.entries.length === expectedCount &&
    page.nextOffset === next &&
    page.entries.every(
      (entry) =>
        entry.workspaceId === query.workspaceId &&
        (query.kind === undefined || entry.kind === query.kind) &&
        (query.category === undefined || entry.category === query.category)
    ) &&
    new Set(page.entries.map((entry) => entry.relativePath)).size === page.entries.length
  )
}

/** Null means the request is no longer current; the caller must not publish a result. */
export async function executeCatalogRequest(
  request: CatalogRequest,
  invoke: (query: CatalogQuery) => Promise<Result<CatalogPage>>,
  isCurrent: () => boolean
): Promise<Result<CatalogPage> | null> {
  if (!isCurrent()) return null
  try {
    const response = await invoke(request.query)
    if (!isCurrent()) return null
    if (response.success && !matchesCatalogPage(response.data, request)) {
      return {
        success: false,
        error: { code: 'CONFLICT', message: 'Catalog response does not match request' }
      }
    }
    return response
  } catch {
    return isCurrent()
      ? { success: false, error: { code: 'INTERNAL_ERROR', message: 'Catalog request failed' } }
      : null
  }
}

export function scanPollDelay(status: ScanSnapshot['status'] | undefined): number {
  return status === 'running' || status === 'cancelling' ? 500 : 2500
}

/** Average enumeration throughput, not an ETA or scan completion percentage. */
export function scanEntriesPerSecond(examined: number, elapsedMs: number): number | null {
  return Number.isFinite(examined) &&
    examined >= 0 &&
    Number.isFinite(elapsedMs) &&
    elapsedMs >= 1000
    ? (examined * 1000) / elapsedMs
    : null
}
