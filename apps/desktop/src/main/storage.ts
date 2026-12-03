import { app } from 'electron'
import { join } from 'node:path'
import { realpathSync } from 'node:fs'

import {
  DatabaseManager,
  WorkspaceRepository,
  WorkspaceManager,
  SettingsRepository,
  PathGuard,
  DirectoryBrowser
} from '@fileflow/core'

interface AppStorage {
  database: DatabaseManager
  workspace: WorkspaceManager
  settings: SettingsRepository
  pathGuard: PathGuard
  directoryBrowser: DirectoryBrowser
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
  const workspaceRepository = new WorkspaceRepository(database)
  const workspace = new WorkspaceManager(workspaceRepository)
  try {
    const protectedRoots = [realpathSync(app.getPath('userData'))]
    const pathGuard = new PathGuard(workspace, protectedRoots)
    storage = {
      database,
      workspace,
      settings: new SettingsRepository(database),
      pathGuard: new PathGuard(workspace, protectedRoots),
      directoryBrowser: new DirectoryBrowser(pathGuard)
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
  storage.database.close()
  storage = null
}
