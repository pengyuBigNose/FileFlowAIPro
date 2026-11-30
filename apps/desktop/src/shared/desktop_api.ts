import type { Result, RuntimeInfo } from '@fileflow/protocol'

/**
 * 应用及运行时相关接口。
 */
export interface AppAPI {
  getRuntimeInfo(): Promise<Result<RuntimeInfo>>
}

/**
 * Renderer 可以访问的全部 Desktop API。
 */
export interface DesktopAPI {
  readonly apiVersion: number
  readonly app: AppAPI
}
