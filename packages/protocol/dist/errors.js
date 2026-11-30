"";
"统一错误协议";
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppErrorSchema = exports.ErrorCodeSchema = exports.ErrorCode = void 0;
const zod_1 = require("zod");
exports.ErrorCode = {
    INVALID_ARGUMENT: 'INVALID_ARGUMENT', // Invalid parameter
    PERMISSION_DENIED: 'PERMISSION_DENIED', //Unauthorized file access
    NOT_FOUND: 'NOT_FOUND', // File and task not found
    ALREADY_EXISTS: 'ALREADY_EXISTS', // Target file already exists
    CONFLICT: 'CONFLICT', // File conflict, such as file being modified by another process
    CANCELLED: 'CANCELLED', // Operation cancelled by user
    INTERNAL_ERROR: 'INTERNAL_ERROR' // Internal error, such as file system error
};
exports.ErrorCodeSchema = zod_1.z.enum(exports.ErrorCode);
exports.AppErrorSchema = zod_1.z.strictObject({
    code: exports.ErrorCodeSchema,
    message: zod_1.z.string().min(1)
});
//# sourceMappingURL=errors.js.map