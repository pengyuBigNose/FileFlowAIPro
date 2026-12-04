import type {
  Result,
  DirectoryQuery,
  DirectoryListing,
  ScanOptions,
  ScanSnapshot,
  CatalogQuery,
  CatalogLookup,
  CatalogPage,
  CatalogSummary,
  FileEntry
} from '@fileflow/protocol'

type DesktopAPI = Window['fileflow']

async function invoke<T>(request: (api: DesktopAPI) => Promise<Result<T>>): Promise<Result<T>> {
  try {
    const api = window.fileflow

    if (!api) {
      return {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Desktop IPC bridge is unavailable'
        }
      }
    }

    return await request(api)
  } catch {
    return {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Discovery IPC request failed'
      }
    }
  }
}

export function listDirectory(query: DirectoryQuery): Promise<Result<DirectoryListing>> {
  return invoke((api) => api.files.listDirectory(query))
}

export function startScan(options: ScanOptions): Promise<Result<ScanSnapshot>> {
  return invoke((api) => api.scan.start(options))
}

export function getCurrentScan(workspaceId: string): Promise<Result<ScanSnapshot | null>> {
  return invoke((api) => api.scan.getCurrent(workspaceId))
}

export function getScanSnapshot(taskId: string): Promise<Result<ScanSnapshot>> {
  return invoke((api) => api.scan.getSnapshot(taskId))
}

export function cancelScan(taskId: string): Promise<Result<ScanSnapshot>> {
  return invoke((api) => api.scan.cancel(taskId))
}

export function getCatalogSummary(workspaceId: string): Promise<Result<CatalogSummary | null>> {
  return invoke((api) => api.catalog.getSummary(workspaceId))
}

export function queryCatalog(query: CatalogQuery): Promise<Result<CatalogPage>> {
  return invoke((api) => api.catalog.query(query))
}

export function lookupCatalog(query: CatalogLookup): Promise<Result<FileEntry | null>> {
  return invoke((api) => api.catalog.lookup(query))
}
