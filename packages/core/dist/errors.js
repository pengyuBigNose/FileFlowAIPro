"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoreError = void 0;
exports.toAppError = toAppError;
const protocol_1 = require("@fileflow/protocol");
class CoreError extends Error {
    code;
    constructor(code, message) {
        super(message.trim() || 'Operation failed');
        this.name = 'CoreError';
        this.code = code;
    }
}
exports.CoreError = CoreError;
function toAppError(error) {
    if (error instanceof CoreError) {
        return {
            code: error.code,
            message: error.message
        };
    }
    return {
        code: protocol_1.ErrorCode.INTERNAL_ERROR,
        message: 'An unexpected internal error occurred'
    };
}
//# sourceMappingURL=errors.js.map