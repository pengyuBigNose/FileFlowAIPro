import { realpath } from 'node:fs/promises'
import type { BigIntStats } from 'node:fs'
import { ErrorCode } from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import { profileAsync } from '../observability/performance_profiler.js'
import { runFilesystemIO, openBudgetedDirectory } from '../concurrency/filesystem_io.js'
import { validateRootPath } from '../workspace/directory_validator.js'
import { getFileIdentity, sameFileIdentity } from './filesystem_identity.js'
import {
  inspectDirectoryChain,
  inspectEntry,
  normalizeFilesystemError
} from './filesystem_inspector.js'
import type { DirectoryGrant } from './permission_registry.js'

function assertRootIdentity(metadata: BigIntStats, grant: DirectoryGrant): void {
  if (!metadata.isDirectory() || !sameFileIdentity(getFileIdentity(metadata), grant.identity)) {
    throw new CoreError(ErrorCode.CONFLICT, 'Workspace root identity has changed')
  }
}

/**
 * Experimental metadata-only validation of an already authorized canonical root.
 * Keeps two sequential ancestor sweeps, canonical checks, open/close and final
 * identity checks. It intentionally omits the middle ancestor sweep of the
 * authorization validator. This is NOT a proof of equivalent TOCTOU protection.
 * No result cache, TTL, global state, or fallback to a less strict check.
 */
export async function verifyGrantedRootForDiscovery(
  grant: DirectoryGrant,
  assertCurrent: () => void
): Promise<void> {
  return profileAsync('workspace.root.access', async () => {
    assertCurrent()
    const rootPath = validateRootPath(grant.rootPath)
    if (rootPath !== grant.rootPath) {
      throw new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace root must be canonical')
    }

    try {
      const before = await profileAsync('workspace.root.chain', () =>
        inspectDirectoryChain(rootPath)
      )
      assertCurrent()
      assertRootIdentity(before, grant)

      const canonical = await runFilesystemIO('filesystem.realpath', () => realpath(rootPath))
      assertCurrent()
      if (canonical !== rootPath) {
        throw new CoreError(ErrorCode.CONFLICT, 'Workspace root path has changed')
      }

      // Still verify that the authorized root is actually accessible as a directory.
      // Always close a successfully acquired handle, even if authorization changes.
      const directory = await openBudgetedDirectory(rootPath, 'validation')
      await directory.close()
      assertCurrent()

      const after = await profileAsync('workspace.root.chain', () =>
        inspectDirectoryChain(rootPath)
      )
      assertCurrent()
      assertRootIdentity(after, grant)

      const verified = await inspectEntry(rootPath)
      assertCurrent()
      assertRootIdentity(verified, grant)
    } catch (error) {
      return normalizeFilesystemError(error)
    }
  })
}
