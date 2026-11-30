"统一响应协议"

import { z } from 'zod'
import { AppErrorSchema, type AppError } from './errors.js'

export type Result<T> =
  | {
      success: true
      data: T
    }
  | {
      success: false
      error: AppError
    }

export function success<T>(data: T): Result<T> {
  return {
    success: true,
    data
  }
}

export function failure(error: AppError): Result<never> {
  return {
    success: false,
    error
  }
}

export function createResultSchema<T extends z.ZodType>(
  dataSchema: T
) {
  return z.discriminatedUnion('success', [
    z.strictObject({
      success: z.literal(true),
      data: dataSchema
    }),

    z.strictObject({
      success: z.literal(false),
      error: AppErrorSchema
    })
  ])
}