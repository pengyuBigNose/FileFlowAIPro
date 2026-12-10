"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PermissionRegistry = void 0;
exports.getGrantRevocationSignal = getGrantRevocationSignal;
const protocol_1 = require("@fileflow/protocol");
const errors_js_1 = require("../errors.js");
// Keep the mutable controller private; the grant's public shape stays unchanged.
const revocations = new WeakMap();
function getGrantRevocationSignal(grant) {
    return revocations.get(grant)?.signal;
}
function invalidate(grant) {
    if (grant)
        revocations
            .get(grant)
            ?.abort(new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Workspace authorization has changed'));
}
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
        const previous = this.grant;
        const next = Object.freeze({
            workspaceId,
            rootPath,
            identity: Object.freeze({
                dev: identity.dev,
                ino: identity.ino
            })
        });
        revocations.set(next, new AbortController());
        this.grant = next;
        invalidate(previous);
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
        const previous = this.grant;
        this.grant = null;
        invalidate(previous);
    }
}
exports.PermissionRegistry = PermissionRegistry;
//# sourceMappingURL=permission_registry.js.map