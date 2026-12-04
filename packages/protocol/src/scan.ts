'文件扫描协议'

import { z } from 'zod'

import { createResultSchema } from './common.js'
import { AppErrorSchema } from './errors.js'
import { DirectoryPathSchema, DirectoryIssueSchema } from './directory.js'

/**
 * 扫描参数。
 *
 * 当前版本扫描整个已授权工作空间。
 */
export const ScanOptionsSchema = z.strictObject({
  workspaceId: z.uuid(),
  includeHidden: z.boolean()
})

export type ScanOptions = z.infer<typeof ScanOptionsSchema>

/**
 * 扫描任务状态。
 */
export const ScanStatusSchema = z.enum([
  'running',
  'cancelling',
  'completed',
  'cancelled',
  'failed'
])

export type ScanStatus = z.infer<typeof ScanStatusSchema>

/**
 * 扫描结果覆盖程度。
 */
export const ScanCoverageSchema = z.enum(['complete', 'partial'])

export type ScanCoverage = z.infer<typeof ScanCoverageSchema>

const CounterSchema = z.int().nonnegative()

/**
 * 扫描进度。
 *
 * 不使用未经计算的百分比。
 */
export const ScanProgressSchema = z.strictObject({
  examinedEntries: CounterSchema, // 已枚举的直接子项总数，包含被过滤项
  files: CounterSchema, // 成功获取元数据的普通文件数
  directories: CounterSchema, // 成功获取元数据的子目录数，不含根目录
  scannedDirectories: CounterSchema, // 完整枚举过的目录数，包含根目录
  hiddenSkipped: CounterSchema, // 根据隐藏名称策略主动过滤的数量
  depthLimitedDirectories: CounterSchema, //因深度限制未继续遍历的目录数
  entryLimitReached: z.boolean(), //是否因条目上限提前停止
  currentDirectory: DirectoryPathSchema.nullable(), //当前扫描的相对目录路径
  elapsedMs: CounterSchema, //扫描耗时
  issues: z.array(DirectoryIssueSchema) //按错误码聚合的异常统计
})

export type ScanProgress = z.infer<typeof ScanProgressSchema>

/**
 * 扫描任务快照。
 */
export const ScanSnapshotSchema = z
  .strictObject({
    taskId: z.uuid(),

    workspaceId: z.uuid(),

    includeHidden: z.boolean(),

    status: ScanStatusSchema,

    coverage: ScanCoverageSchema.nullable(),

    startedAt: z.iso.datetime(),

    finishedAt: z.iso.datetime().nullable(),

    progress: ScanProgressSchema,

    error: AppErrorSchema.nullable()
  })
  .superRefine((snapshot, context) => {
    const terminal =
      snapshot.status === 'completed' ||
      snapshot.status === 'cancelled' ||
      snapshot.status === 'failed'

    if (terminal !== (snapshot.finishedAt !== null)) {
      context.addIssue({
        code: 'custom',
        path: ['finishedAt'],
        message: 'Invalid scan completion time'
      })
    }

    if ((snapshot.status === 'completed') !== (snapshot.coverage !== null)) {
      context.addIssue({
        code: 'custom',
        path: ['coverage'],
        message: 'Invalid scan coverage'
      })
    }

    if ((snapshot.status === 'failed') !== (snapshot.error !== null)) {
      context.addIssue({
        code: 'custom',
        path: ['error'],
        message: 'Invalid scan error state'
      })
    }

    if (
      snapshot.coverage === 'complete' &&
      (snapshot.progress.entryLimitReached ||
        snapshot.progress.depthLimitedDirectories > 0 ||
        snapshot.progress.issues.length > 0)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['coverage'],
        message: 'Incomplete scan cannot have complete coverage'
      })
    }
  })

export type ScanSnapshot = z.infer<typeof ScanSnapshotSchema>

/**
 * 预留给 Sprint 05.5 的 IPC 协议。
 */
export const ScanStartRequestSchema = z.tuple([ScanOptionsSchema])

export const ScanTaskRequestSchema = z.tuple([z.uuid()])

export const ScanCurrentRequestSchema = z.tuple([z.uuid()])

export const ScanSnapshotResultSchema = createResultSchema(ScanSnapshotSchema)

export const ScanCurrentResultSchema = createResultSchema(ScanSnapshotSchema.nullable())
