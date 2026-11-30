interface DirectoryGrant {
  workspaceId: string
  rootPath: string
}

/**
 * 当前会话的目录授权注册表。
 *
 * V0.1 暂时只允许一个活动工作空间。
 */
export class PermissionRegistry {
  private grant: DirectoryGrant | null = null

  /**
   * 替换当前目录授权。
   */
  replace(workspaceId: string, rootPath: string): void {
    this.grant = {
      workspaceId,
      rootPath
    }
  }

  /**
   * 查询指定工作空间对应的授权目录。
   */
  getRoot(workspaceId: string): string | null {
    if (this.grant?.workspaceId !== workspaceId) {
      return null
    }

    return this.grant.rootPath
  }

  /**
   * 撤销当前授权。
   */
  revoke(): void {
    this.grant = null
  }
}
