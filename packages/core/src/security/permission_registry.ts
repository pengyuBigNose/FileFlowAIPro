import { ErrorCode } from '@fileflow/protocol'
import { CoreError } from '../errors.js'
import type { FileIdentity } from './filesystem_identity.js'

export interface DirectoryGrant {
  readonly workspaceId: string
  readonly rootPath: string
  readonly identity: FileIdentity
}

// Keep the mutable controller private; the grant's public shape stays unchanged.
const revocations = new WeakMap<DirectoryGrant, AbortController>()

export function getGrantRevocationSignal(grant: DirectoryGrant): AbortSignal | undefined {
  return revocations.get(grant)?.signal
}

function invalidate(grant: DirectoryGrant | null): void {
  if (grant)
    revocations
      .get(grant)
      ?.abort(new CoreError(ErrorCode.PERMISSION_DENIED, 'Workspace authorization has changed'))
}

/**
 * 当前会话的目录授权注册表。
 */
export class PermissionRegistry {
  private grant: DirectoryGrant | null = null

  /**
   * 建立新的会话授权。
   *
   * 即使 Workspace ID 相同，
   * 每次授权也创建新的 Grant 对象。
   */
  replace(workspaceId: string, rootPath: string, identity: FileIdentity): void {
    const previous = this.grant
    const next = Object.freeze({
      workspaceId,
      rootPath,
      identity: Object.freeze({
        dev: identity.dev,
        ino: identity.ino
      })
    })
    revocations.set(next, new AbortController())
    this.grant = next
    invalidate(previous)
  }

  /**
   * 获取当前有效的完整授权记录。
   */
  getGrant(workspaceId: string): DirectoryGrant | null {
    if (this.grant?.workspaceId !== workspaceId) {
      return null
    }
    return this.grant
  }

  /**
   * 保留之前的授权路径查询接口。
   */
  getRoot(workspaceId: string): string | null {
    return this.getGrant(workspaceId)?.rootPath ?? null
  }

  /**
   * 撤销当前会话授权。
   */
  revoke(): void {
    const previous = this.grant
    this.grant = null
    invalidate(previous)
  }
}
