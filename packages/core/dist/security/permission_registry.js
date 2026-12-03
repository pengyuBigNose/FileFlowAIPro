"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PermissionRegistry = void 0;
/**
 * 当前会话的目录授权注册表。
 */
class PermissionRegistry {
    grant = null;
    /**
     * 建立新的会话授权。
     *
     * 即使 Workspace ID 相同，
     * 每次授权也创建新的 Grant 对象。
     */
    replace(workspaceId, rootPath, identity) {
        this.grant = Object.freeze({
            workspaceId,
            rootPath,
            identity: Object.freeze({
                dev: identity.dev,
                ino: identity.ino
            })
        });
    }
    /**
     * 获取当前有效的完整授权记录。
     */
    getGrant(workspaceId) {
        if (this.grant?.workspaceId !== workspaceId) {
            return null;
        }
        return this.grant;
    }
    /**
     * 保留之前的授权路径查询接口。
     */
    getRoot(workspaceId) {
        return this.getGrant(workspaceId)?.rootPath ?? null;
    }
    /**
     * 撤销当前会话授权。
     */
    revoke() {
        this.grant = null;
    }
}
exports.PermissionRegistry = PermissionRegistry;
//# sourceMappingURL=permission_registry.js.map