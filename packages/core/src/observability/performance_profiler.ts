import { AsyncLocalStorage } from 'node:async_hooks'
import { createHistogram, performance, type RecordableHistogram } from 'node:perf_hooks'

/**
 * 固定性能指标名称。
 *
 * 不使用文件路径作为指标标签，
 * 防止高基数指标导致内存增长。
 */
export type PerformanceOperation =
  | 'path.check'
  | 'path.revalidate'
  | 'metadata.read'
  | 'workspace.root.inspect'
  | 'workspace.root.chain'
  | 'filesystem.lstat'
  | 'filesystem.stat'
  | 'filesystem.realpath'
  | 'filesystem.access'
  | 'filesystem.opendir'
  | 'filesystem.directory.read'
  | 'filesystem.directory.close'
  | 'workspace.root.access'
  | 'directory.context.batch'
  | 'directory.context.child'

interface OperationCounter {
  calls: number
  errors: number
  totalMs: number
  maxMs: number
  histogram: RecordableHistogram
}

export interface OperationMetrics {
  operation: PerformanceOperation
  calls: number
  errors: number
  totalMs: number
  averageMs: number
  p95Ms: number
  maxMs: number
}

/**
 * 单次性能分析任务。
 */
export class PerformanceProfiler {
  private readonly counters = new Map<PerformanceOperation, OperationCounter>()

  private getCounter(operation: PerformanceOperation): OperationCounter {
    const existing = this.counters.get(operation)
    if (existing) {
      return existing
    }
    const counter: OperationCounter = {
      calls: 0,
      errors: 0,
      totalMs: 0,
      maxMs: 0,
      histogram: createHistogram()
    }
    this.counters.set(operation, counter)

    return counter
  }

  /**
   * 记录一次已完成操作。
   */
  private record(operation: PerformanceOperation, elapsedMs: number, failed: boolean): void {
    const counter = this.getCounter(operation)
    counter.calls++
    if (failed) {
      counter.errors++
    }
    counter.totalMs += elapsedMs

    counter.maxMs = Math.max(counter.maxMs, elapsedMs)

    // Histogram 使用正整数纳秒。
    const elapsedNs = Math.max(1, Math.round(elapsedMs * 1_000_000))
    counter.histogram.record(elapsedNs)
  }

  /**
   * 测量异步操作。
   *
   * 不改变原有返回值与异常类型。
   */
  async measure<T>(operation: PerformanceOperation, execute: () => Promise<T>): Promise<T> {
    const started = performance.now()
    let failed = false

    try {
      return await execute()
    } catch (error) {
      failed = true
      throw error
    } finally {
      this.record(operation, performance.now() - started, failed)
    }
  }

  /**
   * 返回独立的性能统计快照。
   */
  getMetrics(): OperationMetrics[] {
    return Array.from(this.counters, ([operation, counter]) => ({
      operation,
      calls: counter.calls,
      errors: counter.errors,
      totalMs: counter.totalMs,
      averageMs: counter.totalMs / counter.calls,
      p95Ms: counter.histogram.percentile(95) / 1_000_000,
      maxMs: counter.maxMs
    })).sort((first, second) => second.totalMs - first.totalMs)
  }
}

/**
 * 每个异步任务使用自己的性能分析上下文。
 */
const profilingContext = new AsyncLocalStorage<PerformanceProfiler>()

/**
 * 在指定性能分析上下文中执行任务。
 */
export function runWithProfiler<T>(profiler: PerformanceProfiler, execute: () => T): T {
  return profilingContext.run(profiler, execute)
}

/**
 * 业务模块统一使用该函数增加性能埋点。
 *
 * 未启用性能分析时直接执行原操作。
 */
export function profileAsync<T>(
  operation: PerformanceOperation,
  execute: () => Promise<T>
): Promise<T> {
  const profiler = profilingContext.getStore()
  if (!profiler) {
    return execute()
  }
  return profiler.measure(operation, execute)
}
