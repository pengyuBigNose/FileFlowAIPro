import { describe, expect, it } from 'vitest'

import { createScanPolicy, DEFAULT_SCAN_POLICY } from '@fileflow/core'

describe('Scan Policy', () => {
  it('uses the default resource policy', () => {
    expect(createScanPolicy()).toEqual(DEFAULT_SCAN_POLICY)
  })

  it('accepts bounded policy overrides', () => {
    expect(
      createScanPolicy({
        concurrency: 2,

        maxEntries: 100
      })
    ).toMatchObject({
      concurrency: 2,

      maxEntries: 100,

      maxDepth: 32
    })
  })

  it.each([0, -1, 1.5, 17])('rejects invalid concurrency: %s', (concurrency) => {
    expect(() => {
      createScanPolicy({
        concurrency
      })
    }).toThrow()
  })

  it('rejects excessive entry limits', () => {
    expect(() => {
      createScanPolicy({
        maxEntries: 100_000
      })
    }).not.toThrow()
    expect(() => {
      createScanPolicy({
        maxEntries: 100_001
      })
    }).toThrow()
  })

  it('rejects excessive depth', () => {
    expect(() => {
      createScanPolicy({
        maxDepth: 129
      })
    }).toThrow()
  })

  it('rejects invalid progress intervals', () => {
    expect(() => {
      createScanPolicy({
        progressIntervalMs: -1
      })
    }).toThrow()
  })

  it('returns an immutable policy', () => {
    expect(Object.isFrozen(createScanPolicy())).toBe(true)
  })
})
