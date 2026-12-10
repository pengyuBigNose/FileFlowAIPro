// 目录浏览逻辑

import {
  DirectoryQuerySchema,
  DirectoryListingSchema,
  MAX_DIRECTORY_ENTRIES,
  ErrorCode,
  type DirectoryQuery,
  type DirectoryListing,
  type FileEntry,
  type FileKind
} from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import type { CheckedPath, PathGuard } from '../security/path_guard.js'
import type { DirectoryGrant } from '../security/permission_registry.js'
import { normalizeFilesystemError } from '../security/filesystem_inspector.js'
import { isHiddenName } from './file_classifier.js'
import { FileMetadataReader } from './file_metadata.js'
import { buildChildPath } from './directory_entry.js'
import { openBudgetedDirectory, withDirectoryCleanup } from '../concurrency/filesystem_io.js'
import { runDiscoveryScope } from './request_scope.js'

// 只限制单次浏览请求内的元数据并发；不改变全局扫描策略。
const DIRECTORY_METADATA_CONCURRENCY = 4

/**
 * 尚未经过完整元数据校验的目录候选项。
 *
 * 仅供 DirectoryBrowser 内部使用。
 */
interface DirectoryCandidate {
  name: string
  kind: FileKind | null
}

/**
 * 确定性排序：
 * 目录优先，然后按照名称排序。
 *
 * 不依赖当前 UI 语言和系统区域设置，
 * 保证目录未变化时分页顺序一致。
 */
function compareCandidates(first: DirectoryCandidate, second: DirectoryCandidate): number {
  const firstRank = first.kind === 'directory' ? 0 : 1
  const secondRank = second.kind === 'directory' ? 0 : 1

  if (firstRank !== secondRank) {
    return firstRank - secondRank
  }
  if (first.name < second.name) {
    return -1
  }
  if (first.name > second.name) {
    return 1
  }
  return 0
}

/**
 * 单层安全目录浏览器。
 */
export class DirectoryBrowser {
  private readonly metadataReader: FileMetadataReader

  constructor(
    private readonly pathGuard: PathGuard,

    private readonly maxEntries = MAX_DIRECTORY_ENTRIES
  ) {
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1 || maxEntries > MAX_DIRECTORY_ENTRIES) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid directory entry limit')
    }

    this.metadataReader = new FileMetadataReader(pathGuard)
  }

  /**
   * 检查取消状态。
   */
  private assertNotCancelled(signal?: AbortSignal): void {
    if (signal?.aborted) {
      throw new CoreError(ErrorCode.CANCELLED, 'Directory browsing was cancelled')
    }
  }

  /**
   * 同时确认任务未取消且授权仍然有效。
   */
  private assertActive(
    grant: DirectoryGrant,

    signal?: AbortSignal
  ): void {
    signal?.throwIfAborted()

    this.pathGuard.assertAuthorization(grant)
  }

  /**
   * 枚举单层目录候选项。
   *
   * 此处不递归，也不读取文件内容。
   */
  private async readCandidates(
    checked: CheckedPath,

    query: DirectoryQuery,

    signal?: AbortSignal
  ): Promise<DirectoryCandidate[]> {
    const candidates: DirectoryCandidate[] = []

    const seen = new Set<string>()

    let examined = 0

    this.assertActive(checked.grant, signal)

    try {
      // 打开目录句柄。
      const directory = await openBudgetedDirectory(checked.absolutePath, 'traversal', {
        recursive: false,
        bufferSize: 32
      })

      await withDirectoryCleanup(directory, async () => {
        // 打开目录句柄之后重新检查目录身份。
        await this.pathGuard.revalidate(checked)

        this.assertActive(checked.grant, signal)

        while (true) {
          this.assertActive(checked.grant, signal)

          // 读取目录项。
          const entry = await directory.read()

          this.assertActive(checked.grant, signal)

          if (entry === null) {
            break
          }

          examined++

          // 资源限制包括隐藏文件及不支持的条目。
          if (examined > this.maxEntries) {
            throw new CoreError(ErrorCode.CONFLICT, 'Directory entry limit exceeded')
          }

          const name = entry.name

          // 目录发生并发变化时可能出现重复枚举。
          if (seen.has(name)) {
            throw new CoreError(ErrorCode.CONFLICT, 'Directory entries changed during enumeration')
          }

          seen.add(name)

          if (!query.includeHidden && isHiddenName(name)) {
            continue
          }

          let kind: FileKind | null = null

          if (entry.isDirectory()) {
            kind = 'directory'
          } else if (entry.isFile()) {
            kind = 'file'
          }

          // 目录树只需要目录候选项。
          if (query.directoriesOnly && kind !== 'directory') {
            continue
          }

          candidates.push({
            name,
            kind
          })
        }
      })
    } catch (error) {
      return normalizeFilesystemError(error)
    }

    // 枚举结束后再次确认目录及授权。
    await this.pathGuard.revalidate(checked)

    this.assertActive(checked.grant, signal)

    candidates.sort(compareCandidates)

    return candidates
  }

  /**
   * 查询工作空间中的指定目录。
   *
   * 一次调用始终绑定同一 DirectoryGrant。
   */
  async list(
    input: DirectoryQuery,

    signal?: AbortSignal
  ): Promise<DirectoryListing> {
    this.assertNotCancelled(signal)

    // Core 公共入口也需要运行时校验，
    // 不能仅依赖 TypeScript 类型。
    const parsed = DirectoryQuerySchema.safeParse(input)

    if (!parsed.success) {
      throw new CoreError(ErrorCode.INVALID_ARGUMENT, 'Invalid directory query')
    }

    const query = parsed.data
    const grant = this.pathGuard.captureAuthorization(query.workspaceId)
    return runDiscoveryScope(this.pathGuard, grant, signal, (requestSignal) =>
      this.listInternal(query, grant, requestSignal)
    )
  }

  private async listInternal(
    query: DirectoryQuery,
    grant: DirectoryGrant,
    signal: AbortSignal
  ): Promise<DirectoryListing> {
    // 1. 检查目录访问授权。
    const checked = await this.pathGuard.check(
      query.workspaceId,

      query.relativePath,

      'list-directory',
      grant
    )

    this.assertActive(grant, signal)

    // 2. 枚举并排序候选项。
    const candidates = await this.readCandidates(
      checked,

      query,

      signal
    )

    // 3. 仅处理当前页的候选项。
    const page = candidates.slice(
      query.offset,

      query.offset + query.limit
    )

    const entries: FileEntry[] = []

    const issues = new Map<ErrorCode, number>()

    function recordIssue(code: ErrorCode): void {
      issues.set(
        code,

        (issues.get(code) ?? 0) + 1
      )
    }

    // 4. 当前页分批并发。仅实验模式使用目录上下文。
    // allSettled 等待当前批次全部结束，避免请求失败后有游离任务。
    for (let index = 0; index < page.length; index += DIRECTORY_METADATA_CONCURRENCY) {
      this.assertActive(grant, signal)

      const batch = page.slice(index, index + DIRECTORY_METADATA_CONCURRENCY)

      const results = this.pathGuard.usesDirectoryContext()
        ? await this.metadataReader.readDirectoryBatch(checked, batch, signal)
        : await Promise.allSettled(
            batch.map(async (candidate): Promise<FileEntry> => {
              this.assertActive(grant, signal)

              if (candidate.kind === null) {
                throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Unsupported directory entry type')
              }

              const childPath = buildChildPath(query.relativePath, candidate.name)

              const entry = await this.metadataReader.read(
                query.workspaceId,
                childPath,
                candidate.kind,
                grant
              )

              this.assertActive(grant, signal)

              return entry
            })
          )

      // 取消或授权撤销应中止整次请求，而不是作为普通跳过项。
      this.assertActive(grant, signal)

      // Promise.allSettled 保留输入顺序，因此不改变候选项排序与分页。
      for (const result of results) {
        if (result.status === 'fulfilled') {
          entries.push(result.value)
          continue
        }

        const error: unknown = result.reason
        if (!(error instanceof CoreError)) {
          throw error
        }

        switch (error.code) {
          case ErrorCode.PERMISSION_DENIED:
          case ErrorCode.INVALID_ARGUMENT:
          case ErrorCode.NOT_FOUND:
          case ErrorCode.CONFLICT:
            // 保留原来的失败路径父目录身份复检。
            await this.pathGuard.revalidate(checked)
            this.assertActive(grant, signal)
            recordIssue(error.code)
            break

          default:
            throw error
        }
      }
    }

    // 5. 返回之前重新确认被浏览目录。
    await this.pathGuard.revalidate(checked)

    this.assertActive(grant, signal)

    const consumed = query.offset + page.length

    const nextOffset = consumed < candidates.length ? consumed : null

    const listing: DirectoryListing = {
      workspaceId: query.workspaceId,

      relativePath: query.relativePath,

      entries,

      offset: query.offset,

      nextOffset,

      skipped: Array.from(issues, ([code, count]) => ({
        code,
        count
      }))
    }

    // 6. 校验最终协议。
    const result = DirectoryListingSchema.safeParse(listing)

    if (!result.success) {
      throw new CoreError(ErrorCode.INTERNAL_ERROR, 'Invalid directory listing result')
    }

    this.assertActive(grant, signal)
    return result.data
  }
}
