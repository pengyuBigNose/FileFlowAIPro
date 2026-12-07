import { type FileIdentity } from '../security/filesystem_identity.js';
export interface ValidatedDirectory {
    readonly rootPath: string;
    readonly identity: FileIdentity;
}
/**
 * 验证工作空间根目录的输入格式。
 */
export declare function validateRootPath(path: string): string;
/**
 * 验证目录并采集文件系统身份。
 */
export declare function inspectWorkspaceRoot(path: string): Promise<ValidatedDirectory>;
export declare function inspectWorkspaceRootInternal(path: string): Promise<ValidatedDirectory>;
/**
 * 保留之前的公共目录验证接口。
 *
 * Workspace restore 等现有代码可以继续调用。
 */
export declare function validateDirectory(path: string): Promise<string>;
//# sourceMappingURL=directory_validator.d.ts.map