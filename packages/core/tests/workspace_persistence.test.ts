import { describe, expect, it, beforeEach, afterEach } from 'vitest'

import { mkdtemp, mkdir, rm } from 'node:fs/promises'

import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { DatabaseManager, WorkspaceManager, WorkspaceRepository } from '@fileflow/core'

import { ErrorCode } from '@fileflow/protocol'

describe('Workspace Persistence', () => {
  let root: string

  let databasePath: string

  let research: string

  let experiments: string

  let database: DatabaseManager

  let manager: WorkspaceManager

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'fileflow-persistence-'))

    databasePath = join(root, 'fileflow.db')

    research = join(root, 'Research')

    experiments = join(root, 'Experiments')

    await mkdir(research)

    await mkdir(experiments)

    database = new DatabaseManager(databasePath)

    manager = new WorkspaceManager(new WorkspaceRepository(database))
  })

  afterEach(async () => {
    database.close()

    await rm(root, {
      recursive: true,
      force: true
    })
  })

  /**
   * 模拟应用关闭并重新启动。
   */
  function restart(): WorkspaceManager {
    database.close()

    database = new DatabaseManager(databasePath)

    manager = new WorkspaceManager(new WorkspaceRepository(database))

    return manager
  }

  it('preserves workspace identity across restarts', async () => {
    const first = await manager.openDirectory(research)

    restart()

    await manager.restore()

    const second = await manager.openDirectory(research)

    expect(second.id).toBe(first.id)

    expect(second.createdAt).toBe(first.createdAt)

    expect(second.rootPath).toBe(first.rootPath)

    expect(manager.getSnapshot().recent).toHaveLength(1)
  })

  it('restores workspace metadata without granting access', async () => {
    const workspace = await manager.openDirectory(research)

    restart()

    const snapshot = await manager.restore()

    expect(snapshot.status).toBe('pending')

    expect(snapshot.workspace).toEqual(workspace)

    expect(manager.getCurrent()).toBeNull()

    expect(() => {
      manager.getAuthorizedRoot(workspace.id)
    }).toThrow('Workspace is not authorized')
  })

  it('marks a missing workspace as unavailable', async () => {
    const workspace = await manager.openDirectory(research)

    await rm(research, {
      recursive: true
    })

    restart()

    const snapshot = await manager.restore()

    expect(snapshot.status).toBe('unavailable')

    expect(snapshot.workspace?.id).toBe(workspace.id)

    expect(manager.getCurrent()).toBeNull()

    expect(() => {
      manager.getAuthorizedRoot(workspace.id)
    }).toThrow()
  })

  it('preserves history after closing a workspace', async () => {
    const workspace = await manager.openDirectory(research)

    manager.close()

    restart()

    const snapshot = await manager.restore()

    expect(snapshot.status).toBe('empty')

    expect(snapshot.workspace).toBeNull()

    expect(snapshot.recent).toEqual([workspace])
  })

  it('preserves the active workspace when switching fails', async () => {
    const first = await manager.openDirectory(research)

    await expect(manager.openDirectory(join(root, 'missing-directory'))).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND
    })

    expect(manager.getSnapshot().workspace).toEqual(first)

    expect(manager.getAuthorizedRoot(first.id)).toBe(first.rootPath)

    restart()

    const restored = await manager.restore()

    expect(restored.workspace).toEqual(first)

    expect(restored.status).toBe('pending')
  })

  it('does not persist or authorize an invalidated request', async () => {
    const first = await manager.openDirectory(research)

    await expect(manager.openDirectory(experiments, () => false)).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })

    const snapshot = manager.getSnapshot()

    expect(snapshot.workspace).toEqual(first)

    expect(snapshot.status).toBe('authorized')

    expect(snapshot.recent).toHaveLength(1)
  })
})
