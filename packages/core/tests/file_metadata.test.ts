import { describe, expect, it, beforeEach, afterEach } from 'vitest'

import { mkdtemp, mkdir, writeFile, realpath, symlink, rm } from 'node:fs/promises'

import { join } from 'node:path'
import { tmpdir } from 'node:os'

import {
  DatabaseManager,
  WorkspaceManager,
  WorkspaceRepository,
  PathGuard,
  FileMetadataReader
} from '@fileflow/core'

import { ErrorCode, FileEntrySchema, type Workspace } from '@fileflow/protocol'

describe('File Metadata Reader', () => {
  let temporaryRoot: string
  let workspaceRoot: string
  let outsideRoot: string
  let database: DatabaseManager
  let manager: WorkspaceManager
  let reader: FileMetadataReader
  let workspace: Workspace
  beforeEach(async () => {
    temporaryRoot = await realpath(await mkdtemp(join(tmpdir(), 'fileflow-metadata-')))
    workspaceRoot = join(temporaryRoot, 'workspace')
    outsideRoot = join(temporaryRoot, 'outside')
    await mkdir(workspaceRoot)
    await mkdir(outsideRoot)
    await mkdir(join(workspaceRoot, 'papers'))
    await writeFile(join(workspaceRoot, 'papers', 'report.txt'), 'FileFlow AI')
    await writeFile(join(workspaceRoot, '.gitignore'), 'node_modules')
    await writeFile(join(workspaceRoot, 'empty.txt'), '')
    await writeFile(join(outsideRoot, 'secret.txt'), 'Synthetic external data')
    database = new DatabaseManager(':memory:')
    manager = new WorkspaceManager(new WorkspaceRepository(database))
    workspace = await manager.openDirectory(workspaceRoot)
    reader = new FileMetadataReader(new PathGuard(manager))
  })

  afterEach(async () => {
    database?.close()

    if (temporaryRoot) {
      await rm(temporaryRoot, {
        recursive: true,
        force: true
      })
    }
  })

  it('reads metadata for a regular file', async () => {
    const entry = await reader.read(workspace.id, 'papers/report.txt', 'file')

    expect(entry).toMatchObject({
      workspaceId: workspace.id,

      relativePath: 'papers/report.txt',

      name: 'report.txt',

      kind: 'file',

      category: 'document',

      extension: 'txt',

      size: Buffer.byteLength('FileFlow AI'),

      hidden: false
    })

    expect(FileEntrySchema.safeParse(entry).success).toBe(true)

    expect(entry).not.toHaveProperty('absolutePath')
  })

  it('reads directory metadata', async () => {
    const entry = await reader.read(workspace.id, 'papers', 'directory')

    expect(entry).toMatchObject({
      name: 'papers',

      kind: 'directory',

      category: 'directory',

      extension: '',

      size: null
    })
  })

  it('normalizes path separators', async () => {
    const entry = await reader.read(workspace.id, 'papers\\report.txt', 'file')

    expect(entry.relativePath).toBe('papers/report.txt')
  })

  it('detects dotfiles', async () => {
    const entry = await reader.read(workspace.id, '.gitignore', 'file')

    expect(entry.hidden).toBe(true)

    expect(entry.extension).toBe('')
  })

  it('preserves zero-byte file sizes', async () => {
    const entry = await reader.read(workspace.id, 'empty.txt', 'file')

    expect(entry.size).toBe(0)
  })

  it('returns valid modification timestamps', async () => {
    const entry = await reader.read(workspace.id, 'papers/report.txt', 'file')

    expect(Number.isFinite(Date.parse(entry.modifiedAt))).toBe(true)
  })

  it('rejects missing files', async () => {
    await expect(reader.read(workspace.id, 'missing.txt', 'file')).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND
    })
  })

  it('rejects a directory requested as a file', async () => {
    await expect(reader.read(workspace.id, 'papers', 'file')).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects unauthorized workspace IDs', async () => {
    await expect(
      reader.read('unknown-workspace', 'papers/report.txt', 'file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects path traversal', async () => {
    await expect(reader.read(workspace.id, '../outside/secret.txt', 'file')).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects access after authorization is revoked', async () => {
    manager.close()

    await expect(reader.read(workspace.id, 'papers/report.txt', 'file')).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects linked external directories', async () => {
    await symlink(
      outsideRoot,

      join(workspaceRoot, 'external-link'),

      process.platform === 'win32' ? 'junction' : 'dir'
    )

    await expect(
      reader.read(workspace.id, 'external-link/secret.txt', 'file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects protected application data', async () => {
    const protectedReader = new FileMetadataReader(
      new PathGuard(manager, [join(workspace.rootPath, 'papers')])
    )

    await expect(
      protectedReader.read(workspace.id, 'papers/report.txt', 'file')
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects the workspace root as a file entry', async () => {
    await expect(reader.read(workspace.id, '.', 'directory')).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects authorization revoked during metadata reading', async () => {
    const pending = reader.read(workspace.id, 'papers/report.txt', 'file')
    manager.close()
    await expect(pending).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects metadata reads using an expired grant', async () => {
    const grant = manager.getAuthorization(workspace.id)
    manager.close()
    const reopened = await manager.openDirectory(workspaceRoot)
    expect(reopened.id).toBe(workspace.id)
    await expect(
      reader.read(workspace.id, 'papers/report.txt', 'file', grant)
    ).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })
})
