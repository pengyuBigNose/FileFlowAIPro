import { describe, expect, it } from 'vitest'

import { PermissionRegistry } from '../src/security/permission_registry'

const firstIdentity = {
  dev: 1n,
  ino: 100n
}

const secondIdentity = {
  dev: 1n,
  ino: 200n
}

describe('Permission Registry', () => {
  it('starts without authorization', () => {
    const registry = new PermissionRegistry()

    expect(registry.getRoot('workspace-a')).toBeNull()
  })

  it('registers an authorized directory', () => {
    const registry = new PermissionRegistry()

    registry.replace('workspace-a', 'D:/Research', firstIdentity)

    expect(registry.getRoot('workspace-a')).toBe('D:/Research')

    expect(registry.getRoot('workspace-b')).toBeNull()

    expect(registry.getGrant('workspace-a')?.identity).toEqual(firstIdentity)
  })

  it('replaces previous authorization', () => {
    const registry = new PermissionRegistry()

    registry.replace('workspace-a', 'D:/Research', firstIdentity)

    registry.replace('workspace-b', 'D:/Experiments', secondIdentity)

    expect(registry.getRoot('workspace-a')).toBeNull()

    expect(registry.getRoot('workspace-b')).toBe('D:/Experiments')
  })

  it('revokes authorization', () => {
    const registry = new PermissionRegistry()

    registry.replace('workspace-a', 'D:/Research', firstIdentity)

    registry.revoke()

    expect(registry.getGrant('workspace-a')).toBeNull()
  })

  it('creates a new grant when reauthorizing the same workspace', () => {
    const registry = new PermissionRegistry()

    registry.replace('workspace-a', 'D:/Research', firstIdentity)

    const first = registry.getGrant('workspace-a')

    registry.replace('workspace-a', 'D:/Research', firstIdentity)

    const second = registry.getGrant('workspace-a')

    expect(first).toEqual(second)

    expect(first).not.toBe(second)
  })

  it('protects grant data from external mutation', () => {
    const registry = new PermissionRegistry()

    const identity = {
      dev: 1n,
      ino: 100n
    }

    registry.replace('workspace-a', 'D:/Research', identity)

    identity.ino = 999n

    const grant = registry.getGrant('workspace-a')

    expect(grant?.identity.ino).toBe(100n)

    expect(Object.isFrozen(grant)).toBe(true)

    expect(Object.isFrozen(grant?.identity)).toBe(true)
  })
})
