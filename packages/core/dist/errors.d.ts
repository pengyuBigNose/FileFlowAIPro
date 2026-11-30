import { ErrorCode, type AppError } from '@fileflow/protocol';
export declare class CoreError extends Error {
    readonly code: ErrorCode;
    constructor(code: ErrorCode, message: string);
}
export declare function toAppError(error: unknown): AppError;
//# sourceMappingURL=errors.d.ts.map