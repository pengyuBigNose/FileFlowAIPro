'目录验证';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateDirectory = validateDirectory;
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const protocol_1 = require("@fileflow/protocol");
const errors_js_1 = require("../errors.js");
/**
 * 验证当前版本支持的工作空间路径。
 */
function validatePath(path) {
    if (typeof path !== 'string' ||
        path.trim().length === 0 ||
        path.includes('\0') ||
        !(0, node_path_1.isAbsolute)(path)) {
        throw new errors_js_1.CoreError(protocol_1.ErrorCode.INVALID_ARGUMENT, 'An absolute directory path is required');
    }
    // Windows 下暂不接受 UNC、设备路径或无盘符路径。
    if (process.platform === 'win32' && !/^[a-zA-Z]:[\\/]/.test(path)) {
        throw new errors_js_1.CoreError(protocol_1.ErrorCode.INVALID_ARGUMENT, 'Only drive-letter paths are supported');
    }
    const normalizedPath = (0, node_path_1.resolve)(path);
    // 避免直接将整个磁盘作为工作空间。
    if (normalizedPath === (0, node_path_1.parse)(normalizedPath).root) {
        throw new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Filesystem roots are not allowed');
    }
}
/**
 * 将文件系统异常转换为 Core 业务异常。
 */
function normalizeDirectoryError(error) {
    if (error instanceof errors_js_1.CoreError) {
        throw error;
    }
    const code = error?.code;
    switch (code) {
        case 'ENOENT':
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.NOT_FOUND, 'Directory does not exist');
        case 'ENOTDIR':
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.INVALID_ARGUMENT, 'The selected path is not a directory');
        case 'EACCES':
        case 'EPERM':
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Directory access is denied');
        default:
            throw error;
    }
}
/**
 * 验证用户选择的目录，并返回规范化真实路径。
 */
async function validateDirectory(path) {
    validatePath(path);
    try {
        const normalizedPath = (0, node_path_1.resolve)(path);
        const metadata = await (0, promises_1.lstat)(normalizedPath);
        if (metadata.isSymbolicLink()) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.PERMISSION_DENIED, 'Symbolic links are not allowed as workspace roots');
        }
        if (!metadata.isDirectory()) {
            throw new errors_js_1.CoreError(protocol_1.ErrorCode.INVALID_ARGUMENT, 'The selected path is not a directory');
        }
        const canonicalPath = await (0, promises_1.realpath)(normalizedPath);
        validatePath(canonicalPath);
        // 尝试实际打开目录，而不只是判断路径是否存在。
        const directory = await (0, promises_1.opendir)(canonicalPath);
        await directory.close();
        return canonicalPath;
    }
    catch (error) {
        return normalizeDirectoryError(error);
    }
}
//# sourceMappingURL=directory_validator.js.map