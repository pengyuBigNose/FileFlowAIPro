import { describe, expect, it } from 'vitest'

import { PermissionRegistry } from '../src/security/permission_registry'

describe('Permission Registry', () => {
  it('starts without authorization', () => {
    const registry = new PermissionRegistry()

    expect(registry.getRoot('workspace-a')).toBeNull()
  })

  it('registers an authorized directory', () => {
    const registry = new PermissionRegistry()

    registry.replace('workspace-a', 'D:/Research')

    expect(registry.getRoot('workspace-a')).toBe('D:/Research')

    expect(registry.getRoot('workspace-b')).toBeNull()
  })

  it('replaces previous authorization', () => {
    const registry = new PermissionRegistry()

    registry.replace('workspace-a', 'D:/Research')

    registry.replace('workspace-b', 'D:/Experiments')

    expect(registry.getRoot('workspace-a')).toBeNull()

    expect(registry.getRoot('workspace-b')).toBe('D:/Experiments')
  })

  it('revokes authorization', () => {
    const registry = new PermissionRegistry()

    registry.replace('workspace-a', 'D:/Research')

    registry.revoke()

    expect(registry.getRoot('workspace-a')).toBeNull()
  })
})
