"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkspaceManager = void 0;
const protocol_1 = require("@fileflow/protocol");
const errors_js_1 = require("../errors.js");
const permission_registry_js_1 = require("../security/permission_registry.js");
const directory_validator_js_1 = require("./directory_validator.js");
class WorkspaceManager {
    repository;
    current = null;
    permissions = new permission_registry_js_1.PermissionRegistry();
    busy = false;
    restoredUnavailable = false;
    constructor(repository) {
        this.repository = repository;
    }
    /**
     * 恢复上一次的工作空间记录。
     *
     * 此操作不授予文件访问权限。
     */
    async restore() {
        this.assertIdle();
        this.busy = true;
        try {
            this.permissions.revoke();
            this.current = null;
            this.restoredUnavailable = false;
            const saved = this.repository.getActive();
            if (saved) {
                try {
                    const canonicalPath = await (0, directory_validator_js_1.validateDirectory)(saved.rootPath);
                    this.restoredUnavailable = canonicalPath !== saved.rootPath;
                }
                catch {
                    this.restoredUnavailable = true;
                }
            }
            return this.getSnapshot();
        }
        finally {
            this.busy = false;
        }
    }
    /**
     * 创建或重新打开工作空间。
     *
     * canCommit 由受信任的宿主提供，
     * 用于异步验证结束后的请求有效性检查。
     */
    async openDirectory(path, canCommit = () => true) {
        this.assertIdle();
        this.busy = true;
        try {
            const validated = await (0, directory_validator_js_1.inspectWorkspaceRoot)(path);
            if (!canCommit()) {
                throw new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Workspace request is no longer trusted');
            }
            // 持久化成功后才更新会话授权。
            const workspace = this.repository.open(validated.rootPath);
            this.permissions.replace(workspace.id, workspace.rootPath, validated.identity);
            this.current = workspace;
            this.restoredUnavailable = false;
            return { ...workspace };
        }
        finally {
            this.busy = false;
        }
    }
    /**
     * 查询本次会话已经授权的工作空间。
     */
    getCurrent() {
        return this.current ? { ...this.current } : null;
    }
    /**
     * 查询历史工作空间记录。
     * 不会为该记录建立访问授权。
     */
    getSavedWorkspace(id) {
        return this.repository.findById(id);
    }
    /**
     * 查询用于 UI 展示的完整状态。
     */
    getSnapshot() {
        const workspace = this.repository.getActive();
        const recent = this.repository.listRecent();
        if (!workspace) {
            return {
                status: 'empty',
                workspace: null,
                recent
            };
        }
        const authorized = this.current?.id === workspace.id &&
            this.permissions.getRoot(workspace.id) === workspace.rootPath;
        if (authorized) {
            return {
                status: 'authorized',
                workspace,
                recent
            };
        }
        return {
            status: this.restoredUnavailable ? 'unavailable' : 'pending',
            workspace,
            recent
        };
    }
    /**
     * 仅返回真实会话授权范围。
     */
    getAuthorizedRoot(workspaceId) {
        return this.getAuthorization(workspaceId).rootPath;
    }
    /**
     * 关闭工作空间并撤销会话授权。
     *
     * 历史记录不会被删除。
     */
    close() {
        this.assertIdle();
        // 优先撤销会话授权。
        this.permissions.revoke();
        this.current = null;
        this.restoredUnavailable = false;
        // 再清除持久化的当前选中状态。
        this.repository.clearActive();
        return null;
    }
    assertIdle() {
        if (this.busy) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.CONFLICT, 'Another workspace operation is in progress');
        }
    }
    /**
     * 获取当前会话的有效授权对象。
     *
     * 仅供 Core 安全模块及受信任宿主调用。
     */
    getAuthorization(workspaceId) {
        const grant = this.permissions.getGrant(workspaceId);
        if (!grant || this.current?.id !== workspaceId || this.current.rootPath !== grant.rootPath) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Workspace is not authorized');
        }
        return grant;
    }
}
exports.WorkspaceManager = WorkspaceManager;
//# sourceMappingURL=workspace_manager.js.map