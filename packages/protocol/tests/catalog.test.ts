import { describe, expect, it } from 'vitest'

import {
  CatalogQuerySchema,
  CatalogLookupSchema,
  ByteCountSchema,
  MAX_CATALOG_PAGE_SIZE,
  type CatalogQuery
} from '@fileflow/protocol'

const query: CatalogQuery = {
  workspaceId: '8db1c6a2-81e6-4f47-9fa4-f1d527bb7ef9',

  taskId: 'd981e102-bd53-42dc-8bcf-5aed10c15c81',

  sortBy: 'name',

  sortDirection: 'asc',

  directoriesFirst: true,

  offset: 0,

  limit: 100
}

describe('Catalog Protocol', () => {
  it('accepts a valid catalog query', () => {
    expect(CatalogQuerySchema.safeParse(query).success).toBe(true)
  })

  it('accepts combined search and filter options', () => {
    expect(
      CatalogQuerySchema.safeParse({
        ...query,

        search: 'network',

        category: 'document',

        extension: 'pdf',

        minSize: 1024
      }).success
    ).toBe(true)
  })

  it('rejects invalid page sizes', () => {
    expect(
      CatalogQuerySchema.safeParse({
        ...query,

        limit: MAX_CATALOG_PAGE_SIZE + 1
      }).success
    ).toBe(false)
  })

  it('rejects reversed size ranges', () => {
    expect(
      CatalogQuerySchema.safeParse({
        ...query,

        minSize: 100,

        maxSize: 10
      }).success
    ).toBe(false)
  })

  it('rejects invalid sorting fields', () => {
    expect(
      CatalogQuerySchema.safeParse({
        ...query,

        sortBy: 'absolutePath'
      }).success
    ).toBe(false)
  })

  it('rejects arbitrary absolute path parameters', () => {
    expect(
      CatalogQuerySchema.safeParse({
        ...query,

        absolutePath: 'C:/Windows'
      }).success
    ).toBe(false)
  })

  it('rejects traversal paths in lookup requests', () => {
    expect(
      CatalogLookupSchema.safeParse({
        workspaceId: query.workspaceId,

        taskId: query.taskId,

        relativePath: '../secret.txt'
      }).success
    ).toBe(false)
  })

  it('supports exact byte counts above safe integer range', () => {
    expect(ByteCountSchema.safeParse('9007199254740992').success).toBe(true)
  })

  it.each(['-1', '1.5', '1e10', '001'])('rejects invalid byte count: %s', (value) => {
    expect(ByteCountSchema.safeParse(value).success).toBe(false)
  })
})
