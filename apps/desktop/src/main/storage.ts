import { app } from 'electron'
import { join } from 'node:path'
import { realpathSync } from 'node:fs'

import {
  DatabaseManager,
  WorkspaceRepository,
  WorkspaceManager,
  SettingsRepository,
  PathGuard,
  DirectoryBrowser,
  ScanManager,
  FileCatalogService,
  SqliteCatalogStore,
  createScanProfile
} from '@fileflow/core'

interface AppStorage {
  database: DatabaseManager
  workspace: WorkspaceManager
  settings: SettingsRepository
  pathGuard: PathGuard
  directoryBrowser: DirectoryBrowser
  scanManager: ScanManager
  catalogService: FileCatalogService
}
let storage: AppStorage | null = null
let closingStorage: Promise<void> | null = null

/**
 * 初始化当前应用的持久化服务。
 */
export function initializeStorage(): AppStorage {
  if (closingStorage) throw new Error('Application storage is closing')
  if (storage) {
    return storage
  }
  const databasePath = join(app.getPath('userData'), 'data', 'fileflow.db')
  const database = new DatabaseManager(databasePath)

  try {
    const workspaceRepository = new WorkspaceRepository(database)
    const workspace = new WorkspaceManager(workspaceRepository)
    const protectedRoots = [realpathSync(app.getPath('userData'))]
    const pathGuard = new PathGuard(workspace, protectedRoots)
    // Opt-in until the Windows/Electron latency and regression gates pass.
    const catalogStore =
      process.env.FILEFLOW_SQLITE_CATALOG === '1'
        ? new SqliteCatalogStore(database, pathGuard)
        : undefined
    const profile = process.env.FILEFLOW_SCAN_PROFILE || 'standard'
    if (profile !== 'quick' && profile !== 'standard' && profile !== 'large') {
      throw new Error('Invalid FILEFLOW_SCAN_PROFILE')
    }
    const scanManager = new ScanManager(pathGuard, createScanProfile(profile), catalogStore)
    const catalogService = new FileCatalogService(scanManager, pathGuard)
    storage = {
      database,
      workspace,
      settings: new SettingsRepository(database),
      pathGuard: pathGuard,
      directoryBrowser: new DirectoryBrowser(pathGuard),
      scanManager: scanManager,
      catalogService: catalogService
    }
    return storage
  } catch (error) {
    database.close()
    throw error
  }
}

/**
 * 获取已经初始化的服务实例。
 */
export function getStorage(): AppStorage {
  if (!storage) {
    throw new Error('Application storage is not initialized')
  }
  return storage
}

/**
 * 应用退出时释放数据库连接。
 */
export function closeStorage(): Promise<void> {
  if (closingStorage) return closingStorage
  const current = storage
  if (!current) return Promise.resolve()
  storage = null
  const idle = current.scanManager.waitForIdle()
  current.catalogService.clear()
  current.scanManager.dispose()
  closingStorage = (async () => {
    try {
      await idle
    } finally {
      current.database.close()
    }
  })()
  return closingStorage
}
