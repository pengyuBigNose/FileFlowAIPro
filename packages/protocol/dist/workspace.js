"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkspaceCloseResultSchema = exports.WorkspaceResultSchema = exports.WorkspaceRequestSchema = exports.WorkspaceSchema = void 0;
const zod_1 = require("zod");
const common_js_1 = require("./common.js");
/**
 * 工作空间数据契约。
 */
exports.WorkspaceSchema = zod_1.z.strictObject({
    id: zod_1.z.uuid(),
    name: zod_1.z.string().min(1),
    rootPath: zod_1.z.string().min(1),
    createdAt: zod_1.z.iso.datetime()
});
/**
 * 所有 Workspace IPC 接口均不接受外部路径参数。
 */
exports.WorkspaceRequestSchema = zod_1.z.tuple([]);
/**
 * 创建或查询工作空间的响应。
 */
exports.WorkspaceResultSchema = (0, common_js_1.createResultSchema)(exports.WorkspaceSchema.nullable());
/**
 * 关闭工作空间的响应。
 */
exports.WorkspaceCloseResultSchema = (0, common_js_1.createResultSchema)(zod_1.z.null());
//# sourceMappingURL=workspace.js.map