import { z } from 'zod';
import { type AppError } from './errors.js';
export type Result<T> = {
    success: true;
    data: T;
} | {
    success: false;
    error: AppError;
};
export declare function success<T>(data: T): Result<T>;
export declare function failure(error: AppError): Result<never>;
export declare function createResultSchema<T extends z.ZodType>(dataSchema: T): z.ZodDiscriminatedUnion<[z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: T;
}, z.core.$strict>, z.ZodObject<{
    success: z.ZodLiteral<false>;
    error: z.ZodObject<{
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
}, z.core.$strict>], "success">;
//# sourceMappingURL=common.d.ts.map