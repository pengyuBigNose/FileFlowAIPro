import { ipcMain, type IpcMainInvokeEvent } from 'electron'

import { CoreError } from '@fileflow/core'

import {
  ErrorCode,
  DirectoryListRequestSchema,
  DirectoryListResultSchema,
  ScanStartRequestSchema,
  ScanCurrentRequestSchema,
  ScanTaskRequestSchema,
  ScanSnapshotResultSchema,
  ScanCurrentResultSchema,
  CatalogQueryRequestSchema,
  CatalogLookupRequestSchema,
  CatalogSummaryRequestSchema,
  CatalogPageResultSchema,
  CatalogLookupResultSchema,
  CatalogSummaryResultSchema,
  type DirectoryQuery,
  type DirectoryListing,
  type ScanOptions,
  type ScanSnapshot,
  type CatalogQuery,
  type CatalogLookup,
  type CatalogSummary,
  type CatalogPage,
  type FileEntry
} from '@fileflow/protocol'

import { IPC_CHANNELS } from '../../shared/channels'
import { getStorage } from '../storage'
import { createIpcHandler } from './handler'
import { isTrustedSender } from './security'

const MAX_DIRECTORY_REQUESTS = 4

let activeDirectoryRequests = 0

/**
 * 限制同时执行的目录浏览 IPC 请求。
 */
async function listDirectory(
  event: IpcMainInvokeEvent,
  query: DirectoryQuery
): Promise<DirectoryListing> {
  if (activeDirectoryRequests >= MAX_DIRECTORY_REQUESTS) {
    throw new CoreError(ErrorCode.CONFLICT, 'Too many directory requests')
  }

  const storage = getStorage()

  const grant = storage.pathGuard.captureAuthorization(query.workspaceId)

  activeDirectoryRequests++

  try {
    const listing = await storage.directoryBrowser.list(query)

    // 异步目录读取完成后再次检查 IPC 来源。
    if (!isTrustedSender(event)) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Directory request is no longer trusted')
    }

    // 防止旧授权下的目录数据被提交。
    storage.pathGuard.assertAuthorization(grant)

    return listing
  } finally {
    activeDirectoryRequests--
  }
}

export function registerDiscoveryHandlers(): void {
  // ---------------------------------------
  // Directory Browser
  // ---------------------------------------

  ipcMain.handle(
    IPC_CHANNELS.FILES.LIST_DIRECTORY,

    createIpcHandler<[DirectoryQuery], DirectoryListing>(
      DirectoryListRequestSchema,
      DirectoryListResultSchema,
      listDirectory
    )
  )

  // ---------------------------------------
  // Scan Manager
  // ---------------------------------------

  ipcMain.handle(
    IPC_CHANNELS.SCAN.START,

    createIpcHandler<[ScanOptions], ScanSnapshot>(
      ScanStartRequestSchema,
      ScanSnapshotResultSchema,

      (_event, options): ScanSnapshot => {
        const storage = getStorage()
        const snapshot = storage.scanManager.start(options)

        // 新扫描开始后立即使旧索引失效。
        storage.catalogService.invalidateStale()

        return snapshot
      }
    )
  )

  ipcMain.handle(
    IPC_CHANNELS.SCAN.GET_CURRENT,

    createIpcHandler<[string], ScanSnapshot | null>(
      ScanCurrentRequestSchema,
      ScanCurrentResultSchema,

      (_event, workspaceId): ScanSnapshot | null => {
        const storage = getStorage()
        storage.pathGuard.captureAuthorization(workspaceId)
        return storage.scanManager.getCurrent(workspaceId)
      }
    )
  )

  ipcMain.handle(
    IPC_CHANNELS.SCAN.GET_SNAPSHOT,

    createIpcHandler<[string], ScanSnapshot>(
      ScanTaskRequestSchema,
      ScanSnapshotResultSchema,

      (_event, taskId): ScanSnapshot => getStorage().scanManager.getSnapshot(taskId)
    )
  )

  ipcMain.handle(
    IPC_CHANNELS.SCAN.CANCEL,

    createIpcHandler<[string], ScanSnapshot>(
      ScanTaskRequestSchema,
      ScanSnapshotResultSchema,

      (_event, taskId): ScanSnapshot => getStorage().scanManager.cancel(taskId)
    )
  )

  // ---------------------------------------
  // File Catalog
  // ---------------------------------------

  ipcMain.handle(
    IPC_CHANNELS.CATALOG.GET_SUMMARY,

    createIpcHandler<[string], CatalogSummary | null>(
      CatalogSummaryRequestSchema,
      CatalogSummaryResultSchema,

      (_event, workspaceId): CatalogSummary | null =>
        getStorage().catalogService.getSummary(workspaceId)
    )
  )

  ipcMain.handle(
    IPC_CHANNELS.CATALOG.QUERY,

    createIpcHandler<[CatalogQuery], CatalogPage>(
      CatalogQueryRequestSchema,
      CatalogPageResultSchema,

      (_event, query): CatalogPage => getStorage().catalogService.query(query)
    )
  )

  ipcMain.handle(
    IPC_CHANNELS.CATALOG.LOOKUP,

    createIpcHandler<[CatalogLookup], FileEntry | null>(
      CatalogLookupRequestSchema,
      CatalogLookupResultSchema,

      (_event, query): FileEntry | null => getStorage().catalogService.lookup(query)
    )
  )
}
