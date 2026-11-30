/**
 * 当前会话的目录授权注册表。
 *
 * V0.1 暂时只允许一个活动工作空间。
 */
export declare class PermissionRegistry {
    private grant;
    /**
     * 替换当前目录授权。
     */
    replace(workspaceId: string, rootPath: string): void;
    /**
     * 查询指定工作空间对应的授权目录。
     */
    getRoot(workspaceId: string): string | null;
    /**
     * 撤销当前授权。
     */
    revoke(): void;
}
//# sourceMappingURL=permission_registry.d.ts.map