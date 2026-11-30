import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'

import { ErrorCode, WorkspaceSchema, type Workspace } from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import { PermissionRegistry } from '../security/permission_registry.js'
import { validateDirectory } from './directory_validator.js'

/**
 * FileFlow 工作空间管理器。
 *
 * 当前版本仅管理一个活动工作空间。
 */
export class WorkspaceManager {
  private current: Workspace | null = null

  private readonly permissions = new PermissionRegistry()

  private busy = false

  /**
   * 创建或切换工作空间。
   *
   * 此方法只应由受信任的宿主程序调用。
   */
  async openDirectory(path: string): Promise<Workspace> {
    if (this.busy) {
      throw new CoreError(ErrorCode.CONFLICT, 'Another workspace operation is in progress')
    }

    this.busy = true

    try {
      const rootPath = await validateDirectory(path)

      const workspace = WorkspaceSchema.parse({
        id: randomUUID(),

        name: basename(rootPath),

        rootPath,

        createdAt: new Date().toISOString()
      })

      // 验证全部成功后，才替换原有授权。
      this.permissions.replace(workspace.id, workspace.rootPath)

      this.current = workspace

      return { ...workspace }
    } finally {
      this.busy = false
    }
  }

  /**
   * 获取当前工作空间。
   */
  getCurrent(): Workspace | null {
    return this.current ? { ...this.current } : null
  }

  /**
   * 获取当前会话内已授权的根目录。
   */
  getAuthorizedRoot(workspaceId: string): string {
    const rootPath = this.permissions.getRoot(workspaceId)

    if (!rootPath) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace is not authorized')
    }

    return rootPath
  }

  /**
   * 关闭当前工作空间并撤销授权。
   */
  close(): null {
    if (this.busy) {
      throw new CoreError(ErrorCode.CONFLICT, 'Another workspace operation is in progress')
    }

    this.permissions.revoke()

    this.current = null

    return null
  }
}
