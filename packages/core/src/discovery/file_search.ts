import type { CatalogQuery, FileEntry } from '@fileflow/protocol'

/**
 * 仅用于搜索和排序的文本规范化。
 *
 * 不修改真实文件名称、路径或索引键。
 */
export function normalizeSearchText(value: string): string {
  return value.normalize('NFKC').toLowerCase()
}

/**
 * 确定性文本比较。
 *
 * 不依赖系统语言环境。
 */
function compareText(first: string, second: string): number {
  if (first < second) {
    return -1
  }
  if (first > second) {
    return 1
  }
  return 0
}

/**
 * 创建文件筛选函数。
 *
 * 搜索关键词只规范化一次。
 */
export function createFilePredicate(query: CatalogQuery): (entry: FileEntry) => boolean {
  const search = normalizeSearchText(query.search?.trim() ?? '')
  const extension = query.extension?.toLowerCase()
  return (entry): boolean => {
    if (query.kind !== undefined && entry.kind !== query.kind) {
      return false
    }
    if (query.category !== undefined && entry.category !== query.category) {
      return false
    }
    if (extension !== undefined) {
      if (entry.kind !== 'file' || entry.extension !== extension) {
        return false
      }
    }
    if (query.minSize !== undefined) {
      if (entry.kind !== 'file' || entry.size < query.minSize) {
        return false
      }
    }
    if (query.maxSize !== undefined) {
      if (entry.kind !== 'file' || entry.size > query.maxSize) {
        return false
      }
    }
    if (search) {
      const name = normalizeSearchText(entry.name)
      const path = normalizeSearchText(entry.relativePath)
      if (!name.includes(search) && !path.includes(search)) {
        return false
      }
    }
    return true
  }
}

/**
 * 创建文件排序比较器。
 */
export function createFileComparator(
  query: CatalogQuery
): (first: FileEntry, second: FileEntry) => number {
  const direction = query.sortDirection === 'asc' ? 1 : -1

  return (first, second): number => {
    // 目录优先不受升序、降序影响。
    if (query.directoriesFirst && first.kind !== second.kind) {
      return first.kind === 'directory' ? -1 : 1
    }

    let result = 0

    switch (query.sortBy) {
      case 'name':
        result = compareText(normalizeSearchText(first.name), normalizeSearchText(second.name))

        break

      case 'relativePath':
        result = compareText(
          normalizeSearchText(first.relativePath),

          normalizeSearchText(second.relativePath)
        )

        break

      case 'size':
        // 当不启用目录优先时，
        // 没有明确大小的目录始终排在最后。
        if (first.size === null && second.size !== null) {
          return 1
        }

        if (first.size !== null && second.size === null) {
          return -1
        }

        if (first.size !== null && second.size !== null) {
          result = first.size < second.size ? -1 : first.size > second.size ? 1 : 0
        }

        break

      case 'modifiedAt':
        result = Date.parse(first.modifiedAt) - Date.parse(second.modifiedAt)

        break
    }

    if (result !== 0) {
      return result * direction
    }

    // 使用未经规范化的真实相对路径打破平局，
    // 保证相同索引版本中的分页顺序稳定。
    return compareText(
      first.relativePath,

      second.relativePath
    )
  }
}
