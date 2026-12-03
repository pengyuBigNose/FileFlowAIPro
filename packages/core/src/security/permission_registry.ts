import type { FileIdentity } from './filesystem_identity.js'

export interface DirectoryGrant {
  readonly workspaceId: string
  readonly rootPath: string
  readonly identity: FileIdentity
}

/**
 * 当前会话的目录授权注册表。
 */
export class PermissionRegistry {
  private grant: DirectoryGrant | null = null

  /**
   * 建立新的会话授权。
   *
   * 即使 Workspace ID 相同，
   * 每次授权也创建新的 Grant 对象。
   */
  replace(workspaceId: string, rootPath: string, identity: FileIdentity): void {
    this.grant = Object.freeze({
      workspaceId,
      rootPath,
      identity: Object.freeze({
        dev: identity.dev,

        ino: identity.ino
      })
    })
  }

  /**
   * 获取当前有效的完整授权记录。
   */
  getGrant(workspaceId: string): DirectoryGrant | null {
    if (this.grant?.workspaceId !== workspaceId) {
      return null
    }
    return this.grant
  }

  /**
   * 保留之前的授权路径查询接口。
   */
  getRoot(workspaceId: string): string | null {
    return this.getGrant(workspaceId)?.rootPath ?? null
  }

  /**
   * 撤销当前会话授权。
   */
  revoke(): void {
    this.grant = null
  }
}
