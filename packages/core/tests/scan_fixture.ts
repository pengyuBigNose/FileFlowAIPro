import { mkdtemp, mkdir, writeFile, realpath, rm } from 'node:fs/promises'

import { join } from 'node:path'

import { tmpdir } from 'node:os'

import { DatabaseManager, WorkspaceManager, WorkspaceRepository, PathGuard } from '@fileflow/core'

export async function createScanFixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'fileflow-scan-')))

  const workspaceRoot = join(root, 'workspace')

  const outsideRoot = join(root, 'outside')

  let database: DatabaseManager | undefined

  try {
    await mkdir(
      join(workspaceRoot, 'papers', '2026'),

      { recursive: true }
    )

    await mkdir(join(workspaceRoot, 'data'))

    await mkdir(join(workspaceRoot, '.cache'))

    await mkdir(outsideRoot)

    await writeFile(
      join(workspaceRoot, 'main.py'),

      'print("FileFlow")'
    )

    await writeFile(
      join(workspaceRoot, 'papers', 'report.txt'),

      'Research report'
    )

    await writeFile(
      join(workspaceRoot, 'papers', '2026', 'paper.pdf'),

      'Synthetic PDF test data'
    )

    await writeFile(
      join(workspaceRoot, 'data', 'result.csv'),

      'id,value\n1,100'
    )

    await writeFile(
      join(workspaceRoot, '.hidden'),

      'Hidden test file'
    )

    await writeFile(
      join(workspaceRoot, '.cache', 'cache.txt'),

      'Hidden directory test data'
    )

    await writeFile(
      join(outsideRoot, 'secret.txt'),

      'Synthetic external data'
    )

    database = new DatabaseManager(':memory:')

    const manager = new WorkspaceManager(new WorkspaceRepository(database))

    const workspace = await manager.openDirectory(workspaceRoot)

    const guard = new PathGuard(manager)

    return {
      root,

      workspaceRoot: workspace.rootPath,

      outsideRoot,

      database,

      manager,

      workspace,

      guard,

      async cleanup(): Promise<void> {
        try {
          database?.close()
        } finally {
          await rm(root, {
            recursive: true,

            force: true
          })
        }
      }
    }
  } catch (error) {
    database?.close()

    await rm(root, {
      recursive: true,

      force: true
    })

    throw error
  }
}

export type ScanFixture = Awaited<ReturnType<typeof createScanFixture>>
