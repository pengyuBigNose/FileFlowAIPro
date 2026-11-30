"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkspaceManager = void 0;
const node_crypto_1 = require("node:crypto");
const node_path_1 = require("node:path");
const protocol_1 = require("@fileflow/protocol");
const errors_js_1 = require("../errors.js");
const permission_registry_js_1 = require("../security/permission_registry.js");
const directory_validator_js_1 = require("./directory_validator.js");
/**
 * FileFlow 工作空间管理器。
 *
 * 当前版本仅管理一个活动工作空间。
 */
class WorkspaceManager {
    current = null;
    permissions = new permission_registry_js_1.PermissionRegistry();
    busy = false;
    /**
     * 创建或切换工作空间。
     *
     * 此方法只应由受信任的宿主程序调用。
     */
    async openDirectory(path) {
        if (this.busy) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.CONFLICT, 'Another workspace operation is in progress');
        }
        this.busy = true;
        try {
            const rootPath = await (0, directory_validator_js_1.validateDirectory)(path);
            const workspace = protocol_1.WorkspaceSchema.parse({
                id: (0, node_crypto_1.randomUUID)(),
                name: (0, node_path_1.basename)(rootPath),
                rootPath,
                createdAt: new Date().toISOString()
            });
            // 验证全部成功后，才替换原有授权。
            this.permissions.replace(workspace.id, workspace.rootPath);
            this.current = workspace;
            return { ...workspace };
        }
        finally {
            this.busy = false;
        }
    }
    /**
     * 获取当前工作空间。
     */
    getCurrent() {
        return this.current ? { ...this.current } : null;
    }
    /**
     * 获取当前会话内已授权的根目录。
     */
    getAuthorizedRoot(workspaceId) {
        const rootPath = this.permissions.getRoot(workspaceId);
        if (!rootPath) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Workspace is not authorized');
        }
        return rootPath;
    }
    /**
     * 关闭当前工作空间并撤销授权。
     */
    close() {
        if (this.busy) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.CONFLICT, 'Another workspace operation is in progress');
        }
        this.permissions.revoke();
        this.current = null;
        return null;
    }
}
exports.WorkspaceManager = WorkspaceManager;
//# sourceMappingURL=workspace_manager.js.map