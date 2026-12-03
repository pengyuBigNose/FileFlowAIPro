'文件操作测试，11个测试'

import { describe, expect, it } from 'vitest'

import { FileEntrySchema, FileCategorySchema, type RegularFileEntry } from '@fileflow/protocol'

const file: RegularFileEntry = {
  workspaceId: '8db1c6a2-81e6-4f47-9fa4-f1d527bb7ef9',

  relativePath: 'papers/report.pdf',

  name: 'report.pdf',

  kind: 'file',

  category: 'document',

  extension: 'pdf',

  size: 1024,

  createdAt: '2026-12-01T08:00:00.000Z',

  modifiedAt: '2026-12-02T08:00:00.000Z',

  hidden: false
}

describe('File Protocol', () => {
  it('accepts valid file metadata', () => {
    expect(FileEntrySchema.safeParse(file).success).toBe(true)
  })

  it('accepts valid directory metadata', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,

        relativePath: 'papers',

        name: 'papers',

        kind: 'directory',

        category: 'directory',

        extension: '',

        size: null
      }).success
    ).toBe(true)
  })

  it('accepts unavailable creation time', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,
        createdAt: null
      }).success
    ).toBe(true)
  })

  it('rejects negative file sizes', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,
        size: -1
      }).success
    ).toBe(false)
  })

  it('rejects unsafe file size integers', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,
        size: Number.MAX_SAFE_INTEGER + 1
      }).success
    ).toBe(false)
  })

  it('rejects invalid categories', () => {
    expect(FileCategorySchema.safeParse('invalid-category').success).toBe(false)
  })

  it('rejects directory categories for regular files', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,
        category: 'directory'
      }).success
    ).toBe(false)
  })

  it('rejects absolute paths', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,
        relativePath: 'D:/Research/report.pdf'
      }).success
    ).toBe(false)
  })

  it('rejects traversal paths', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,
        relativePath: '../report.pdf'
      }).success
    ).toBe(false)
  })

  it('rejects mismatched file names', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,
        name: 'different.pdf'
      }).success
    ).toBe(false)
  })

  it('rejects unexpected absolute path fields', () => {
    expect(
      FileEntrySchema.safeParse({
        ...file,
        absolutePath: 'D:/Research/report.pdf'
      }).success
    ).toBe(false)
  })
})
