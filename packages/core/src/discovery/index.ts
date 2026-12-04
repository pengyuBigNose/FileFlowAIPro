export { FileMetadataReader } from './file_metadata.js'

export { classifyFile, getFileExtension, isHiddenName } from './file_classifier.js'

export { DirectoryBrowser } from './directory_browser.js'

export { DirectoryScanner, createScanProgress } from './directory_scanner.js'

export type { ScanOutcome, ScanProgressListener } from './directory_scanner.js'

export { ScanManager } from './scan_manager.js'

export type { ScanResult } from './scan_manager.js'

export { createScanPolicy, DEFAULT_SCAN_POLICY } from './scan_policy.js'

export type { ScanPolicy } from './scan_policy.js'

export { FileCatalogService } from './catalog_service.js'

export { calculateFileStatistics } from './file_statistics.js'
