import { describe, expect, it } from 'vitest'

import { calculateFileStatistics } from '@fileflow/core'

import type { RegularFileEntry, DirectoryEntry } from '@fileflow/protocol'

const base: RegularFileEntry = {
  workspaceId: '8db1c6a2-81e6-4f47-9fa4-f1d527bb7ef9',

  relativePath: 'report.pdf',

  name: 'report.pdf',

  kind: 'file',

  category: 'document',

  extension: 'pdf',

  size: 100,

  createdAt: null,

  modifiedAt: '2026-12-01T08:00:00.000Z',

  hidden: false
}

const directory: DirectoryEntry = {
  ...base,

  relativePath: 'papers',

  name: 'papers',

  kind: 'directory',

  category: 'directory',

  extension: '',

  size: null
}

describe('File Statistics', () => {
  it('returns zero statistics for an empty catalog', () => {
    const result = calculateFileStatistics([])

    expect(result).toMatchObject({
      totalEntries: 0,

      totalFiles: 0,

      totalDirectories: 0,

      totalBytes: '0',

      hiddenEntries: 0
    })
  })

  it('counts files and directories separately', () => {
    const result = calculateFileStatistics([base, directory])

    expect(result).toMatchObject({
      totalEntries: 2,

      totalFiles: 1,

      totalDirectories: 1,

      totalBytes: '100'
    })
  })

  it('aggregates file categories', () => {
    const result = calculateFileStatistics([
      base,

      {
        ...base,

        relativePath: 'another.pdf',

        name: 'another.pdf',

        size: 200
      }
    ])

    expect(result.categories).toContainEqual({
      category: 'document',

      count: 2,

      totalBytes: '300'
    })
  })

  it('counts hidden entries', () => {
    const result = calculateFileStatistics([
      {
        ...base,

        name: '.hidden',

        relativePath: '.hidden',

        extension: '',

        category: 'other',

        hidden: true
      },

      directory
    ])

    expect(result.hiddenEntries).toBe(1)
  })

  it('preserves exact byte totals beyond Number.MAX_SAFE_INTEGER', () => {
    const result = calculateFileStatistics([
      {
        ...base,

        size: Number.MAX_SAFE_INTEGER
      },

      {
        ...base,

        name: 'second.pdf',

        relativePath: 'second.pdf',

        size: 2
      }
    ])

    expect(result.totalBytes).toBe('9007199254740993')
  })
})
