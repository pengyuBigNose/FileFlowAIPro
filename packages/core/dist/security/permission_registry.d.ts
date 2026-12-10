import type { FileIdentity } from './filesystem_identity.js';
export interface DirectoryGrant {
    readonly workspaceId: string;
    readonly rootPath: string;
    readonly identity: FileIdentity;
}
export declare function getGrantRevocationSignal(grant: DirectoryGrant): AbortSignal | undefined;
/**
 * 当前会话的目录授权注册表。
 */
export declare class PermissionRegistry {
    private grant;
    /**
     * 建立新的会话授权。
     *
     * 即使 Workspace ID 相同，
     * 每次授权也创建新的 Grant 对象。
     */
    replace(workspaceId: string, rootPath: string, identity: FileIdentity): void;
    /**
     * 获取当前有效的完整授权记录。
     */
    getGrant(workspaceId: string): DirectoryGrant | null;
    /**
     * 保留之前的授权路径查询接口。
     */
    getRoot(workspaceId: string): string | null;
    /**
     * 撤销当前会话授权。
     */
    revoke(): void;
}
//# sourceMappingURL=permission_registry.d.ts.map