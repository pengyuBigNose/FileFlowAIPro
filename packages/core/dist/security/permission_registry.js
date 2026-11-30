"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PermissionRegistry = void 0;
/**
 * 当前会话的目录授权注册表。
 *
 * V0.1 暂时只允许一个活动工作空间。
 */
class PermissionRegistry {
    grant = null;
    /**
     * 替换当前目录授权。
     */
    replace(workspaceId, rootPath) {
        this.grant = {
            workspaceId,
            rootPath
        };
    }
    /**
     * 查询指定工作空间对应的授权目录。
     */
    getRoot(workspaceId) {
        if (this.grant?.workspaceId !== workspaceId) {
            return null;
        }
        return this.grant.rootPath;
    }
    /**
     * 撤销当前授权。
     */
    revoke() {
        this.grant = null;
    }
}
exports.PermissionRegistry = PermissionRegistry;
//# sourceMappingURL=permission_registry.js.map