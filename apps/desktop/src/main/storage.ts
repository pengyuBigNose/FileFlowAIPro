import { app } from 'electron'
import { join } from 'node:path'

import {
  DatabaseManager,
  WorkspaceRepository,
  WorkspaceManager,
  SettingsRepository
} from '@fileflow/core'

interface AppStorage {
  database: DatabaseManager
  workspace: WorkspaceManager
  settings: SettingsRepository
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
  storage = {
    database,
    workspace: new WorkspaceManager(workspaceRepository),
    settings: new SettingsRepository(database)
  }
  return storage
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
