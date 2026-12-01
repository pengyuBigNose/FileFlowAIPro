"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkspaceSelectionResultSchema = exports.WorkspaceSelectionSchema = exports.WorkspaceSnapshotResultSchema = exports.WorkspaceSnapshotSchema = exports.WorkspaceRecentRequestSchema = exports.WorkspaceCloseResultSchema = exports.WorkspaceResultSchema = exports.WorkspaceRequestSchema = exports.WorkspaceSchema = void 0;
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
/**
 * 查询工作空间历史记录时只能传入 ID。
 * 不允许 Renderer 直接传入待授权路径。
 */
exports.WorkspaceRecentRequestSchema = zod_1.z.tuple([zod_1.z.uuid()]);
/**
 * 工作空间运行状态快照。
 */
exports.WorkspaceSnapshotSchema = zod_1.z.discriminatedUnion('status', [
    zod_1.z.strictObject({
        status: zod_1.z.literal('empty'),
        workspace: zod_1.z.null(),
        recent: zod_1.z.array(exports.WorkspaceSchema)
    }),
    zod_1.z.strictObject({
        status: zod_1.z.enum(['pending', 'authorized', 'unavailable']),
        workspace: exports.WorkspaceSchema,
        recent: zod_1.z.array(exports.WorkspaceSchema)
    })
]);
exports.WorkspaceSnapshotResultSchema = (0, common_js_1.createResultSchema)(exports.WorkspaceSnapshotSchema);
/**
 * 目录选择结果。
 * 用户取消选择时 selected 为 false。
 */
exports.WorkspaceSelectionSchema = zod_1.z.strictObject({
    selected: zod_1.z.boolean(),
    snapshot: exports.WorkspaceSnapshotSchema
});
exports.WorkspaceSelectionResultSchema = (0, common_js_1.createResultSchema)(exports.WorkspaceSelectionSchema);
//# sourceMappingURL=workspace.js.map