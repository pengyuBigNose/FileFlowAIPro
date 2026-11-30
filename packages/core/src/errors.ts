import {
  ErrorCode,
  type AppError
} from '@fileflow/protocol'

export class CoreError extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, message: string) {
    super(message.trim() || 'Operation failed')

    this.name = 'CoreError'
    this.code = code
  }
}

export function toAppError(error: unknown): AppError {
  if (error instanceof CoreError) {
    return {
      code: error.code,
      message: error.message
    }
  }

  return {
    code: ErrorCode.INTERNAL_ERROR,
    message: 'An unexpected internal error occurred'
  }
}