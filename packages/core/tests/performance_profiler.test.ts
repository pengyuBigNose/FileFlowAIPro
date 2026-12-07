import { describe, expect, it } from 'vitest'

import { PerformanceProfiler, runWithProfiler, profileAsync, ScanManager } from '@fileflow/core'

import { createScanFixture } from './scan_fixture'

describe('Performance Profiler', () => {
  it('preserves operation return values', async () => {
    const profiler = new PerformanceProfiler()

    const result = await profiler.measure(
      'metadata.read',

      async () => 42
    )

    expect(result).toBe(42)
  })

  it('counts repeated operations', async () => {
    const profiler = new PerformanceProfiler()

    for (let index = 0; index < 5; index++) {
      await profiler.measure(
        'filesystem.lstat',

        async () => index
      )
    }

    expect(profiler.getMetrics()).toMatchObject([
      {
        operation: 'filesystem.lstat',

        calls: 5,

        errors: 0
      }
    ])
  })

  it('records and preserves original exceptions', async () => {
    const profiler = new PerformanceProfiler()

    const error = new Error('Synthetic filesystem failure')

    await expect(
      profiler.measure(
        'filesystem.realpath',

        async () => {
          throw error
        }
      )
    ).rejects.toBe(error)

    expect(profiler.getMetrics()).toMatchObject([
      {
        operation: 'filesystem.realpath',

        calls: 1,

        errors: 1
      }
    ])
  })

  it('does not collect operations outside its context', async () => {
    const profiler = new PerformanceProfiler()

    await profileAsync(
      'path.check',

      async () => 1
    )

    expect(profiler.getMetrics()).toEqual([])
  })

  it('collects nested asynchronous operations', async () => {
    const profiler = new PerformanceProfiler()

    await runWithProfiler(
      profiler,

      async () => {
        await profileAsync(
          'path.check',

          async () => {
            await profileAsync(
              'filesystem.lstat',

              async () => true
            )

            await profileAsync(
              'filesystem.realpath',

              async () => true
            )
          }
        )
      }
    )

    const metrics = profiler.getMetrics()

    expect(metrics).toHaveLength(3)

    expect(metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          operation: 'path.check',
          calls: 1
        }),

        expect.objectContaining({
          operation: 'filesystem.lstat',
          calls: 1
        }),

        expect.objectContaining({
          operation: 'filesystem.realpath',
          calls: 1
        })
      ])
    )
  })

  it('isolates concurrent profiling contexts', async () => {
    const first = new PerformanceProfiler()

    const second = new PerformanceProfiler()

    await Promise.all([
      runWithProfiler(
        first,

        async () => {
          await profileAsync(
            'filesystem.lstat',

            async () => {
              await Promise.resolve()
            }
          )
        }
      ),

      runWithProfiler(
        second,

        async () => {
          await profileAsync(
            'filesystem.realpath',

            async () => {
              await Promise.resolve()
            }
          )
        }
      )
    ])

    expect(first.getMetrics()).toMatchObject([
      {
        operation: 'filesystem.lstat',

        calls: 1
      }
    ])

    expect(second.getMetrics()).toMatchObject([
      {
        operation: 'filesystem.realpath',

        calls: 1
      }
    ])
  })

  it('protects stored metrics from external mutation', async () => {
    const profiler = new PerformanceProfiler()

    await profiler.measure(
      'metadata.read',

      async () => true
    )

    const metrics = profiler.getMetrics()

    metrics[0]!.calls = 999

    expect(profiler.getMetrics()[0]?.calls).toBe(1)
  })

  it('collects real scanner and security operation metrics', async () => {
    const fixture = await createScanFixture()

    const manager = new ScanManager(fixture.guard)

    const profiler = new PerformanceProfiler()

    try {
      const result = await runWithProfiler(
        profiler,

        async () => {
          const task = manager.start({
            workspaceId: fixture.workspace.id,

            includeHidden: false
          })

          return manager.waitForCompletion(task.taskId)
        }
      )

      expect(result.status).toBe('completed')

      expect(result.coverage).toBe('complete')

      expect(result.progress.files).toBe(4)

      expect(result.progress.directories).toBe(3)

      const metrics = new Map(profiler.getMetrics().map((metric) => [metric.operation, metric]))

      expect(metrics.get('metadata.read')?.calls).toBe(7)

      expect(metrics.get('path.check')?.calls ?? 0).toBeGreaterThan(0)

      expect(metrics.get('path.revalidate')?.calls ?? 0).toBeGreaterThan(0)

      expect(metrics.get('filesystem.lstat')?.calls ?? 0).toBeGreaterThan(0)

      const pathChecks = metrics.get('path.check')?.calls ?? 0

      const rootInspections = metrics.get('workspace.root.inspect')?.calls ?? 0

      expect(pathChecks).toBeGreaterThan(0)

      expect(rootInspections).toBe(pathChecks * 2)

      expect(metrics.get('workspace.root.chain')?.calls).toBe(rootInspections * 3)

      expect(metrics.get('filesystem.opendir')?.calls).toBe(rootInspections + 4)

      expect(metrics.get('filesystem.directory.close')?.calls).toBe(rootInspections + 4)
    } finally {
      try {
        await manager.waitForIdle()

        manager.dispose()
      } finally {
        await fixture.cleanup()
      }
    }
  })
})
