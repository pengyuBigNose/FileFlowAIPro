import { extname } from 'node:path'

import { REGULAR_FILE_CATEGORIES, type RegularFileCategory } from '@fileflow/protocol'

const CATEGORY_EXTENSIONS = {
  document: ['pdf', 'doc', 'docx', 'txt', 'md', 'markdown', 'rtf', 'odt', 'epub', 'tex'],
  image: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico', 'tiff', 'tif', 'heic', 'avif'],
  audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'opus', 'wma'],
  video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'webm', 'm4v', 'flv', 'mpeg'],
  archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'tgz'],
  spreadsheet: ['xls', 'xlsx', 'xlsm', 'csv', 'tsv', 'ods'],
  presentation: ['ppt', 'pptx', 'odp'],
  code: [
    'js',
    'jsx',
    'ts',
    'tsx',
    'mjs',
    'cjs',
    'py',
    'c',
    'cpp',
    'h',
    'hpp',
    'java',
    'go',
    'rs',
    'kt',
    'swift',
    'html',
    'css',
    'scss',
    'vue',
    'sql',
    'ipynb',
    'lua',
    'rb',
    'php'
  ],

  data: [
    'json',
    'jsonl',
    'yaml',
    'yml',
    'xml',
    'toml',
    'ini',
    'log',
    'db',
    'sqlite',
    'sqlite3',
    'parquet',
    'pcap',
    'pcapng'
  ],
  executable: ['exe', 'msi', 'dll', 'bat', 'cmd', 'ps1', 'sh', 'com', 'scr', 'appimage'],
  other: []
} satisfies Record<RegularFileCategory, readonly string[]>

/**
 * 构建扩展名到文件分类的映射。
 *
 * 初始化一次，后续 O(1) 平均时间查询。
 */
const extensionMap = new Map<string, RegularFileCategory>()

for (const category of REGULAR_FILE_CATEGORIES) {
  for (const extension of CATEGORY_EXTENSIONS[category]) {
    if (extensionMap.has(extension)) {
      throw new Error(`Duplicate file extension: ${extension}`)
    }

    extensionMap.set(extension, category)
  }
}

/**
 * 获取标准化扩展名。
 */
export function getFileExtension(name: string): string {
  return extname(name).slice(1).toLowerCase()
}

/**
 * 根据文件名称推断文件业务分类。
 */
export function classifyFile(name: string): RegularFileCategory {
  const extension = getFileExtension(name)

  return extensionMap.get(extension) ?? 'other'
}

/**
 * 第一版隐藏文件命名策略。
 */
export function isHiddenName(name: string): boolean {
  return name.startsWith('.')
}
