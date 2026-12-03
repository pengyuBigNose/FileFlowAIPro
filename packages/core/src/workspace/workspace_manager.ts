import { ErrorCode, type Workspace, type WorkspaceSnapshot } from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import { PermissionRegistry, type DirectoryGrant } from '../security/permission_registry.js'
import { validateDirectory, inspectWorkspaceRoot } from './directory_validator.js'
import type { WorkspaceRepository } from './workspace_repository.js'

export class WorkspaceManager {
  private current: Workspace | null = null
  private readonly permissions = new PermissionRegistry()
  private busy = false
  private restoredUnavailable = false
  constructor(private readonly repository: WorkspaceRepository) {}

  /**
   * 恢复上一次的工作空间记录。
   *
   * 此操作不授予文件访问权限。
   */
  async restore(): Promise<WorkspaceSnapshot> {
    this.assertIdle()
    this.busy = true

    try {
      this.permissions.revoke()
      this.current = null
      this.restoredUnavailable = false
      const saved = this.repository.getActive()
      if (saved) {
        try {
          const canonicalPath = await validateDirectory(saved.rootPath)
          this.restoredUnavailable = canonicalPath !== saved.rootPath
        } catch {
          this.restoredUnavailable = true
        }
      }
      return this.getSnapshot()
    } finally {
      this.busy = false
    }
  }

  /**
   * 创建或重新打开工作空间。
   *
   * canCommit 由受信任的宿主提供，
   * 用于异步验证结束后的请求有效性检查。
   */
  async openDirectory(path: string, canCommit: () => boolean = () => true): Promise<Workspace> {
    this.assertIdle()
    this.busy = true
    try {
      const validated = await inspectWorkspaceRoot(path)
      if (!canCommit()) {
        throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace request is no longer trusted')
      }
      // 持久化成功后才更新会话授权。
      const workspace = this.repository.open(validated.rootPath)
      this.permissions.replace(workspace.id, workspace.rootPath, validated.identity)
      this.current = workspace
      this.restoredUnavailable = false
      return { ...workspace }
    } finally {
      this.busy = false
    }
  }

  /**
   * 查询本次会话已经授权的工作空间。
   */
  getCurrent(): Workspace | null {
    return this.current ? { ...this.current } : null
  }

  /**
   * 查询历史工作空间记录。
   * 不会为该记录建立访问授权。
   */
  getSavedWorkspace(id: string): Workspace | null {
    return this.repository.findById(id)
  }

  /**
   * 查询用于 UI 展示的完整状态。
   */
  getSnapshot(): WorkspaceSnapshot {
    const workspace = this.repository.getActive()

    const recent = this.repository.listRecent()

    if (!workspace) {
      return {
        status: 'empty',
        workspace: null,
        recent
      }
    }

    const authorized =
      this.current?.id === workspace.id &&
      this.permissions.getRoot(workspace.id) === workspace.rootPath

    if (authorized) {
      return {
        status: 'authorized',
        workspace,
        recent
      }
    }

    return {
      status: this.restoredUnavailable ? 'unavailable' : 'pending',

      workspace,
      recent
    }
  }

  /**
   * 仅返回真实会话授权范围。
   */
  getAuthorizedRoot(workspaceId: string): string {
    return this.getAuthorization(workspaceId).rootPath
  }

  /**
   * 关闭工作空间并撤销会话授权。
   *
   * 历史记录不会被删除。
   */
  close(): null {
    this.assertIdle()
    // 优先撤销会话授权。
    this.permissions.revoke()
    this.current = null
    this.restoredUnavailable = false
    // 再清除持久化的当前选中状态。
    this.repository.clearActive()
    return null
  }

  private assertIdle(): void {
    if (this.busy) {
      throw new CoreError(ErrorCode.CONFLICT, 'Another workspace operation is in progress')
    }
  }

  /**
   * 获取当前会话的有效授权对象。
   *
   * 仅供 Core 安全模块及受信任宿主调用。
   */
  getAuthorization(workspaceId: string): DirectoryGrant {
    const grant = this.permissions.getGrant(workspaceId)
    if (!grant || this.current?.id !== workspaceId || this.current.rootPath !== grant.rootPath) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace is not authorized')
    }
    return grant
  }
}
