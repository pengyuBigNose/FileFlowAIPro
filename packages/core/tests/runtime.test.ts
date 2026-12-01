import { describe, expect, it } from 'vitest'

import { getRuntimeInfo } from '@fileflow/core'

import {
  PROTOCOL_VERSION,
  RuntimeInfoSchema
} from '@fileflow/protocol'

describe('FileFlow Core Runtime', () => {
  it('returns runtime information', () => {
    const info = getRuntimeInfo()

    expect(info).toEqual({
      name: 'FileFlow Core',
      version: '0.1.0',
      protocolVersion: PROTOCOL_VERSION
    })
  })

  it('satisfies the shared runtime protocol', () => {
    const info = getRuntimeInfo()

    expect(
      RuntimeInfoSchema.safeParse(info).success
    ).toBe(true)
  })
})