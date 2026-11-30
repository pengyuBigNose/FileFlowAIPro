"统一响应协议";
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.success = success;
exports.failure = failure;
exports.createResultSchema = createResultSchema;
const zod_1 = require("zod");
const errors_js_1 = require("./errors.js");
function success(data) {
    return {
        success: true,
        data
    };
}
function failure(error) {
    return {
        success: false,
        error
    };
}
function createResultSchema(dataSchema) {
    return zod_1.z.discriminatedUnion('success', [
        zod_1.z.strictObject({
            success: zod_1.z.literal(true),
            data: dataSchema
        }),
        zod_1.z.strictObject({
            success: zod_1.z.literal(false),
            error: errors_js_1.AppErrorSchema
        })
    ]);
}
//# sourceMappingURL=common.js.map