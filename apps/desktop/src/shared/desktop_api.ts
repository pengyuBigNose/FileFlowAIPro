import type {
  Result,
  RuntimeInfo,
  WorkspaceSnapshot,
  WorkspaceSelection,
  AppSettings,
  SettingsSnapshot,
  DirectoryQuery,
  DirectoryListing,
  ScanOptions,
  ScanSnapshot,
  CatalogQuery,
  CatalogLookup,
  CatalogPage,
  CatalogSummary,
  FileEntry
} from '@fileflow/protocol'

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
  selectDirectory(): Promise<Result<WorkspaceSelection>>
  openRecent(id: string): Promise<Result<WorkspaceSelection>>
  getCurrent(): Promise<Result<WorkspaceSnapshot>>
  close(): Promise<Result<WorkspaceSnapshot>>
}

/**
 * 设置相关 API。
 */
export interface SettingsAPI {
  get(): Promise<Result<SettingsSnapshot>>
  update(settings: AppSettings): Promise<Result<SettingsSnapshot>>
}

export interface FilesAPI {
  listDirectory(query: DirectoryQuery): Promise<Result<DirectoryListing>>
}

export interface ScanAPI {
  start(options: ScanOptions): Promise<Result<ScanSnapshot>>
  getCurrent(workspaceId: string): Promise<Result<ScanSnapshot | null>>
  getSnapshot(taskId: string): Promise<Result<ScanSnapshot>>
  cancel(taskId: string): Promise<Result<ScanSnapshot>>
}

export interface CatalogAPI {
  getSummary(workspaceId: string): Promise<Result<CatalogSummary | null>>
  query(query: CatalogQuery): Promise<Result<CatalogPage>>
  lookup(query: CatalogLookup): Promise<Result<FileEntry | null>>
}

/**
 * Renderer 可以访问的全部 Desktop API。
 */
export interface DesktopAPI {
  readonly apiVersion: number
  readonly app: AppAPI
  readonly workspace: WorkspaceAPI
  readonly settings: SettingsAPI
  readonly files: FilesAPI
  readonly scan: ScanAPI
  readonly catalog: CatalogAPI
}
