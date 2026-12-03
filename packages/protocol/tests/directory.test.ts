import { describe, expect, it } from 'vitest'

import {
  DirectoryQuerySchema,
  DirectoryListRequestSchema,
  DirectoryListingSchema,
  MAX_DIRECTORY_PAGE_SIZE,
  MAX_DIRECTORY_ENTRIES,
  type DirectoryQuery
} from '@fileflow/protocol'

const workspaceId = '8db1c6a2-81e6-4f47-9fa4-f1d527bb7ef9'

const query: DirectoryQuery = {
  workspaceId,

  relativePath: '.',

  includeHidden: false,

  directoriesOnly: false,

  offset: 0,

  limit: 100
}

describe('Directory Protocol', () => {
  it('accepts the workspace root', () => {
    expect(DirectoryQuerySchema.safeParse(query).success).toBe(true)
  })

  it('accepts nested relative directories', () => {
    expect(
      DirectoryQuerySchema.safeParse({
        ...query,
        relativePath: 'papers/2026'
      }).success
    ).toBe(true)
  })

  it.each(['', '..', '../outside', 'papers/../outside', '/etc', 'C:/Windows', 'papers\\2026'])(
    'rejects invalid directory path: %s',
    (relativePath) => {
      expect(
        DirectoryQuerySchema.safeParse({
          ...query,
          relativePath
        }).success
      ).toBe(false)
    }
  )

  it('rejects negative offsets', () => {
    expect(
      DirectoryQuerySchema.safeParse({
        ...query,
        offset: -1
      }).success
    ).toBe(false)
  })

  it('rejects excessive offsets', () => {
    expect(
      DirectoryQuerySchema.safeParse({
        ...query,
        offset: MAX_DIRECTORY_ENTRIES + 1
      }).success
    ).toBe(false)
  })

  it.each([0, -1, 1.5, MAX_DIRECTORY_PAGE_SIZE + 1])('rejects invalid page size: %s', (limit) => {
    expect(
      DirectoryQuerySchema.safeParse({
        ...query,
        limit
      }).success
    ).toBe(false)
  })

  it('rejects unexpected request fields', () => {
    expect(
      DirectoryQuerySchema.safeParse({
        ...query,
        absolutePath: 'C:/Windows'
      }).success
    ).toBe(false)
  })

  it('accepts the IPC request tuple', () => {
    expect(DirectoryListRequestSchema.safeParse([query]).success).toBe(true)
  })

  it('accepts an empty directory listing', () => {
    expect(
      DirectoryListingSchema.safeParse({
        workspaceId,
        relativePath: '.',
        entries: [],
        offset: 0,
        nextOffset: null,
        skipped: []
      }).success
    ).toBe(true)
  })

  it('rejects a non-advancing next offset', () => {
    expect(
      DirectoryListingSchema.safeParse({
        workspaceId,
        relativePath: '.',
        entries: [],
        offset: 100,
        nextOffset: 100,
        skipped: []
      }).success
    ).toBe(false)
  })
})
