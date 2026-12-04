const BYTE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'] as const

/**
 * 用于界面展示文件逻辑大小。
 *
 * 原始统计字节数字符串保持不变。
 */
export function formatBytes(value: number | string | null, locale: string): string {
  if (value === null) {
    return '—'
  }

  const bytes = BigInt(value)

  let unit = 0

  let divisor = 1n

  while (bytes >= divisor * 1024n && unit < BYTE_UNITS.length - 1) {
    divisor *= 1024n

    unit++
  }

  const formatter = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1
  })

  if (unit === 0) {
    return `${formatter.format(bytes)} B`
  }

  // 使用 BigInt 计算舍入后的十分位。
  const tenths = (bytes * 10n + divisor / 2n) / divisor

  return `${formatter.format(Number(tenths) / 10)} ` + BYTE_UNITS[unit]
}

export function formatFileDate(value: string | null, locale: string): string {
  if (value === null) {
    return '—'
  }

  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value))
}
