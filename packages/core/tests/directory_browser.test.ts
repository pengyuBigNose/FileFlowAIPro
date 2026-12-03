import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'

import { mkdtemp, mkdir, writeFile, realpath, rename, symlink, link, rm } from 'node:fs/promises'

import { join } from 'node:path'

import { tmpdir } from 'node:os'

import {
  DatabaseManager,
  WorkspaceManager,
  WorkspaceRepository,
  PathGuard,
  DirectoryBrowser
} from '@fileflow/core'

import {
  ErrorCode,
  DirectoryListingSchema,
  type DirectoryQuery,
  type Workspace
} from '@fileflow/protocol'

describe('Directory Browser', () => {
  let temporaryRoot: string

  let workspaceRoot: string

  let outsideRoot: string

  let database: DatabaseManager

  let manager: WorkspaceManager

  let guard: PathGuard

  let browser: DirectoryBrowser

  let workspace: Workspace

  beforeEach(async () => {
    temporaryRoot = await realpath(await mkdtemp(join(tmpdir(), 'fileflow-browser-')))

    workspaceRoot = join(temporaryRoot, 'workspace')

    outsideRoot = join(temporaryRoot, 'outside')

    await mkdir(workspaceRoot)

    await mkdir(outsideRoot)

    await mkdir(join(workspaceRoot, 'a-dir'))

    await mkdir(join(workspaceRoot, 'b-dir'))

    await mkdir(join(workspaceRoot, 'a-dir', 'subdir'))

    await writeFile(join(workspaceRoot, 'a.txt'), 'File A')

    await writeFile(join(workspaceRoot, 'b.txt'), 'File B')

    await writeFile(join(workspaceRoot, '.hidden'), 'Hidden file')

    await writeFile(
      join(workspaceRoot, 'a-dir', 'nested.txt'),

      'Nested file'
    )

    await writeFile(
      join(outsideRoot, 'secret.txt'),

      'Synthetic external data'
    )

    database = new DatabaseManager(':memory:')

    manager = new WorkspaceManager(new WorkspaceRepository(database))

    workspace = await manager.openDirectory(workspaceRoot)

    workspaceRoot = workspace.rootPath

    guard = new PathGuard(manager)

    browser = new DirectoryBrowser(guard)
  })

  afterEach(async () => {
    vi.restoreAllMocks()

    database?.close()

    if (temporaryRoot) {
      await rm(temporaryRoot, {
        recursive: true,
        force: true
      })
    }
  })

  /**
   * 构造默认目录浏览请求。
   */
  function createQuery(overrides: Partial<DirectoryQuery> = {}): DirectoryQuery {
    return {
      workspaceId: workspace.id,

      relativePath: '.',

      includeHidden: false,

      directoriesOnly: false,

      offset: 0,

      limit: 100,

      ...overrides
    }
  }

  // ---------------------------------------
  // 正常目录浏览
  // ---------------------------------------

  it('lists direct children of the workspace root', async () => {
    const result = await browser.list(createQuery())

    expect(result.entries.map((entry) => entry.name)).toEqual(['a-dir', 'b-dir', 'a.txt', 'b.txt'])

    expect(result.relativePath).toBe('.')

    expect(result.nextOffset).toBeNull()

    expect(result.skipped).toEqual([])

    expect(DirectoryListingSchema.safeParse(result).success).toBe(true)
  })

  it('lists a nested directory without recursion', async () => {
    const result = await browser.list(
      createQuery({
        relativePath: 'a-dir'
      })
    )

    expect(result.entries.map((entry) => entry.relativePath)).toEqual([
      'a-dir/subdir',
      'a-dir/nested.txt'
    ])
  })

  it('returns an empty listing for an empty directory', async () => {
    const result = await browser.list(
      createQuery({
        relativePath: 'b-dir'
      })
    )

    expect(result.entries).toEqual([])

    expect(result.skipped).toEqual([])

    expect(result.nextOffset).toBeNull()
  })

  it('returns actual file metadata', async () => {
    const result = await browser.list(createQuery())

    const file = result.entries.find((entry) => entry.name === 'a.txt')

    expect(file).toMatchObject({
      kind: 'file',

      category: 'document',

      extension: 'txt',

      size: Buffer.byteLength('File A')
    })

    expect(file).not.toHaveProperty('absolutePath')
  })

  // ---------------------------------------
  // 隐藏文件和目录树
  // ---------------------------------------

  it('excludes hidden names by default', async () => {
    const result = await browser.list(createQuery())

    expect(result.entries.some((entry) => entry.name === '.hidden')).toBe(false)
  })

  it('includes hidden names when requested', async () => {
    const result = await browser.list(
      createQuery({
        includeHidden: true
      })
    )

    const hidden = result.entries.find((entry) => entry.name === '.hidden')

    expect(hidden?.hidden).toBe(true)

    expect(result.entries).toHaveLength(5)
  })

  it('returns only directories for lazy tree loading', async () => {
    const result = await browser.list(
      createQuery({
        directoriesOnly: true
      })
    )

    expect(result.entries.map((entry) => entry.name)).toEqual(['a-dir', 'b-dir'])

    expect(result.entries.every((entry) => entry.kind === 'directory')).toBe(true)
  })

  // ---------------------------------------
  // 分页
  // ---------------------------------------

  it('returns deterministic pages', async () => {
    const first = await browser.list(
      createQuery({
        limit: 2
      })
    )

    expect(first.entries.map((entry) => entry.name)).toEqual(['a-dir', 'b-dir'])

    expect(first.nextOffset).toBe(2)

    const second = await browser.list(
      createQuery({
        offset: first.nextOffset!,
        limit: 2
      })
    )

    expect(second.entries.map((entry) => entry.name)).toEqual(['a.txt', 'b.txt'])

    expect(second.nextOffset).toBeNull()
  })

  it('returns an empty page beyond the available entries', async () => {
    const result = await browser.list(
      createQuery({
        offset: 100
      })
    )

    expect(result.entries).toEqual([])

    expect(result.nextOffset).toBeNull()
  })

  it('advances pagination even when every candidate is rejected', async () => {
    const protectedBrowser = new DirectoryBrowser(
      new PathGuard(
        manager,

        [join(workspaceRoot, 'a-dir')]
      )
    )

    const first = await protectedBrowser.list(
      createQuery({
        limit: 1
      })
    )

    expect(first.entries).toEqual([])

    expect(first.nextOffset).toBe(1)

    expect(first.skipped).toEqual([
      {
        code: ErrorCode.PERMISSION_DENIED,
        count: 1
      }
    ])

    const second = await protectedBrowser.list(
      createQuery({
        offset: first.nextOffset!,
        limit: 1
      })
    )

    expect(second.entries[0]?.name).toBe('b-dir')
  })

  // ---------------------------------------
  // 安全边界
  // ---------------------------------------

  it('rejects path traversal', async () => {
    await expect(
      browser.list(
        createQuery({
          relativePath: '../outside'
        })
      )
    ).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects listing a regular file', async () => {
    await expect(
      browser.list(
        createQuery({
          relativePath: 'a.txt'
        })
      )
    ).rejects.toMatchObject({
      code: ErrorCode.INVALID_ARGUMENT
    })
  })

  it('rejects unauthorized workspaces', async () => {
    manager.close()

    await expect(browser.list(createQuery())).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects a restored workspace without authorization', async () => {
    const restoredManager = new WorkspaceManager(new WorkspaceRepository(database))

    await restoredManager.restore()

    const restoredBrowser = new DirectoryBrowser(new PathGuard(restoredManager))

    await expect(restoredBrowser.list(createQuery())).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('skips directory links to external locations', async () => {
    await symlink(
      outsideRoot,

      join(workspaceRoot, 'external-link'),

      process.platform === 'win32' ? 'junction' : 'dir'
    )

    const result = await browser.list(createQuery())

    expect(result.entries.some((entry) => entry.name === 'external-link')).toBe(false)

    expect(result.skipped).toEqual([
      {
        code: ErrorCode.PERMISSION_DENIED,
        count: 1
      }
    ])
  })

  it('skips hard-linked files', async () => {
    await link(
      join(outsideRoot, 'secret.txt'),

      join(workspaceRoot, 'linked-secret.txt')
    )

    const result = await browser.list(createQuery())

    expect(result.entries.some((entry) => entry.name === 'linked-secret.txt')).toBe(false)

    expect(result.skipped).toEqual([
      {
        code: ErrorCode.PERMISSION_DENIED,
        count: 1
      }
    ])
  })

  it('skips protected application directories', async () => {
    const protectedBrowser = new DirectoryBrowser(
      new PathGuard(
        manager,

        [join(workspaceRoot, 'a-dir')]
      )
    )

    const result = await protectedBrowser.list(createQuery())

    expect(result.entries.some((entry) => entry.name === 'a-dir')).toBe(false)

    expect(result.skipped).toEqual([
      {
        code: ErrorCode.PERMISSION_DENIED,
        count: 1
      }
    ])
  })

  it.skipIf(process.platform === 'win32')(
    'does not reinterpret backslashes in POSIX filenames',
    async () => {
      await writeFile(
        join(workspaceRoot, 'a-dir\\nested.txt'),

        'Literal backslash filename'
      )

      const result = await browser.list(createQuery())

      expect(result.entries.map((entry) => entry.relativePath)).toEqual([
        'a-dir',
        'b-dir',
        'a.txt',
        'b.txt'
      ])

      expect(result.skipped).toEqual([
        {
          code: ErrorCode.INVALID_ARGUMENT,
          count: 1
        }
      ])
    }
  )

  // ---------------------------------------
  // 资源限制与取消
  // ---------------------------------------

  it('rejects directories exceeding the entry limit', async () => {
    const limitedBrowser = new DirectoryBrowser(guard, 2)

    await expect(limitedBrowser.list(createQuery())).rejects.toMatchObject({
      code: ErrorCode.CONFLICT
    })
  })

  it('rejects a request cancelled before starting', async () => {
    const controller = new AbortController()

    controller.abort()

    await expect(
      browser.list(
        createQuery(),

        controller.signal
      )
    ).rejects.toMatchObject({
      code: ErrorCode.CANCELLED
    })
  })

  it('cancels browsing after opening the directory', async () => {
    const controller = new AbortController()

    const original = guard.revalidate.bind(guard)

    vi.spyOn(guard, 'revalidate').mockImplementationOnce(async (checked) => {
      controller.abort()

      return original(checked)
    })

    await expect(
      browser.list(
        createQuery(),

        controller.signal
      )
    ).rejects.toMatchObject({
      code: ErrorCode.CANCELLED
    })

    // 取消后仍能执行新的浏览请求。
    const result = await browser.list(createQuery())

    expect(result.entries).toHaveLength(4)
  })

  // ---------------------------------------
  // 授权生命周期
  // ---------------------------------------

  it('rejects authorization revoked during browsing', async () => {
    const pending = browser.list(createQuery())

    manager.close()

    await expect(pending).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('does not continue using a new authorization for the same workspace', async () => {
    const original = guard.check.bind(guard)

    vi.spyOn(guard, 'check').mockImplementation(
      async (workspaceId, relativePath, intent, expectedGrant) => {
        if (relativePath === 'a-dir' && expectedGrant) {
          manager.close()

          const reopened = await manager.openDirectory(workspaceRoot)

          expect(reopened.id).toBe(workspace.id)
        }

        return original(workspaceId, relativePath, intent, expectedGrant)
      }
    )

    await expect(browser.list(createQuery())).rejects.toMatchObject({
      code: ErrorCode.PERMISSION_DENIED
    })
  })

  it('rejects replacement of the browsed directory during processing', async () => {
    const original = guard.check.bind(guard)

    let replaced = false

    vi.spyOn(guard, 'check').mockImplementation(
      async (workspaceId, relativePath, intent, expectedGrant) => {
        if (!replaced && relativePath === 'a-dir/subdir') {
          replaced = true

          await rename(
            join(workspaceRoot, 'a-dir'),

            join(workspaceRoot, 'old-a-dir')
          )

          await mkdir(join(workspaceRoot, 'a-dir'))
        }

        return original(workspaceId, relativePath, intent, expectedGrant)
      }
    )

    await expect(
      browser.list(
        createQuery({
          relativePath: 'a-dir'
        })
      )
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT
    })
  })
})
