"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDiscoveryScopeKey = exports.compareDiscoverySnapshots = exports.SqliteCatalogStore = exports.SCAN_PROFILES = exports.createScanProfile = exports.profileAsync = exports.runWithProfiler = exports.PerformanceProfiler = exports.calculateFileStatistics = exports.FileCatalogService = exports.DEFAULT_SCAN_POLICY = exports.createScanPolicy = exports.createScanProgress = exports.ScanManager = exports.DirectoryScanner = exports.isHiddenName = exports.getFileExtension = exports.classifyFile = exports.DirectoryBrowser = exports.FileMetadataReader = exports.PathGuard = exports.DATABASE_SCHEMA_VERSION = exports.SettingsRepository = exports.DatabaseManager = exports.WorkspaceRepository = exports.WorkspaceManager = exports.toAppError = exports.CoreError = exports.getRuntimeInfo = void 0;
var runtime_info_js_1 = require("./runtime/runtime_info.js");
Object.defineProperty(exports, "getRuntimeInfo", { enumerable: true, get: function () { return runtime_info_js_1.getRuntimeInfo; } });
var errors_js_1 = require("./errors.js");
Object.defineProperty(exports, "CoreError", { enumerable: true, get: function () { return errors_js_1.CoreError; } });
Object.defineProperty(exports, "toAppError", { enumerable: true, get: function () { return errors_js_1.toAppError; } });
var index_js_1 = require("./workspace/index.js");
Object.defineProperty(exports, "WorkspaceManager", { enumerable: true, get: function () { return index_js_1.WorkspaceManager; } });
Object.defineProperty(exports, "WorkspaceRepository", { enumerable: true, get: function () { return index_js_1.WorkspaceRepository; } });
var index_js_2 = require("./storage/index.js");
Object.defineProperty(exports, "DatabaseManager", { enumerable: true, get: function () { return index_js_2.DatabaseManager; } });
Object.defineProperty(exports, "SettingsRepository", { enumerable: true, get: function () { return index_js_2.SettingsRepository; } });
Object.defineProperty(exports, "DATABASE_SCHEMA_VERSION", { enumerable: true, get: function () { return index_js_2.DATABASE_SCHEMA_VERSION; } });
var index_js_3 = require("./security/index.js");
Object.defineProperty(exports, "PathGuard", { enumerable: true, get: function () { return index_js_3.PathGuard; } });
var index_js_4 = require("./discovery/index.js");
Object.defineProperty(exports, "FileMetadataReader", { enumerable: true, get: function () { return index_js_4.FileMetadataReader; } });
Object.defineProperty(exports, "DirectoryBrowser", { enumerable: true, get: function () { return index_js_4.DirectoryBrowser; } });
Object.defineProperty(exports, "classifyFile", { enumerable: true, get: function () { return index_js_4.classifyFile; } });
Object.defineProperty(exports, "getFileExtension", { enumerable: true, get: function () { return index_js_4.getFileExtension; } });
Object.defineProperty(exports, "isHiddenName", { enumerable: true, get: function () { return index_js_4.isHiddenName; } });
var index_js_5 = require("./discovery/index.js");
Object.defineProperty(exports, "DirectoryScanner", { enumerable: true, get: function () { return index_js_5.DirectoryScanner; } });
Object.defineProperty(exports, "ScanManager", { enumerable: true, get: function () { return index_js_5.ScanManager; } });
Object.defineProperty(exports, "createScanProgress", { enumerable: true, get: function () { return index_js_5.createScanProgress; } });
Object.defineProperty(exports, "createScanPolicy", { enumerable: true, get: function () { return index_js_5.createScanPolicy; } });
Object.defineProperty(exports, "DEFAULT_SCAN_POLICY", { enumerable: true, get: function () { return index_js_5.DEFAULT_SCAN_POLICY; } });
var index_js_6 = require("./discovery/index.js");
Object.defineProperty(exports, "FileCatalogService", { enumerable: true, get: function () { return index_js_6.FileCatalogService; } });
Object.defineProperty(exports, "calculateFileStatistics", { enumerable: true, get: function () { return index_js_6.calculateFileStatistics; } });
var index_js_7 = require("./observability/index.js");
Object.defineProperty(exports, "PerformanceProfiler", { enumerable: true, get: function () { return index_js_7.PerformanceProfiler; } });
Object.defineProperty(exports, "runWithProfiler", { enumerable: true, get: function () { return index_js_7.runWithProfiler; } });
Object.defineProperty(exports, "profileAsync", { enumerable: true, get: function () { return index_js_7.profileAsync; } });
__exportStar(require("./concurrency/index.js"), exports);
var scan_policy_js_1 = require("./discovery/scan_policy.js");
Object.defineProperty(exports, "createScanProfile", { enumerable: true, get: function () { return scan_policy_js_1.createScanProfile; } });
Object.defineProperty(exports, "SCAN_PROFILES", { enumerable: true, get: function () { return scan_policy_js_1.SCAN_PROFILES; } });
var sqlite_catalog_store_js_1 = require("./discovery/sqlite_catalog_store.js");
Object.defineProperty(exports, "SqliteCatalogStore", { enumerable: true, get: function () { return sqlite_catalog_store_js_1.SqliteCatalogStore; } });
var discovery_delta_js_1 = require("./discovery/discovery_delta.js");
Object.defineProperty(exports, "compareDiscoverySnapshots", { enumerable: true, get: function () { return discovery_delta_js_1.compareDiscoverySnapshots; } });
Object.defineProperty(exports, "createDiscoveryScopeKey", { enumerable: true, get: function () { return discovery_delta_js_1.createDiscoveryScopeKey; } });
//# sourceMappingURL=index.js.map