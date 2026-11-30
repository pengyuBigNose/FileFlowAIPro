"运行时协议";
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RuntimeInfoResultSchema = exports.RuntimeInfoSchema = exports.PROTOCOL_VERSION = void 0;
const zod_1 = require("zod");
const common_js_1 = require("./common.js");
exports.PROTOCOL_VERSION = 1;
exports.RuntimeInfoSchema = zod_1.z.strictObject({
    name: zod_1.z.string().min(1),
    version: zod_1.z.string().min(1),
    protocolVersion: zod_1.z.literal(exports.PROTOCOL_VERSION)
});
exports.RuntimeInfoResultSchema = (0, common_js_1.createResultSchema)(exports.RuntimeInfoSchema);
//# sourceMappingURL=app.js.map