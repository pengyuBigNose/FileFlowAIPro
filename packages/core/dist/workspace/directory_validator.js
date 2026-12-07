'目录验证';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateRootPath = validateRootPath;
exports.inspectWorkspaceRoot = inspectWorkspaceRoot;
exports.inspectWorkspaceRootInternal = inspectWorkspaceRootInternal;
exports.validateDirectory = validateDirectory;
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const protocol_1 = require("@fileflow/protocol");
const errors_js_1 = require("../errors.js");
const path_policy_js_1 = require("../security/path_policy.js");
const filesystem_identity_js_1 = require("../security/filesystem_identity.js");
const filesystem_inspector_js_1 = require("../security/filesystem_inspector.js");
const performance_profiler_js_1 = require("../observability/performance_profiler.js");
/**
 * 验证工作空间根目录的输入格式。
 */
function validateRootPath(path) {
    if (typeof path !== 'string' ||
        path.trim().length === 0 ||
        path.includes('\0') ||
        !(0, node_path_1.isAbsolute)(path)) {
        throw new errors_js_1.CoreError(protocol_1.ErrorCode.INVALID_ARGUMENT, 'An absolute directory path is required');
    }
    // Windows 暂时仅支持普通盘符绝对路径。
    if (process.platform === 'win32' && !/^[a-zA-Z]:[\\/]/.test(path)) {
        throw new errors_js_1.CoreError(protocol_1.ErrorCode.INVALID_ARGUMENT, 'Only drive-letter paths are supported');
    }
    if (process.platform !== 'win32' && path.includes('\\')) {
        throw new errors_js_1.CoreError(protocol_1.ErrorCode.INVALID_ARGUMENT, 'Unsupported directory path');
    }
    const root = (0, node_path_1.parse)(path).root;
    const remainder = path.slice(root.length).replace(/[\\/]$/, '');
    if (!remainder) {
        throw new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Filesystem roots are not allowed');
    }
    // 在 resolve 之前拒绝危险路径组件。
    (0, path_policy_js_1.parseRelativePath)(remainder);
    const normalized = (0, node_path_1.resolve)(path);
    if (normalized === (0, node_path_1.parse)(normalized).root) {
        throw new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Filesystem roots are not allowed');
    }
    return normalized;
}
/**
 * 验证目录并采集文件系统身份。
 */
async function inspectWorkspaceRoot(path) {
    return (0, performance_profiler_js_1.profileAsync)('workspace.root.inspect', () => inspectWorkspaceRootInternal(path));
}
async function inspectWorkspaceRootInternal(path) {
    const normalizedPath = validateRootPath(path);
    try {
        // 检查用户选择路径的所有祖先目录。
        const originalMetadata = await (0, performance_profiler_js_1.profileAsync)('workspace.root.chain', () => (0, filesystem_inspector_js_1.inspectDirectoryChain)(normalizedPath));
        const canonicalPath = validateRootPath(await (0, performance_profiler_js_1.profileAsync)('filesystem.realpath', () => (0, promises_1.realpath)(normalizedPath)));
        // 再检查规范化路径上的目录链。
        const canonicalMetadata = await (0, performance_profiler_js_1.profileAsync)('workspace.root.chain', () => (0, filesystem_inspector_js_1.inspectDirectoryChain)(canonicalPath));
        const identity = (0, filesystem_identity_js_1.getFileIdentity)(canonicalMetadata);
        if (!(0, filesystem_identity_js_1.sameFileIdentity)((0, filesystem_identity_js_1.getFileIdentity)(originalMetadata), identity)) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.CONFLICT, 'Directory identity changed during validation');
        }
        // 验证目录是否能够实际打开。
        const directory = await (0, performance_profiler_js_1.profileAsync)('filesystem.opendir', () => (0, promises_1.opendir)(canonicalPath));
        await (0, performance_profiler_js_1.profileAsync)('filesystem.directory.close', () => directory.close());
        // 目录打开之后再次检查祖先及最终对象。
        await (0, performance_profiler_js_1.profileAsync)('workspace.root.chain', () => (0, filesystem_inspector_js_1.inspectDirectoryChain)(canonicalPath));
        const verified = await (0, filesystem_inspector_js_1.inspectEntry)(canonicalPath);
        if (!verified.isDirectory() || !(0, filesystem_identity_js_1.sameFileIdentity)(identity, (0, filesystem_identity_js_1.getFileIdentity)(verified))) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.CONFLICT, 'Workspace root changed during validation');
        }
        return {
            rootPath: canonicalPath,
            identity
        };
    }
    catch (error) {
        return (0, filesystem_inspector_js_1.normalizeFilesystemError)(error);
    }
}
/**
 * 保留之前的公共目录验证接口。
 *
 * Workspace restore 等现有代码可以继续调用。
 */
async function validateDirectory(path) {
    const result = await inspectWorkspaceRoot(path);
    return result.rootPath;
}
//# sourceMappingURL=directory_validator.js.map