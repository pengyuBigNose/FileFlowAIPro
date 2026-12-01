import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { mkdtemp, mkdir, realpath, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { DatabaseManager, WorkspaceManager, WorkspaceRepository } from '@fileflow/core'
import { ErrorCode, WorkspaceSchema } from '@fileflow/protocol'

describe('Workspace Manager', () => {
  let manager: WorkspaceManager
  let root: string
  let research: string
  let experiments: string
  let database: DatabaseManager
  beforeEach(async () => {
    database = new DatabaseManager(':memory:')
    manager = new WorkspaceManager(new WorkspaceRepository(database))
    root = await mkdtemp(join(tmpdir(), 'fileflow-workspace-'))
    research = join(root, 'Research')
    experiments = join(root, 'Experiments')
    await mkdir(research)
    await mkdir(experiments)
  })

  afterEach(async () => {
    database.close()
    await rm(root, {
      recursive: true,
      force: true
    })
  })

  it('starts without an active workspace', () => {
    expect(manager.getCurrent()).toBeNull()
  })

  it('creates a valid workspace', async () => {
    const workspace = await manager.openDirectory(research)
    expect(workspace.name).toBe('Research')
    expect(workspace.rootPath).toBe(await realpath(research))
    expect(WorkspaceSchema.safeParse(workspace).success).toBe(true)
    expect(manager.getCurrent()).toEqual(workspace)
    expect(manager.getAuthorizedRoot(workspace.id)).toBe(workspace.rootPath)
  })

  it('rejects relative paths', async () => {
    await expect(manager.openDirectory('../Research')).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects nonexistent directories', async () => {
    await expect(manager.openDirectory(join(root, 'not-exist'))).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND
    })
  })

  it('rejects regular files', async () => {
    const file = join(root, 'paper.txt')
    await writeFile(file, 'FileFlow test document')
    await expect(manager.openDirectory(file)).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects filesystem roots', async () => {
    await expect(manager.openDirectory(parse(root).root)).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('switches workspaces and revokes previous authorization', async () => {
    const first = await manager.openDirectory(research)
    const second = await manager.openDirectory(experiments)
    expect(first.id).not.toBe(second.id)
    expect(manager.getCurrent()).toEqual(second)
    expect(() => {
      manager.getAuthorizedRoot(first.id)
    }).toThrow()
    expect(manager.getAuthorizedRoot(second.id)).toBe(second.rootPath)
  })

  it('preserves the previous workspace if switching fails', async () => {
    const first = await manager.openDirectory(research)
    await expect(manager.openDirectory(join(root, 'missing-directory'))).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND
    })
    expect(manager.getCurrent()).toEqual(first)
    expect(manager.getAuthorizedRoot(first.id)).toBe(first.rootPath)
  })

  it('revokes authorization when closing a workspace', async () => {
    const workspace = await manager.openDirectory(research)
    expect(manager.close()).toBeNull()
    expect(manager.getCurrent()).toBeNull()
    expect(() => {
      manager.getAuthorizedRoot(workspace.id)
    }).toThrow()
    // 关闭工作空间不会删除真实目录。
    expect(await realpath(research)).toBe(workspace.rootPath)
  })

  it('does not expose mutable internal workspace state', async () => {
    const workspace = await manager.openDirectory(research)
    workspace.name = 'Modified externally'
    expect(manager.getCurrent()?.name).toBe('Research')
  })

  it('rejects concurrent workspace changes', async () => {
    const pending = manager.openDirectory(research)
    await expect(manager.openDirectory(experiments)).rejects.toMatchObject({
      code: ErrorCode.CONFLICT
    })
    await pending
  })

  it('rejects closing while directory validation is in progress', async () => {
    const pending = manager.openDirectory(research)
    expect(() => manager.close()).toThrow()
    await pending
  })
})
