export { getRuntimeInfo } from './runtime/runtime_info.js';
export { CoreError, toAppError } from './errors.js';
export { WorkspaceManager, WorkspaceRepository } from './workspace/index.js';
export { DatabaseManager, SettingsRepository, DATABASE_SCHEMA_VERSION } from './storage/index.js';
export { PathGuard } from './security/index.js';
export type { PathIntent, CheckedPath } from './security/index.js';
export { FileMetadataReader, DirectoryBrowser, classifyFile, getFileExtension, isHiddenName } from './discovery/index.js';
export type { DirectoryGrant } from './security/index.js';
export { DirectoryScanner, ScanManager, createScanProgress, createScanPolicy, DEFAULT_SCAN_POLICY } from './discovery/index.js';
export type { ScanOutcome, ScanResult, ScanPolicy, ScanProgressListener } from './discovery/index.js';
export { FileCatalogService, calculateFileStatistics } from './discovery/index.js';
export { PerformanceProfiler, runWithProfiler, profileAsync } from './observability/index.js';
export type { PerformanceOperation, OperationMetrics } from './observability/index.js';
export * from './concurrency/index.js';
//# sourceMappingURL=index.d.ts.map