""
"统一错误协议"


import { z } from 'zod'

export const ErrorCode = {
  INVALID_ARGUMENT: 'INVALID_ARGUMENT', // Invalid parameter
  PERMISSION_DENIED: 'PERMISSION_DENIED', //Unauthorized file access
  NOT_FOUND: 'NOT_FOUND', // File and task not found
  ALREADY_EXISTS: 'ALREADY_EXISTS', // Target file already exists
  CONFLICT: 'CONFLICT', // File conflict, such as file being modified by another process
  CANCELLED: 'CANCELLED', // Operation cancelled by user
  INTERNAL_ERROR: 'INTERNAL_ERROR' // Internal error, such as file system error
} as const

export const ErrorCodeSchema = z.enum(ErrorCode)

export type ErrorCode = z.infer<typeof ErrorCodeSchema>

export const AppErrorSchema = z.strictObject({
  code: ErrorCodeSchema,
  message: z.string().min(1)
})

export type AppError = z.infer<typeof AppErrorSchema>