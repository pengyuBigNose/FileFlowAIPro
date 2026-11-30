import { z } from 'zod';
export declare const ErrorCode: {
    readonly INVALID_ARGUMENT: "INVALID_ARGUMENT";
    readonly PERMISSION_DENIED: "PERMISSION_DENIED";
    readonly NOT_FOUND: "NOT_FOUND";
    readonly ALREADY_EXISTS: "ALREADY_EXISTS";
    readonly CONFLICT: "CONFLICT";
    readonly CANCELLED: "CANCELLED";
    readonly INTERNAL_ERROR: "INTERNAL_ERROR";
};
export declare const ErrorCodeSchema: z.ZodEnum<{
    readonly INVALID_ARGUMENT: "INVALID_ARGUMENT";
    readonly PERMISSION_DENIED: "PERMISSION_DENIED";
    readonly NOT_FOUND: "NOT_FOUND";
    readonly ALREADY_EXISTS: "ALREADY_EXISTS";
    readonly CONFLICT: "CONFLICT";
    readonly CANCELLED: "CANCELLED";
    readonly INTERNAL_ERROR: "INTERNAL_ERROR";
}>;
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
export declare const AppErrorSchema: z.ZodObject<{
    code: z.ZodEnum<{
        readonly INVALID_ARGUMENT: "INVALID_ARGUMENT";
        readonly PERMISSION_DENIED: "PERMISSION_DENIED";
        readonly NOT_FOUND: "NOT_FOUND";
        readonly ALREADY_EXISTS: "ALREADY_EXISTS";
        readonly CONFLICT: "CONFLICT";
        readonly CANCELLED: "CANCELLED";
        readonly INTERNAL_ERROR: "INTERNAL_ERROR";
    }>;
    message: z.ZodString;
}, z.core.$strict>;
export type AppError = z.infer<typeof AppErrorSchema>;
//# sourceMappingURL=errors.d.ts.map