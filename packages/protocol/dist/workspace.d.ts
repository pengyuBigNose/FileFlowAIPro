import { z } from 'zod';
/**
 * 工作空间数据契约。
 */
export declare const WorkspaceSchema: z.ZodObject<{
    id: z.ZodUUID;
    name: z.ZodString;
    rootPath: z.ZodString;
    createdAt: z.ZodISODateTime;
}, z.core.$strict>;
export type Workspace = z.infer<typeof WorkspaceSchema>;
/**
 * 所有 Workspace IPC 接口均不接受外部路径参数。
 */
export declare const WorkspaceRequestSchema: z.ZodTuple<[], null>;
/**
 * 创建或查询工作空间的响应。
 */
export declare const WorkspaceResultSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodNullable<z.ZodObject<{
        id: z.ZodUUID;
        name: z.ZodString;
        rootPath: z.ZodString;
        createdAt: z.ZodISODateTime;
    }, z.core.$strict>>;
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
/**
 * 关闭工作空间的响应。
 */
export declare const WorkspaceCloseResultSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodNull;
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
//# sourceMappingURL=workspace.d.ts.map