"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FileEntrySchema = exports.DirectoryEntrySchema = exports.RegularFileEntrySchema = exports.FileMetadataSchema = exports.RelativeFilePathSchema = exports.FileKindSchema = exports.FileCategorySchema = exports.FILE_CATEGORIES = exports.RegularFileCategorySchema = exports.REGULAR_FILE_CATEGORIES = void 0;
const zod_1 = require("zod");
/**
 * 普通文件分类。
 */
exports.REGULAR_FILE_CATEGORIES = [
    'document',
    'image',
    'audio',
    'video',
    'archive',
    'spreadsheet',
    'presentation',
    'code',
    'data',
    'executable',
    'other'
];
exports.RegularFileCategorySchema = zod_1.z.enum(exports.REGULAR_FILE_CATEGORIES);
exports.FILE_CATEGORIES = [...exports.REGULAR_FILE_CATEGORIES, 'directory'];
exports.FileCategorySchema = zod_1.z.enum(exports.FILE_CATEGORIES);
/**
 * 文件系统对象类型。
 */
exports.FileKindSchema = zod_1.z.enum(['file', 'directory']);
/**
 * 协议统一使用正斜杠表示相对路径。
 *
 * 这里只检查数据格式，
 * 实际访问权限仍由 Path Guard 决定。
 */
exports.RelativeFilePathSchema = zod_1.z
    .string()
    .min(1)
    .max(4096)
    .refine((value) => {
    if (/[\\:\u0000]/.test(value)) {
        return false;
    }
    return value
        .split('/')
        .every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}, 'Invalid relative file path');
/**
 * 文件与目录共享的元数据。
 */
exports.FileMetadataSchema = zod_1.z.strictObject({
    createdAt: zod_1.z.iso.datetime().nullable(),
    modifiedAt: zod_1.z.iso.datetime(),
    hidden: zod_1.z.boolean()
});
const commonEntryFields = {
    workspaceId: zod_1.z.uuid(),
    relativePath: exports.RelativeFilePathSchema,
    name: zod_1.z.string().min(1),
    ...exports.FileMetadataSchema.shape
};
/**
 * 普通文件。
 */
exports.RegularFileEntrySchema = zod_1.z.strictObject({
    ...commonEntryFields,
    kind: zod_1.z.literal('file'),
    category: exports.RegularFileCategorySchema,
    extension: zod_1.z.string(),
    size: zod_1.z.int().nonnegative()
});
/**
 * 目录。
 */
exports.DirectoryEntrySchema = zod_1.z.strictObject({
    ...commonEntryFields,
    kind: zod_1.z.literal('directory'),
    category: zod_1.z.literal('directory'),
    extension: zod_1.z.literal(''),
    size: zod_1.z.null()
});
/**
 * 文件发现引擎统一返回结构。
 */
exports.FileEntrySchema = zod_1.z
    .discriminatedUnion('kind', [exports.RegularFileEntrySchema, exports.DirectoryEntrySchema])
    .refine((entry) => entry.relativePath.split('/').at(-1) === entry.name, 'File name must match the relative path');
//# sourceMappingURL=files.js.map