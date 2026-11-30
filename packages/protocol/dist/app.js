'运行时协议';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RuntimeInfoResultSchema = exports.RuntimeInfoSchema = exports.RuntimeInfoRequestSchema = exports.PROTOCOL_VERSION = void 0;
const zod_1 = require("zod");
const common_js_1 = require("./common.js");
exports.PROTOCOL_VERSION = 1;
/**
 * 获取运行时信息不需要任何请求参数。
 */
exports.RuntimeInfoRequestSchema = zod_1.z.tuple([]);
/**
 * Core 运行时信息。
 */
exports.RuntimeInfoSchema = zod_1.z.strictObject({
    name: zod_1.z.string().min(1),
    version: zod_1.z.string().min(1),
    protocolVersion: zod_1.z.literal(exports.PROTOCOL_VERSION)
});
/**
 * 标准运行时信息响应。
 */
exports.RuntimeInfoResultSchema = (0, common_js_1.createResultSchema)(exports.RuntimeInfoSchema);
//# sourceMappingURL=app.js.map