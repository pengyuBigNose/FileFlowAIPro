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
/**
 * 查询工作空间历史记录时只能传入 ID。
 * 不允许 Renderer 直接传入待授权路径。
 */
export declare const WorkspaceRecentRequestSchema: z.ZodTuple<[z.ZodUUID], null>;
/**
 * 工作空间运行状态快照。
 */
export declare const WorkspaceSnapshotSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    status: z.ZodLiteral<"empty">;
    workspace: z.ZodNull;
    recent: z.ZodArray<z.ZodObject<{
        id: z.ZodUUID;
        name: z.ZodString;
        rootPath: z.ZodString;
        createdAt: z.ZodISODateTime;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    status: z.ZodEnum<{
        pending: "pending";
        authorized: "authorized";
        unavailable: "unavailable";
    }>;
    workspace: z.ZodObject<{
        id: z.ZodUUID;
        name: z.ZodString;
        rootPath: z.ZodString;
        createdAt: z.ZodISODateTime;
    }, z.core.$strict>;
    recent: z.ZodArray<z.ZodObject<{
        id: z.ZodUUID;
        name: z.ZodString;
        rootPath: z.ZodString;
        createdAt: z.ZodISODateTime;
    }, z.core.$strict>>;
}, z.core.$strict>], "status">;
export type WorkspaceSnapshot = z.infer<typeof WorkspaceSnapshotSchema>;
export declare const WorkspaceSnapshotResultSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodDiscriminatedUnion<[z.ZodObject<{
        status: z.ZodLiteral<"empty">;
        workspace: z.ZodNull;
        recent: z.ZodArray<z.ZodObject<{
            id: z.ZodUUID;
            name: z.ZodString;
            rootPath: z.ZodString;
            createdAt: z.ZodISODateTime;
        }, z.core.$strict>>;
    }, z.core.$strict>, z.ZodObject<{
        status: z.ZodEnum<{
            pending: "pending";
            authorized: "authorized";
            unavailable: "unavailable";
        }>;
        workspace: z.ZodObject<{
            id: z.ZodUUID;
            name: z.ZodString;
            rootPath: z.ZodString;
            createdAt: z.ZodISODateTime;
        }, z.core.$strict>;
        recent: z.ZodArray<z.ZodObject<{
            id: z.ZodUUID;
            name: z.ZodString;
            rootPath: z.ZodString;
            createdAt: z.ZodISODateTime;
        }, z.core.$strict>>;
    }, z.core.$strict>], "status">;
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
 * 目录选择结果。
 * 用户取消选择时 selected 为 false。
 */
export declare const WorkspaceSelectionSchema: z.ZodObject<{
    selected: z.ZodBoolean;
    snapshot: z.ZodDiscriminatedUnion<[z.ZodObject<{
        status: z.ZodLiteral<"empty">;
        workspace: z.ZodNull;
        recent: z.ZodArray<z.ZodObject<{
            id: z.ZodUUID;
            name: z.ZodString;
            rootPath: z.ZodString;
            createdAt: z.ZodISODateTime;
        }, z.core.$strict>>;
    }, z.core.$strict>, z.ZodObject<{
        status: z.ZodEnum<{
            pending: "pending";
            authorized: "authorized";
            unavailable: "unavailable";
        }>;
        workspace: z.ZodObject<{
            id: z.ZodUUID;
            name: z.ZodString;
            rootPath: z.ZodString;
            createdAt: z.ZodISODateTime;
        }, z.core.$strict>;
        recent: z.ZodArray<z.ZodObject<{
            id: z.ZodUUID;
            name: z.ZodString;
            rootPath: z.ZodString;
            createdAt: z.ZodISODateTime;
        }, z.core.$strict>>;
    }, z.core.$strict>], "status">;
}, z.core.$strict>;
export type WorkspaceSelection = z.infer<typeof WorkspaceSelectionSchema>;
export declare const WorkspaceSelectionResultSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        selected: z.ZodBoolean;
        snapshot: z.ZodDiscriminatedUnion<[z.ZodObject<{
            status: z.ZodLiteral<"empty">;
            workspace: z.ZodNull;
            recent: z.ZodArray<z.ZodObject<{
                id: z.ZodUUID;
                name: z.ZodString;
                rootPath: z.ZodString;
                createdAt: z.ZodISODateTime;
            }, z.core.$strict>>;
        }, z.core.$strict>, z.ZodObject<{
            status: z.ZodEnum<{
                pending: "pending";
                authorized: "authorized";
                unavailable: "unavailable";
            }>;
            workspace: z.ZodObject<{
                id: z.ZodUUID;
                name: z.ZodString;
                rootPath: z.ZodString;
                createdAt: z.ZodISODateTime;
            }, z.core.$strict>;
            recent: z.ZodArray<z.ZodObject<{
                id: z.ZodUUID;
                name: z.ZodString;
                rootPath: z.ZodString;
                createdAt: z.ZodISODateTime;
            }, z.core.$strict>>;
        }, z.core.$strict>], "status">;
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
//# sourceMappingURL=workspace.d.ts.map