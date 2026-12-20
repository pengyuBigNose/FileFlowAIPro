<div align="center">

# FileFlow AI

**A local-first workspace for intelligent file management and automation**

Discover files · Understand storage · Manage safely · Automate with confidence

![Status](https://img.shields.io/badge/status-in%20development-orange)
![Platform](https://img.shields.io/badge/platform-Windows-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white)

[简体中文](README.md) | English

[Download](#download-and-installation) · [Quick start](#quick-start) · [Usage](#usage) · [Roadmap](#roadmap)

</div>

## Overview

FileFlow AI is a local desktop project for personal users, researchers and developers. It aims to combine file discovery, storage analysis, duplicate detection and auditable automation in a reliable file-operation agent harness.

The current focus is file discovery and analysis infrastructure, with workspace authorization, scan coverage and index consistency. AI agents and duplicate-file processing are planned features, not currently available capabilities.

> **Development preview:** Release acceptance is not complete. Start with a non-critical test directory and back up important data.

## Features

| Feature | Status |
| --- | --- |
| Workspace selection and authorization | Implemented |
| Scan, cancel and rescan | Implemented |
| File categories, storage statistics and charts | Implemented |
| Largest files and chart-driven filtering | Implemented |
| Directory browsing, catalog search and pagination | Implemented; latest UX changes pending integration acceptance |
| SQLite metadata catalog | Implemented, opt-in |
| Light/dark themes and Chinese/English UI | Implemented |
| Content hashing and duplicate detection | Planned |
| Automation workflows, AI agents, auditing and recovery | Planned |

## Download and installation

### Release packages

Visit the repository's [Releases page](../../releases). If a Windows installer is available in the release assets, download it and follow its installation wizard. If no installer is published, use the source instructions below. GitHub's automatically generated source ZIP is not a Windows installer.

### Source code

Select **Code → Download ZIP** on the repository homepage, extract the archive and enter the project directory containing the root `package.json` and `pnpm-workspace.yaml`. Alternatively, copy the HTTPS URL from the Code menu and clone it with Git:

```bash
git clone <HTTPS URL copied from GitHub>
```

## Quick start

### Requirements

- Windows 10/11 is the primary development and acceptance platform.
- [Node.js](https://nodejs.org/) 24.x (development environment: v24.15.0).
- [pnpm](https://pnpm.io/installation), using the version specified by the root package manifest if present.
- Git, if cloning the repository.

From the project root:

```bash
node -v
pnpm -v
pnpm install --frozen-lockfile
pnpm build:packages
pnpm --filter @fileflow/desktop dev
```

If the development branch has a missing or inconsistent lockfile, check the branch first. Maintainers may use `pnpm install` to update it. Do not mix npm and pnpm for workspace dependency installation.

To enable the SQLite catalog and large scan profile, use Windows CMD:

```cmd
set FILEFLOW_SQLITE_CATALOG=1
set FILEFLOW_SCAN_PROFILE=large
pnpm --filter @fileflow/desktop dev
```

Or PowerShell:

```powershell
$env:FILEFLOW_SQLITE_CATALOG = '1'
$env:FILEFLOW_SCAN_PROFILE = 'large'
pnpm --filter @fileflow/desktop dev
```

These environment variables apply to the current terminal and its child processes. No AI API key is required for current discovery features.

## Usage

1. Select and authorize a workspace directory. Start with a small test folder.
2. Start a scan. Monitor examined entries, elapsed time, average rate and issues. Cancel or rescan when needed.
3. Open the dashboard to inspect indexed file counts, logical sizes, category charts and largest files.
4. Browse directories or search the global catalog by name, relative path, category, extension or size. Use sorting, pagination and chart-driven filtering.
5. Choose Chinese or English and your preferred theme from the available settings.

Partial coverage describes only the indexed scope; it does not establish that unindexed files are absent. Current discovery is metadata-oriented and does not provide automatic deletion, moving or duplicate cleanup. Rescan after external file changes.

### Scan profiles

| `FILEFLOW_SCAN_PROFILE` | Maximum examined entries (files and directories) |
| --- | ---: |
| `quick` | 10,000 |
| `standard` (default) | 50,000 |
| `large` | 100,000 |

Permissions, exclusions, depth and other policies may reduce coverage. These limits are not performance guarantees. The large profile does not relax production security validation.

## Technology and architecture

Electron, electron-vite, React, TypeScript, Ant Design, Zustand, ECharts, Node.js, SQLite, Worker Threads, i18next, pnpm Workspace, Vitest, Node Test Runner, ESLint and Prettier.

```mermaid
flowchart TD
    UI[React Renderer] --> API[Preload / IPC]
    API --> Main[Electron Main]
    Main --> Core[Core Runtime]
    Core --> Guard[Workspace Authorization / PathGuard]
    Guard --> FS[Local File System]
    Core --> Catalog[Catalog / SQLite]
    Protocol[Shared Protocol] -.-> API
    Protocol -.-> Core
    I18n[Shared i18n] -.-> UI
    I18n -.-> Main
```

```text
fileflow_ai/
├── apps/desktop/       # Main, Preload and Renderer
├── packages/core/      # Discovery, safety, resource budgets and catalog
├── packages/protocol/  # Shared communication contracts
├── packages/i18n/      # Chinese and English resources
├── scripts/            # Tests and benchmarks
└── README.md
```

## Security and privacy

Current discovery and metadata analysis are local-first and do not depend on cloud AI services. Workspace authorization, PathGuard and controlled IPC constrain access. Resource budgets, cancellation and task-version checks help isolate stale results. Local SQLite indexes may contain sensitive names, paths and metadata; protect application data and backups. These mechanisms require ongoing validation and do not constitute an absolute security guarantee.

## Development and builds

```bash
pnpm build:packages
pnpm typecheck
pnpm lint
pnpm test
```

Frontend regression tests (on branches containing the latest file-explorer delivery):

```bash
node --experimental-strip-types --test scripts/tests/frontend_design.test.mjs scripts/tests/frontend_analysis.test.mjs scripts/tests/frontend_files.test.mjs
node --test scripts/tests/i18n_runtime.test.cjs
```

Rebuild `@fileflow/i18n` after editing either shared locale JSON. Keep both languages synchronized.

Build a Windows package:

```bash
pnpm build:packages
pnpm --filter @fileflow/desktop run build:win
```

For an unpacked build, use `pnpm --filter @fileflow/desktop run build:unpack`. Output locations depend on electron-builder configuration. Before publishing, verify packaged SQLite Worker loading and test installation on a clean Windows environment. macOS and Linux compatibility has not completed acceptance.

## Troubleshooting

| Problem | Suggested action |
| --- | --- |
| Missing shared package or translation keys | Run `pnpm build:packages` and restart the app |
| Electron download failure | Check network, proxy and mirror configuration |
| Partial scan coverage | Review issues, permissions, exclusions and limits |
| Stale file statistics | Rescan the workspace |
| Packaged app fails to start | Check release notes and build logs; report a reproducible issue |

## Roadmap

- [x] Workspace authorization and filesystem access boundaries
- [x] Discovery engine, resource management and catalog foundation
- [x] Dashboard, visualization and bilingual design system
- [ ] File explorer integration and UX/performance acceptance
- [ ] Release packaging and reliability validation
- [ ] File hashing and duplicate detection
- [ ] Previewable, confirmable automation workflows
- [ ] AI agent harness, auditing and recovery

## Contributing

Report bugs and feature requests through [Issues](../../issues), or submit improvements via [Pull Requests](../../pulls). Discuss security, schema migration and protocol changes before implementing them. Include platform, runtime versions, commit, reproduction steps and sanitized logs. Never submit private files, credentials or sensitive databases. Run relevant tests, type checks and lint before contributing.

## License

Usage, modification and redistribution rights depend on the license actually published in this repository. Publicly visible source code alone does not grant an open-source license.

---

If FileFlow AI is useful to you, consider starring the repository to follow its development.
