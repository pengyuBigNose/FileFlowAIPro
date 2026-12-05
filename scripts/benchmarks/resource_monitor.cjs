/**
 * 监控指标说明
指标	            用途
RSS	              整个进程的驻留内存
Heap Used	        V8 JavaScript 堆实际使用量
Sampled Peak RSS	采样期间观察到的最大RSS
CPU User Time	    用户态CPU时间
CPU System Time	  内核态CPU时间
CPU Utilization	  相对于单个逻辑CPU的平均使用率
Event Loop P95	  事件循环延迟的95分位数
Event Loop Max	  采样期间观察到的最大延迟
 */

const { performance, monitorEventLoopDelay } = require('node:perf_hooks')

const { setTimeout: delay } = require('node:timers/promises')

/**
 * 对指定异步任务进行资源监控。
 */
async function measureResources(execute) {
  const eventLoop = monitorEventLoopDelay({
    resolution: 20
  })

  eventLoop.enable()

  // 让事件循环监控器完成初始化。
  await delay(40)

  eventLoop.reset()

  const before = process.memoryUsage()

  let peakRSS = before.rss

  let peakHeapUsed = before.heapUsed

  let memorySamples = 0

  function sampleMemory() {
    const usage = process.memoryUsage()

    peakRSS = Math.max(
      peakRSS,

      usage.rss
    )

    peakHeapUsed = Math.max(
      peakHeapUsed,

      usage.heapUsed
    )

    memorySamples++
  }

  const timer = setInterval(
    sampleMemory,

    100
  )

  const cpuStarted = process.cpuUsage()

  const started = performance.now()

  try {
    const value = await execute()

    const elapsedMs = performance.now() - started

    const cpu = process.cpuUsage(cpuStarted)

    sampleMemory()

    const after = process.memoryUsage()

    // cpuUsage 返回微秒。
    const cpuMs = (cpu.user + cpu.system) / 1000

    return {
      value,

      metrics: {
        elapsedMs,

        cpu: {
          userMs: cpu.user / 1000,

          systemMs: cpu.system / 1000,

          totalMs: cpuMs,

          utilizationPercent: elapsedMs > 0 ? (cpuMs / elapsedMs) * 100 : 0
        },

        memory: {
          samples: memorySamples,

          rssBeforeBytes: before.rss,

          rssAfterBytes: after.rss,

          sampledPeakRSSBytes: peakRSS,

          heapBeforeBytes: before.heapUsed,

          heapAfterBytes: after.heapUsed,

          sampledPeakHeapBytes: peakHeapUsed
        },

        eventLoop: {
          resolutionMs: 20,

          samples: eventLoop.count,

          meanMs: eventLoop.count > 0 ? eventLoop.mean / 1_000_000 : null,

          p95Ms: eventLoop.count > 0 ? eventLoop.percentile(95) / 1_000_000 : null,

          maxMs: eventLoop.count > 0 ? eventLoop.max / 1_000_000 : null
        }
      }
    }
  } finally {
    clearInterval(timer)

    eventLoop.disable()
  }
}

module.exports = {
  measureResources
}
