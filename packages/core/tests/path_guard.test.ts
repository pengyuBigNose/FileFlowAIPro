import { describe, expect, it, beforeEach, afterEach } from 'vitest'

import { mkdtemp, mkdir, writeFile, rm, realpath, rename, symlink, link } from 'node:fs/promises'

import { join } from 'node:path'

import { tmpdir } from 'node:os'

import { DatabaseManager, WorkspaceManager, WorkspaceRepository, PathGuard } from '@fileflow/core'

import { ErrorCode, type Workspace } from '@fileflow/protocol'

describe('Path Guard', () => {
  let temporaryRoot: string
  let workspaceRoot: string
  let outsideRoot: string
  let database: DatabaseManager
  let manager: WorkspaceManager
  let guard: PathGuard
  let workspace: Workspace
  beforeEach(async () => {
    temporaryRoot = await realpath(await mkdtemp(join(tmpdir(), 'fileflow-security-')))
    workspaceRoot = join(temporaryRoot, 'workspace')

    outsideRoot = join(temporaryRoot, 'outside')

    await mkdir(workspaceRoot)

    await mkdir(outsideRoot)

    await mkdir(join(workspaceRoot, 'data'))

    await writeFile(
      join(workspaceRoot, 'data', 'report.txt'),

      'FileFlow security test'
    )

    await writeFile(
      join(outsideRoot, 'secret.txt'),

      'Synthetic external data'
    )

    database = new DatabaseManager(':memory:')

    manager = new WorkspaceManager(new WorkspaceRepository(database))

    guard = new PathGuard(manager)

    workspace = await manager.openDirectory(workspaceRoot)

    workspaceRoot = workspace.rootPath
  })

  afterEach(async () => {
    database.close()

    await rm(temporaryRoot, {
      recursive: true,
      force: true
    })
  })

  // ---------------------------------------
  // 正常操作
  // ---------------------------------------

  it('validates an existing regular file', async () => {
    const checked = await guard.check(workspace.id, 'data/report.txt', 'read-file')

    expect(checked.absolutePath).toBe(join(workspaceRoot, 'data', 'report.txt'))

    expect(checked.exists).toBe(true)

    expect(checked.identity.ino).toBeGreaterThan(0n)
  })

  it('validates a nested directory', async () => {
    const checked = await guard.check(workspace.id, 'data', 'list-directory')

    expect(checked.absolutePath).toBe(join(workspaceRoot, 'data'))
  })

  it('validates the authorized workspace root', async () => {
    const checked = await guard.check(workspace.id, '.', 'list-directory')

    expect(checked.absolutePath).toBe(workspaceRoot)
  })

  // ---------------------------------------
  // 授权检查
  // ---------------------------------------

  it('rejects an unknown workspace ID', async () => {
    await expect(
      guard.check('unknown-workspace', 'data/report.txt', 'read-file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects access after closing a workspace', async () => {
    manager.close()

    await expect(guard.check(workspace.id, 'data/report.txt', 'read-file')).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects the previous workspace after switching', async () => {
    await manager.openDirectory(outsideRoot)

    await expect(guard.check(workspace.id, 'data/report.txt', 'read-file')).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects restored workspaces without session authorization', async () => {
    const restoredManager = new WorkspaceManager(new WorkspaceRepository(database))

    await restoredManager.restore()

    const restoredGuard = new PathGuard(restoredManager)

    await expect(
      restoredGuard.check(workspace.id, 'data/report.txt', 'read-file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects authorization revoked during validation', async () => {
    const pending = guard.check(workspace.id, 'data/report.txt', 'read-file')

    manager.close()

    await expect(pending).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  // ---------------------------------------
  // 路径边界与文件类型
  // ---------------------------------------

  it('rejects path traversal', async () => {
    await expect(
      guard.check(workspace.id, '../outside/secret.txt', 'read-file')
    ).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects absolute paths', async () => {
    await expect(
      guard.check(workspace.id, join(outsideRoot, 'secret.txt'), 'read-file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects a missing file', async () => {
    await expect(guard.check(workspace.id, 'data/missing.txt', 'read-file')).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND
    })
  })

  it('rejects reading a directory as a regular file', async () => {
    await expect(guard.check(workspace.id, 'data', 'read-file')).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects listing a regular file as a directory', async () => {
    await expect(
      guard.check(workspace.id, 'data/report.txt', 'list-directory')
    ).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  // ---------------------------------------
  // 链接安全
  // ---------------------------------------

  it('rejects directory links to external locations', async () => {
    const linkedPath = join(workspaceRoot, 'external-link')

    await symlink(outsideRoot, linkedPath, process.platform === 'win32' ? 'junction' : 'dir')

    await expect(
      guard.check(workspace.id, 'external-link/secret.txt', 'read-file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects directory links inside the workspace', async () => {
    await symlink(
      join(workspaceRoot, 'data'),
      join(workspaceRoot, 'internal-link'),

      process.platform === 'win32' ? 'junction' : 'dir'
    )

    await expect(
      guard.check(workspace.id, 'internal-link/report.txt', 'read-file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects hard-linked files', async () => {
    await link(
      join(outsideRoot, 'secret.txt'),

      join(workspaceRoot, 'linked-secret.txt')
    )

    await expect(guard.check(workspace.id, 'linked-secret.txt', 'read-file')).rejects.toMatchObject(
      {
        code: ErrorCode.PERMISSION_DENIED
      }
    )
  })

  it('rejects workspace roots with linked ancestors', async () => {
    await mkdir(join(outsideRoot, 'nested'))

    const linkedParent = join(temporaryRoot, 'linked-parent')

    await symlink(
      outsideRoot,
      linkedParent,

      process.platform === 'win32' ? 'junction' : 'dir'
    )

    await expect(manager.openDirectory(join(linkedParent, 'nested'))).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })

    expect(manager.getCurrent()).toEqual(workspace)
  })

  // 普通 Windows 文件符号链接可能需要
  // 开发者模式或管理员权限。
  it.skipIf(process.platform === 'win32')('rejects file symbolic links', async () => {
    await symlink(join(outsideRoot, 'secret.txt'), join(workspaceRoot, 'linked-file.txt'), 'file')

    await expect(guard.check(workspace.id, 'linked-file.txt', 'read-file')).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  // ---------------------------------------
  // 创建目标预检
  // ---------------------------------------

  it('validates a nonexistent destination', async () => {
    const checked = await guard.check(workspace.id, 'data/new-report.txt', 'create-preview')

    expect(checked.exists).toBe(false)

    expect(checked.absolutePath).toBe(join(workspaceRoot, 'data', 'new-report.txt'))
  })

  it('rejects overwriting an existing file', async () => {
    await expect(
      guard.check(workspace.id, 'data/report.txt', 'create-preview')
    ).rejects.toMatchObject({
      code: ErrorCode.ALREADY_EXISTS
    })
  })

  it('rejects destinations with missing parents', async () => {
    await expect(
      guard.check(workspace.id, 'missing/new.txt', 'create-preview')
    ).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND
    })
  })

  // ---------------------------------------
  // 文件系统身份与重复验证
  // ---------------------------------------

  it('detects replacement of the workspace root', async () => {
    await rename(workspaceRoot, join(temporaryRoot, 'old-workspace'))

    await mkdir(workspaceRoot)

    await mkdir(join(workspaceRoot, 'data'))

    await writeFile(join(workspaceRoot, 'data', 'report.txt'), 'Replacement file')

    await expect(guard.check(workspace.id, 'data/report.txt', 'read-file')).rejects.toMatchObject({
      code: ErrorCode.CONFLICT
    })
  })

  it('successfully revalidates an unchanged file', async () => {
    const checked = await guard.check(workspace.id, 'data/report.txt', 'read-file')

    const latest = await guard.revalidate(checked)

    expect(latest.identity).toEqual(checked.identity)
  })

  it('detects replacement of a validated file', async () => {
    const checked = await guard.check(workspace.id, 'data/report.txt', 'read-file')

    const filePath = checked.absolutePath

    await rename(filePath, join(workspaceRoot, 'data', 'old-report.txt'))

    await writeFile(filePath, 'Replacement content')

    await expect(guard.revalidate(checked)).rejects.toMatchObject({
      code: ErrorCode.CONFLICT
    })
  })

  it('detects a destination created after validation', async () => {
    const checked = await guard.check(workspace.id, 'data/new.txt', 'create-preview')

    await writeFile(checked.absolutePath, 'Created by another process')

    await expect(guard.revalidate(checked)).rejects.toMatchObject({
      code: ErrorCode.ALREADY_EXISTS
    })
  })

  it('invalidates old checks after reauthorizing the same workspace', async () => {
    const checked = await guard.check(workspace.id, 'data/report.txt', 'read-file')

    manager.close()

    const reopened = await manager.openDirectory(workspaceRoot)

    expect(reopened.id).toBe(workspace.id)

    await expect(guard.revalidate(checked)).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  // ---------------------------------------
  // 应用内部数据保护
  // ---------------------------------------

  it('rejects protected application directories', async () => {
    const protectedRoot = join(workspaceRoot, 'app-data')
    await mkdir(protectedRoot)
    await writeFile(join(protectedRoot, 'settings.json'), '{}')
    const protectedGuard = new PathGuard(manager, [protectedRoot])
    await expect(
      protectedGuard.check(workspace.id, 'app-data/settings.json', 'read-file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects a stale expected grant after reauthorization', async () => {
    const initial = await guard.check(workspace.id, 'data/report.txt', 'read-file')
    manager.close()
    const reopened = await manager.openDirectory(workspaceRoot)
    expect(reopened.id).toBe(workspace.id)
    await expect(
      guard.check(workspace.id, 'data/report.txt', 'read-file', initial.grant)
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })
})
