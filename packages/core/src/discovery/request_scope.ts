import { addAbortListener } from 'node:events'
import { ErrorCode } from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import type { PathGuard } from '../security/path_guard.js'
import { getGrantRevocationSignal, type DirectoryGrant } from '../security/permission_registry.js'
import { runWithFilesystemScope } from '../concurrency/filesystem_scope.js'

/** Normalize user cancellation; preserve grant revocation and resource failure reasons. */
export async function runDiscoveryScope<T>(
  guard: PathGuard,
  grant: DirectoryGrant,
  externalSignal: AbortSignal | undefined,
  execute: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const userStop = new AbortController()
  const cancel = (): void => {
    userStop.abort(new CoreError(ErrorCode.CANCELLED, 'Discovery request was cancelled'))
  }
  if (externalSignal?.aborted) cancel()
  const subscription =
    externalSignal && !externalSignal.aborted ? addAbortListener(externalSignal, cancel) : undefined
  try {
    const revoked = getGrantRevocationSignal(grant)
    const signal = revoked ? AbortSignal.any([userStop.signal, revoked]) : userStop.signal
    signal.throwIfAborted()
    guard.assertAuthorization(grant)
    return await runWithFilesystemScope(
      signal,
      () => guard.assertAuthorization(grant),
      async (activeSignal) => {
        const result = await execute(activeSignal)
        activeSignal.throwIfAborted()
        guard.assertAuthorization(grant)
        return result
      }
    )
  } finally {
    subscription?.[Symbol.dispose]()
  }
}
