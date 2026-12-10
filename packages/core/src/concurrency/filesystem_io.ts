import { opendir } from 'node:fs/promises'
import type { Dir, Dirent, OpenDirOptions } from 'node:fs'
import { profileAsync, type PerformanceOperation } from '../observability/performance_profiler.js'
import { getResourceBudget } from './resource_budget.js'
import { captureFilesystemScope } from './filesystem_scope.js'

export type FilesystemOperation = Extract<PerformanceOperation, `filesystem.${string}`>
export type DirectoryHandleKind = 'traversal' | 'validation'

/** Only leaf filesystem requests, never composite PathGuard or metadata tasks. */
export function runFilesystemIO<T>(
  operation: FilesystemOperation,
  execute: () => Promise<T>
): Promise<T> {
  const budget = getResourceBudget()
  const scope = captureFilesystemScope(budget)
  try {
    scope.assertActive()
  } catch (error) {
    return Promise.reject(error)
  }
  return budget.io.run(() => {
    scope.assertActive()
    return profileAsync(operation, execute)
  }, scope.signal)
}

export interface BudgetedDirectory {
  read(): Promise<Dirent | null>
  close(): Promise<void>
}

/** Preserve the primary exception; close failures independently poison the budget. */
export async function withDirectoryCleanup<T>(
  directory: BudgetedDirectory,
  execute: () => Promise<T>
): Promise<T> {
  let failed = false
  try {
    return await execute()
  } catch (error) {
    failed = true
    throw error
  } finally {
    try {
      await directory.close()
    } catch (error) {
      if (!failed) throw error
    }
  }
}

/** Reserve before open, release after close. A failed open releases its reservation. */
export async function openBudgetedDirectory(
  path: string,
  kind: DirectoryHandleKind,
  options?: OpenDirOptions
): Promise<BudgetedDirectory> {
  const budget = getResourceBudget()
  const scope = captureFilesystemScope(budget)
  const pool = kind === 'traversal' ? budget.traversal : budget.validation
  scope.assertActive()
  const release = pool.tryAcquire() ?? (await pool.acquire(scope.signal))
  let dir: Dir
  try {
    scope.assertActive()
    dir = await budget.io.run(() => {
      scope.assertActive()
      return profileAsync('filesystem.opendir', () => opendir(path, options))
    }, scope.signal)
  } catch (error) {
    release()
    throw error
  }
  // An open already in flight may finish after cancellation. Return its handle
  // to the caller so the caller's cleanup boundary still owns it.
  let closing: Promise<void> | undefined
  let reading: Promise<Dirent | null> | undefined
  return {
    read: () => {
      if (closing || reading)
        return Promise.reject(new Error('Directory is closing or already reading'))
      const task = budget.io.run(() => {
        scope.assertActive()
        return profileAsync('filesystem.directory.read', () => dir.read())
      }, scope.signal)
      reading = task
      return task.finally(() => {
        reading = undefined
      })
    },
    close: () => {
      closing ??= (async () => {
        // Never close concurrently with an in-flight read, even on cancellation.
        if (reading) await reading.catch(() => undefined)
        try {
          await budget.cleanup.run(async () => {
            try {
              await profileAsync('filesystem.directory.close', () => dir.close())
            } catch (error) {
              if ((error as NodeJS.ErrnoException | null)?.code !== 'ERR_DIR_CLOSED') throw error
            }
          })
        } catch (error) {
          // Unknown handle state: retain the lease, wake normal waiters with a
          // fatal failure, and require a controlled restart. Cleanup stays usable.
          throw budget.recordCloseFailure(kind, error)
        }
        release()
      })()
      return closing
    }
  }
}
