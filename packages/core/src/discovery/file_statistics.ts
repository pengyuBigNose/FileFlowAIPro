import {
  REGULAR_FILE_CATEGORIES,
  FileStatisticsSchema,
  type FileEntry,
  type FileStatistics,
  type RegularFileCategory
} from '@fileflow/protocol'

interface CategoryCounter {
  count: number
  totalBytes: bigint
}

/**
 * 根据扫描元数据计算文件统计信息。
 *
 * 不访问文件系统，也不读取文件正文。
 */
export function calculateFileStatistics(entries: readonly FileEntry[]): FileStatistics {
  let totalFiles = 0
  let totalDirectories = 0
  let hiddenEntries = 0
  let totalBytes = 0n
  const categories = new Map<RegularFileCategory, CategoryCounter>()

  for (const category of REGULAR_FILE_CATEGORIES) {
    categories.set(category, {
      count: 0,
      totalBytes: 0n
    })
  }

  for (const entry of entries) {
    if (entry.hidden) {
      hiddenEntries++
    }

    if (entry.kind === 'directory') {
      totalDirectories++
      continue
    }

    totalFiles++
    const size = BigInt(entry.size)
    totalBytes += size
    const counter = categories.get(entry.category)!
    counter.count++
    counter.totalBytes += size
  }

  return FileStatisticsSchema.parse({
    totalEntries: entries.length,
    totalFiles,
    totalDirectories,
    totalBytes: totalBytes.toString(),
    hiddenEntries,
    categories: Array.from(categories, ([category, counter]) => ({
      category,
      count: counter.count,
      totalBytes: counter.totalBytes.toString()
    }))
  })
}
