import { opendir, realpath } from 'node:fs/promises'
import type { BigIntStats } from 'node:fs'
import { ErrorCode } from '@fileflow/protocol'

import { CoreError } from '../errors.js'
import { profileAsync } from '../observability/performance_profiler.js'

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
 * 已授权规范根目录的实验性元数据访问验证。
 *
 * 保留两轮祖先检查、规范路径检查、
 * 目录打开验证以及最终身份检查。
 *
 * 不使用缓存。
 * 不用于文件写入或内容读取。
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
      // 1. 检查所有祖先目录。
      const before = await profileAsync('workspace.root.chain', () =>
        inspectDirectoryChain(rootPath)
      )

      assertCurrent()
      assertRootIdentity(before, grant)

      // 2. 检查规范路径。
      const canonical = await profileAsync('filesystem.realpath', () => realpath(rootPath))

      assertCurrent()

      if (canonical !== rootPath) {
        throw new CoreError(ErrorCode.CONFLICT, 'Workspace root path has changed')
      }

      // 3. 保留实际目录访问验证。
      const directory = await profileAsync('filesystem.opendir', () => opendir(rootPath))

      await profileAsync('filesystem.directory.close', () => directory.close())

      assertCurrent()

      // 4. 再次检查所有祖先目录。
      const after = await profileAsync('workspace.root.chain', () =>
        inspectDirectoryChain(rootPath)
      )

      assertCurrent()
      assertRootIdentity(after, grant)

      // 5. 最终对象身份检查。
      const verified = await inspectEntry(rootPath)

      assertCurrent()
      assertRootIdentity(verified, grant)
    } catch (error) {
      return normalizeFilesystemError(error)
    }
  })
}
