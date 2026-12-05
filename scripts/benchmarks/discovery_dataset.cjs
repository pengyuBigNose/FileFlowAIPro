const { mkdtemp, mkdir, writeFile, realpath, rm } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')

const EXTENSIONS = ['txt', 'pdf', 'png', 'csv', 'py']

const FILE_SIZE = 128

/**
 * 生成仅供 Benchmark 使用的合成文件。
 *
 * 文件内容没有业务含义。
 */
async function createDiscoveryDataset(fileCount, shape) {
  if (!Number.isSafeInteger(fileCount) || fileCount < 1 || fileCount > 10_000) {
    throw new Error('Invalid dataset file count')
  }

  if (shape !== 'wide' && shape !== 'deep') {
    throw new Error('Invalid dataset shape')
  }

  const temporaryRoot = await mkdtemp(join(tmpdir(), 'fileflow-benchmark-'))

  try {
    const root = await realpath(temporaryRoot)

    const workspaceRoot = join(
      root,

      'workspace'
    )

    await mkdir(workspaceRoot)

    const filesPerGroup = shape === 'wide' ? 100 : 10

    const groupCount = Math.ceil(fileCount / filesPerGroup)

    const directoryDepth = shape === 'wide' ? 1 : 10

    const payload = Buffer.alloc(
      FILE_SIZE,

      65
    )

    let createdFiles = 0

    for (let group = 0; group < groupCount; group++) {
      let directory = join(
        workspaceRoot,

        `group-${String(group).padStart(4, '0')}`
      )

      for (let level = 1; level < directoryDepth; level++) {
        directory = join(
          directory,

          `level-${String(level).padStart(2, '0')}`
        )
      }

      await mkdir(directory, {
        recursive: true
      })

      const count = Math.min(
        filesPerGroup,

        fileCount - createdFiles
      )

      for (let index = 0; index < count; index++) {
        const extension = EXTENSIONS[createdFiles % EXTENSIONS.length]

        const name = `file-${String(createdFiles).padStart(5, '0')}` + `.${extension}`

        await writeFile(
          join(directory, name),

          payload
        )

        createdFiles++
      }
    }

    const expectedDirectories = groupCount * directoryDepth

    return {
      root: workspaceRoot,

      shape,

      fileCount,

      directoryDepth,

      expectedDirectories,

      expectedEntries: fileCount + expectedDirectories,

      expectedBytes: String(fileCount * FILE_SIZE),

      async cleanup() {
        await rm(temporaryRoot, {
          recursive: true,

          force: true
        })
      }
    }
  } catch (error) {
    await rm(temporaryRoot, {
      recursive: true,

      force: true
    })

    throw error
  }
}

module.exports = {
  createDiscoveryDataset
}
