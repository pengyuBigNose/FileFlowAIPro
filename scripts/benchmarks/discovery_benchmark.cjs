const assert = require('node:assert/strict')

const { mkdir, writeFile } = require('node:fs/promises')

const { join, resolve } = require('node:path')

const { cpus, totalmem, release } = require('node:os')

const { randomUUID } = require('node:crypto')

const { performance } = require('node:perf_hooks')

const { parseArgs } = require('node:util')

const { execFileSync } = require('node:child_process')

const {
  DatabaseManager,
  WorkspaceManager,
  WorkspaceRepository,
  PathGuard,
  ScanManager,
  DirectoryBrowser,
  FileCatalogService,
  PerformanceProfiler,
  runWithProfiler,
  DEFAULT_SCAN_POLICY
} = require('../../packages/core/dist/index.js')

const { createDiscoveryDataset } = require('./discovery_dataset.cjs')

const { measureResources } = require('./resource_monitor.cjs')

const PROJECT_ROOT = resolve(
  __dirname,

  '../..'
)

const RESULT_DIRECTORY = join(PROJECT_ROOT, 'benchmarks', 'results')

/**
 * 解析命令行配置。
 */
function readOptions() {
  const { values } = parseArgs({
    options: {
      files: {
        type: 'string',
        default: '1000'
      },

      shape: {
        type: 'string',
        default: 'wide'
      },

      concurrency: {
        type: 'string',
        default: String(DEFAULT_SCAN_POLICY.concurrency)
      },

      'directory-concurrency': {
        type: 'string',
        default: '1'
      },

      runs: {
        type: 'string',
        default: '3'
      },

      profile: {
        type: 'string',
        default: 'on'
      },

      'root-validation': {
        type: 'string',
        default: 'strict'
      },
      'io-concurrency': { type: 'string', default: '16' }
    },

    strict: true
  })

  const options = {
    files: Number(values.files),

    shape: values.shape,

    concurrency: Number(values.concurrency),

    directoryConcurrency: Number(values['directory-concurrency']),

    runs: Number(values.runs),

    profile: values.profile,

    rootValidation: values['root-validation'],
    ioConcurrency: Number(values['io-concurrency'])
  }

  assert.ok(
    Number.isSafeInteger(options.files) && options.files >= 1 && options.files <= 10_000,

    'files must be between 1 and 10000'
  )

  assert.ok(
    options.shape === 'wide' || options.shape === 'deep',

    'shape must be wide or deep'
  )

  assert.ok(
    Number.isSafeInteger(options.concurrency) &&
      options.concurrency >= 1 &&
      options.concurrency <= 16,

    'concurrency must be between 1 and 16'
  )

  assert.ok(
    Number.isSafeInteger(options.directoryConcurrency) &&
      options.directoryConcurrency >= 1 &&
      options.directoryConcurrency <= 16,

    'directory concurrency must be between 1 and 16'
  )

  assert.ok(
    options.concurrency * options.directoryConcurrency <= 16,

    'combined scan concurrency exceeds 16'
  )

  assert.ok(
    Number.isSafeInteger(options.runs) && options.runs >= 1 && options.runs <= 10,

    'runs must be between 1 and 10'
  )

  assert.ok(
    options.profile === 'on' || options.profile === 'off',

    'profile must be on or off'
  )

  assert.ok(
    ['strict', 'discovery-metadata', 'directory-context'].includes(options.rootValidation),

    'Invalid root validation mode'
  )
  assert.ok(
    Number.isSafeInteger(options.ioConcurrency) &&
      options.ioConcurrency >= 1 &&
      options.ioConcurrency <= 64,
    'io concurrency must be between 1 and 64'
  )
  return options
}

/**
 * 记录当前工程版本。
 */
function getGitInfo() {
  try {
    const revision = execFileSync(
      'git',

      ['rev-parse', 'HEAD'],

      {
        cwd: PROJECT_ROOT,

        encoding: 'utf8',

        stdio: ['ignore', 'pipe', 'ignore']
      }
    ).trim()

    const status = execFileSync(
      'git',

      ['status', '--porcelain'],

      {
        cwd: PROJECT_ROOT,

        encoding: 'utf8',

        stdio: ['ignore', 'pipe', 'ignore']
      }
    ).trim()

    return {
      revision,

      dirty: status.length > 0
    }
  } catch {
    return {
      revision: null,

      dirty: null
    }
  }
}

/**
 * 根据原始样本计算中位数。
 */
function median(values) {
  const sorted = [...values].sort((a, b) => a - b)

  const middle = Math.floor(sorted.length / 2)

  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

/**
 * 测量同步业务操作。
 */
function measureSync(execute) {
  const started = performance.now()

  const value = execute()

  return {
    value,

    elapsedMs: performance.now() - started
  }
}

/**
 * 可选择是否启用函数级性能分析。
 */
function executeProfiled(
  enabled,

  profiler,

  execute
) {
  return enabled ? runWithProfiler(profiler, execute) : execute()
}

/**
 * 测试一次完整的文件发现链路。
 */
async function runTrial(dataset, options, trial) {
  const database = new DatabaseManager(':memory:')
  let scanManager
  let catalogService

  try {
    const workspaceManager = new WorkspaceManager(new WorkspaceRepository(database))
    const workspace = await workspaceManager.openDirectory(dataset.root)
    const guard = new PathGuard(workspaceManager, [], options.rootValidation)
    scanManager = new ScanManager(guard, {
      concurrency: options.concurrency,
      directoryConcurrency: options.directoryConcurrency
    })
    catalogService = new FileCatalogService(scanManager, guard)
    const browser = new DirectoryBrowser(guard)
    const profiler = new PerformanceProfiler()

    // ------------------------------------
    // 1. Scan Benchmark
    // ------------------------------------

    const scanMeasurement = await measureResources(() =>
      executeProfiled(options.profile === 'on', profiler, async () => {
        const initial = scanManager.start({
          workspaceId: workspace.id,
          includeHidden: false
        })

        return scanManager.waitForCompletion(initial.taskId)
      })
    )

    const scan = scanMeasurement.value

    // 正确性是性能实验的前置条件。
    assert.equal(
      scan.status,

      'completed',

      JSON.stringify(scan.error)
    )

    assert.equal(
      scan.coverage,

      'complete'
    )

    assert.equal(
      scan.progress.files,

      dataset.fileCount
    )

    assert.equal(
      scan.progress.directories,

      dataset.expectedDirectories
    )

    assert.equal(
      scan.progress.examinedEntries,

      dataset.expectedEntries
    )

    assert.equal(
      scan.progress.scannedDirectories,

      dataset.expectedDirectories + 1
    )

    assert.deepEqual(
      scan.progress.issues,

      []
    )

    const scanElapsedMs = scanMeasurement.metrics.elapsedMs

    const filesPerSecond = scan.progress.files / (scanElapsedMs / 1000)

    const entriesPerSecond = scan.progress.examinedEntries / (scanElapsedMs / 1000)

    // ------------------------------------
    // 2. Catalog Build Benchmark
    // ------------------------------------

    const catalogBuild = measureSync(() => catalogService.getSummary(workspace.id))

    const summary = catalogBuild.value

    assert.ok(summary)

    assert.equal(
      summary.statistics.totalFiles,

      dataset.fileCount
    )

    assert.equal(
      summary.statistics.totalBytes,

      dataset.expectedBytes
    )

    // ------------------------------------
    // 3. Catalog Query Benchmark
    // ------------------------------------

    const baseQuery = {
      workspaceId: workspace.id,

      taskId: scan.taskId,

      kind: 'file',

      sortBy: 'name',

      sortDirection: 'asc',

      directoriesFirst: false,

      offset: 0,

      limit: 100
    }

    const queryCases = [
      {
        name: 'all-files',

        query: baseQuery
      },

      {
        name: 'filename-search',

        query: {
          ...baseQuery,

          search: 'file-000'
        }
      },

      {
        name: 'category-filter',

        query: {
          ...baseQuery,

          category: 'document'
        }
      }
    ]

    const queries = []

    for (const testCase of queryCases) {
      const samplesMs = []

      let totalMatches = 0

      for (let index = 0; index < 5; index++) {
        const measured = measureSync(() => catalogService.query(testCase.query))

        samplesMs.push(measured.elapsedMs)

        totalMatches = measured.value.total
      }

      queries.push({
        name: testCase.name,

        samplesMs,

        medianMs: median(samplesMs),

        totalMatches
      })
    }

    // ------------------------------------
    // 4. Directory Browser Benchmark
    // ------------------------------------

    const browserProfiler = new PerformanceProfiler()

    const browserStarted = performance.now()

    const listing = await executeProfiled(
      options.profile === 'on',

      browserProfiler,

      () =>
        browser.list({
          workspaceId: workspace.id,

          relativePath: '.',

          includeHidden: false,

          directoriesOnly: false,

          offset: 0,

          limit: 100
        })
    )

    const browserElapsedMs = performance.now() - browserStarted

    assert.deepEqual(
      listing.skipped,

      []
    )

    // ------------------------------------
    // 5. Trial Report
    // ------------------------------------

    return {
      trial,

      scan: {
        status: scan.status,

        coverage: scan.coverage,

        progress: scan.progress,

        elapsedMs: scanElapsedMs,

        filesPerSecond,

        entriesPerSecond
      },

      resources: scanMeasurement.metrics,

      operations: profiler.getMetrics(),

      catalog: {
        buildMs: catalogBuild.elapsedMs,

        statistics: summary.statistics,

        queries
      },

      directory: {
        elapsedMs: browserElapsedMs,

        returnedEntries: listing.entries.length,

        operations: browserProfiler.getMetrics()
      }
    }
  } finally {
    catalogService?.clear()

    try {
      if (scanManager) {
        await scanManager.waitForIdle()

        scanManager.dispose()
      }
    } finally {
      database.close()
    }
  }
}

/**
 * Benchmark 主入口。
 */
async function main() {
  const options = readOptions()

  const reportId = randomUUID()

  const environment = {
    nodeVersion: process.version,

    uvVersion: process.versions.uv,

    platform: process.platform,

    architecture: process.arch,

    osRelease: release(),

    cpuModel: cpus()[0]?.model ?? 'Unknown',

    logicalCPUs: cpus().length,

    systemMemoryBytes: totalmem(),

    uvThreadpoolSize: process.env.UV_THREADPOOL_SIZE ?? null
  }

  const git = getGitInfo()

  console.log('[Benchmark] Options:', options)

  console.log('[Benchmark] Environment:', environment)

  console.log('[Benchmark] Generating dataset...')

  const dataset = await createDiscoveryDataset(
    options.files,

    options.shape
  )

  try {
    const trials = []

    for (let trial = 1; trial <= options.runs; trial++) {
      console.log(`[Benchmark] Trial ${trial}/${options.runs}`)

      const result = await runTrial(
        dataset,

        options,

        trial
      )

      trials.push(result)

      console.log(`  Scan: ${result.scan.elapsedMs.toFixed(2)} ms`)

      console.log(`  Files/s: ${result.scan.filesPerSecond.toFixed(2)}`)

      console.log(`  Entries/s: ${result.scan.entriesPerSecond.toFixed(2)}`)

      console.log(`  Catalog: ${result.catalog.buildMs.toFixed(2)} ms`)

      console.log(`  Directory: ${result.directory.elapsedMs.toFixed(2)} ms`)

      console.log(`  Coverage: ${result.scan.coverage}`)

      if (options.profile === 'on') {
        console.table(
          result.operations.map((operation) => ({
            operation: operation.operation,

            calls: operation.calls,

            errors: operation.errors,

            totalMs: Number(operation.totalMs.toFixed(2)),

            averageMs: Number(operation.averageMs.toFixed(3)),

            p95Ms: Number(operation.p95Ms.toFixed(3))
          }))
        )
      }
    }

    const summary = {
      medianScanMs: median(trials.map((trial) => trial.scan.elapsedMs)),

      medianFilesPerSecond: median(trials.map((trial) => trial.scan.filesPerSecond)),

      medianEntriesPerSecond: median(trials.map((trial) => trial.scan.entriesPerSecond)),

      medianCatalogBuildMs: median(trials.map((trial) => trial.catalog.buildMs)),

      medianDirectoryMs: median(trials.map((trial) => trial.directory.elapsedMs)),

      maximumSampledRSSBytes: Math.max(
        ...trials.map((trial) => trial.resources.memory.sampledPeakRSSBytes)
      )
    }

    const report = {
      schemaVersion: 1,
      reportId,
      generatedAt: new Date().toISOString(),
      benchmark: 'fileflow-discovery-baseline',
      git,
      environment,
      options,
      scanPolicy: {
        ...DEFAULT_SCAN_POLICY,
        concurrency: options.concurrency,
        directoryConcurrency: options.directoryConcurrency
      },
      dataset: {
        shape: dataset.shape,
        files: dataset.fileCount,
        directories: dataset.expectedDirectories,
        entries: dataset.expectedEntries,
        depth: dataset.directoryDepth,
        totalBytes: dataset.expectedBytes
      },
      summary,
      trials
    }

    await mkdir(RESULT_DIRECTORY, {
      recursive: true
    })

    const filename =
      [
        'discovery',
        options.shape,
        options.files,
        `c${options.concurrency}`,
        `d${options.directoryConcurrency}`,
        options.profile,
        options.rootValidation,
        reportId
      ].join('-') + '.json'

    const outputPath = join(RESULT_DIRECTORY, filename)

    await writeFile(outputPath, JSON.stringify(report, null, 2) + '\n', {
      encoding: 'utf8',
      flag: 'wx'
    })

    console.log('\n[Benchmark] Summary')

    console.table(summary)

    console.log('[Benchmark] Report saved:', outputPath)
  } finally {
    await dataset.cleanup()
  }
}

main().catch((error) => {
  console.error('[Benchmark] Failed:', error)

  process.exitCode = 1
})
