import { z } from 'zod';
export declare const PROTOCOL_VERSION = 1;
/**
 * 获取运行时信息不需要任何请求参数。
 */
export declare const RuntimeInfoRequestSchema: z.ZodTuple<[], null>;
/**
 * Core 运行时信息。
 */
export declare const RuntimeInfoSchema: z.ZodObject<{
    name: z.ZodString;
    version: z.ZodString;
    protocolVersion: z.ZodLiteral<1>;
}, z.core.$strict>;
export type RuntimeInfo = z.infer<typeof RuntimeInfoSchema>;
/**
 * 标准运行时信息响应。
 */
export declare const RuntimeInfoResultSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        name: z.ZodString;
        version: z.ZodString;
        protocolVersion: z.ZodLiteral<1>;
    }, z.core.$strict>;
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
//# sourceMappingURL=app.d.ts.map