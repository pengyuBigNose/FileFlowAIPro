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
  FileCatalogService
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

/**
 * 初始化当前应用的持久化服务。
 */
export function initializeStorage(): AppStorage {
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
    const scanManager = new ScanManager(pathGuard)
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
export function closeStorage(): void {
  if (!storage) {
    return
  }
  storage.catalogService.clear() // 清除缓存索引
  storage.scanManager.dispose() // 释放扫描管理器
  storage.database.close() // 关闭数据库连接
  storage = null
}
