import { describe, expect, it } from 'vitest'

import {
  ErrorCode,
  AppErrorSchema,
  RuntimeInfoSchema,
  RuntimeInfoResultSchema,
  PROTOCOL_VERSION,
  success,
  failure
} from '@fileflow/protocol'

const runtimeInfo = {
  name: 'FileFlow Core',
  version: '0.1.0',
  protocolVersion: PROTOCOL_VERSION
}

describe('Protocol', () => {
  it('accepts valid runtime information', () => {
    const result = RuntimeInfoSchema.safeParse(runtimeInfo)

    expect(result.success).toBe(true)
  })

  it('rejects an unsupported protocol version', () => {
    const result = RuntimeInfoSchema.safeParse({
      ...runtimeInfo,
      protocolVersion: 999
    })

    expect(result.success).toBe(false)
  })

  it('accepts a successful response', () => {
    const response = success(runtimeInfo)

    expect(
      RuntimeInfoResultSchema.safeParse(response).success
    ).toBe(true)
  })

  it('accepts a failed response', () => {
    const response = failure({
      code: ErrorCode.PERMISSION_DENIED,
      message: 'Access denied'
    })

    expect(
      RuntimeInfoResultSchema.safeParse(response).success
    ).toBe(true)
  })

  it('rejects a successful response without data', () => {
    const result = RuntimeInfoResultSchema.safeParse({
      success: true
    })

    expect(result.success).toBe(false)
  })

  it('rejects a response containing both data and error', () => {
    const result = RuntimeInfoResultSchema.safeParse({
      success: true,
      data: runtimeInfo,
      error: {
        code: ErrorCode.INTERNAL_ERROR,
        message: 'Unexpected error'
      }
    })

    expect(result.success).toBe(false)
  })

  it('rejects an unknown error code', () => {
    const result = AppErrorSchema.safeParse({
      code: 'UNKNOWN_CODE',
      message: 'Invalid error'
    })

    expect(result.success).toBe(false)
  })
})