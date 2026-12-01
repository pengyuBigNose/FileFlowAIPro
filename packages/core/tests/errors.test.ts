import { describe, expect, it } from 'vitest'

import {
  CoreError,
  toAppError
} from '@fileflow/core'

import { ErrorCode } from '@fileflow/protocol'

describe('Core Error Handling', () => {
  it('creates a typed business error', () => {
    const error = new CoreError(
      ErrorCode.PERMISSION_DENIED,
      'Access denied'
    )

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('CoreError')
    expect(error.code).toBe(ErrorCode.PERMISSION_DENIED)
    expect(error.message).toBe('Access denied')
  })

  it('converts a CoreError into an AppError', () => {
    const error = new CoreError(
      ErrorCode.NOT_FOUND,
      'File not found'
    )

    expect(toAppError(error)).toEqual({
      code: ErrorCode.NOT_FOUND,
      message: 'File not found'
    })
  })

  it('does not expose unexpected internal errors', () => {
    const error = new Error(
      'Internal database or filesystem details'
    )

    expect(toAppError(error)).toEqual({
      code: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected internal error occurred'
    })
  })
})