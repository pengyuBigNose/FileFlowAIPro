import { TaskScheduler, type TaskOutcome } from '../concurrency/task_scheduler.js'

interface DirectoryTaskOptions<T> {
  concurrency: number
  takeNext: () => T | undefined
  shouldStop: () => boolean
  assertActive: () => void
  onFailure: (error: unknown) => void
  worker: (task: T) => Promise<void>
}

/**
 * 单生产者、多执行槽目录任务协调器。
 *
 * Worker 不等待子目录任务。
 * Coordinator 负责后续目录的提交。
 */
export async function runDirectoryTasks<T>(options: DirectoryTaskOptions<T>): Promise<void> {
  const failure: {
    first?: { error: unknown }
  } = {}

  const assertHealthy = (): void => {
    if (failure.first) {
      throw failure.first.error
    }

    options.assertActive()
  }

  const scheduler = new TaskScheduler<T, void>(
    {
      concurrency: options.concurrency,
      queueCapacity: options.concurrency
    },

    async (task) => {
      try {
        options.assertActive()
        await options.worker(task)
      } catch (error) {
        if (!failure.first) {
          failure.first = { error }
          options.onFailure(error)
        }
        throw error
      }
    }
  )

  let inFlight = 0

  const completed: TaskOutcome<void>[] = []

  let wake: (() => void) | undefined

  const nextOutcome = async (): Promise<TaskOutcome<void>> => {
    if (completed.length === 0) {
      await new Promise<void>((resolve) => {
        wake = resolve
      })
    }

    return completed.shift()!
  }

  try {
    for (;;) {
      assertHealthy()

      // 补充空闲执行槽。
      while (inFlight < options.concurrency && !options.shouldStop()) {
        const task = options.takeNext()

        if (task === undefined) {
          break
        }

        const admission = scheduler.trySubmit(task)

        if (!admission.accepted) {
          throw new Error(`Directory scheduler rejected task: ${admission.reason}`)
        }

        inFlight++

        void admission.ticket.completion.then((outcome) => {
          completed.push(outcome)

          const notify = wake

          wake = undefined

          notify?.()
        })
      }

      // 没有等待任务，也没有在途任务。
      if (inFlight === 0) {
        break
      }

      // 等待任意一个目录任务结束。
      const outcome = await nextOutcome()

      inFlight--

      assertHealthy()

      if (outcome.status === 'failed') {
        throw outcome.error
      }

      if (outcome.status === 'cancelled') {
        throw outcome.reason
      }
    }

    await scheduler.close()

    options.assertActive()
  } catch (error) {
    const reason = failure.first ? failure.first.error : error
    options.onFailure(reason)
    // 等待所有已经接收的目录任务真正结束。
    await scheduler.cancel(reason)
    throw reason
  }
}
