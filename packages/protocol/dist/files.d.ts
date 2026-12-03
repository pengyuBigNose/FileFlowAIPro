import { z } from 'zod';
/**
 * 普通文件分类。
 */
export declare const REGULAR_FILE_CATEGORIES: readonly ["document", "image", "audio", "video", "archive", "spreadsheet", "presentation", "code", "data", "executable", "other"];
export declare const RegularFileCategorySchema: z.ZodEnum<{
    code: "code";
    data: "data";
    document: "document";
    image: "image";
    audio: "audio";
    video: "video";
    archive: "archive";
    spreadsheet: "spreadsheet";
    presentation: "presentation";
    executable: "executable";
    other: "other";
}>;
export type RegularFileCategory = z.infer<typeof RegularFileCategorySchema>;
export declare const FILE_CATEGORIES: readonly ["document", "image", "audio", "video", "archive", "spreadsheet", "presentation", "code", "data", "executable", "other", "directory"];
export declare const FileCategorySchema: z.ZodEnum<{
    code: "code";
    data: "data";
    document: "document";
    image: "image";
    audio: "audio";
    video: "video";
    archive: "archive";
    spreadsheet: "spreadsheet";
    presentation: "presentation";
    executable: "executable";
    other: "other";
    directory: "directory";
}>;
export type FileCategory = z.infer<typeof FileCategorySchema>;
/**
 * 文件系统对象类型。
 */
export declare const FileKindSchema: z.ZodEnum<{
    file: "file";
    directory: "directory";
}>;
export type FileKind = z.infer<typeof FileKindSchema>;
/**
 * 协议统一使用正斜杠表示相对路径。
 *
 * 这里只检查数据格式，
 * 实际访问权限仍由 Path Guard 决定。
 */
export declare const RelativeFilePathSchema: z.ZodString;
/**
 * 文件与目录共享的元数据。
 */
export declare const FileMetadataSchema: z.ZodObject<{
    createdAt: z.ZodNullable<z.ZodISODateTime>;
    modifiedAt: z.ZodISODateTime;
    hidden: z.ZodBoolean;
}, z.core.$strict>;
export type FileMetadata = z.infer<typeof FileMetadataSchema>;
/**
 * 普通文件。
 */
export declare const RegularFileEntrySchema: z.ZodObject<{
    kind: z.ZodLiteral<"file">;
    category: z.ZodEnum<{
        code: "code";
        data: "data";
        document: "document";
        image: "image";
        audio: "audio";
        video: "video";
        archive: "archive";
        spreadsheet: "spreadsheet";
        presentation: "presentation";
        executable: "executable";
        other: "other";
    }>;
    extension: z.ZodString;
    size: z.ZodInt;
    createdAt: z.ZodNullable<z.ZodISODateTime>;
    modifiedAt: z.ZodISODateTime;
    hidden: z.ZodBoolean;
    workspaceId: z.ZodUUID;
    relativePath: z.ZodString;
    name: z.ZodString;
}, z.core.$strict>;
export type RegularFileEntry = z.infer<typeof RegularFileEntrySchema>;
/**
 * 目录。
 */
export declare const DirectoryEntrySchema: z.ZodObject<{
    kind: z.ZodLiteral<"directory">;
    category: z.ZodLiteral<"directory">;
    extension: z.ZodLiteral<"">;
    size: z.ZodNull;
    createdAt: z.ZodNullable<z.ZodISODateTime>;
    modifiedAt: z.ZodISODateTime;
    hidden: z.ZodBoolean;
    workspaceId: z.ZodUUID;
    relativePath: z.ZodString;
    name: z.ZodString;
}, z.core.$strict>;
export type DirectoryEntry = z.infer<typeof DirectoryEntrySchema>;
/**
 * 文件发现引擎统一返回结构。
 */
export declare const FileEntrySchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"file">;
    category: z.ZodEnum<{
        code: "code";
        data: "data";
        document: "document";
        image: "image";
        audio: "audio";
        video: "video";
        archive: "archive";
        spreadsheet: "spreadsheet";
        presentation: "presentation";
        executable: "executable";
        other: "other";
    }>;
    extension: z.ZodString;
    size: z.ZodInt;
    createdAt: z.ZodNullable<z.ZodISODateTime>;
    modifiedAt: z.ZodISODateTime;
    hidden: z.ZodBoolean;
    workspaceId: z.ZodUUID;
    relativePath: z.ZodString;
    name: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"directory">;
    category: z.ZodLiteral<"directory">;
    extension: z.ZodLiteral<"">;
    size: z.ZodNull;
    createdAt: z.ZodNullable<z.ZodISODateTime>;
    modifiedAt: z.ZodISODateTime;
    hidden: z.ZodBoolean;
    workspaceId: z.ZodUUID;
    relativePath: z.ZodString;
    name: z.ZodString;
}, z.core.$strict>], "kind">;
export type FileEntry = z.infer<typeof FileEntrySchema>;
//# sourceMappingURL=files.d.ts.map