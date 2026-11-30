import type { Result, RuntimeInfo, Workspace } from '@fileflow/protocol'

/**
 * 应用及运行时相关接口。
 */
export interface AppAPI {
  getRuntimeInfo(): Promise<Result<RuntimeInfo>>
}

/**
 * 工作空间公共 API。
 */
export interface WorkspaceAPI {
  selectDirectory(): Promise<Result<Workspace | null>>
  getCurrent(): Promise<Result<Workspace | null>>
  close(): Promise<Result<null>>
}

/**
 * Renderer 可以访问的全部 Desktop API。
 */
export interface DesktopAPI {
  readonly apiVersion: number
  readonly app: AppAPI
  readonly workspace: WorkspaceAPI
}
