
# FileFlow AI — Discovery Performance Baseline

## 1. Experiment Objective

建立文件扫描引擎优化前的性能基线，
定位路径校验、元数据读取和目录遍历瓶颈。

## 2. Real-world Baseline 001

| Metric | Value |
|---|---:|
| Examined Entries | 50000 |
| Discovered Files | 35007 |
| Discovered Directories | 13496 |
| Scanned Directories | 12425 |
| Elapsed Time | 770.3 s |
| Files per Second | 45.4 |
| Entries per Second | 64.9 |
| Hidden Skipped | 557 |
| Issues | 940 |
| File Logical Size | 11.1 GiB |
| Coverage | Partial |

Source: Desktop runtime observation.

Hardware information: Not recorded.
Concurrency configuration: Not confirmed.

## 3. Synthetic Datasets

### Wide Dataset

- 100 files per directory
- Relative directory depth: 1
- File size: 128 bytes

### Deep Dataset

- 10 files per leaf directory
- Relative directory depth: 10
- File size: 128 bytes

## 4. Experiment Matrix

| Dataset | Files | Concurrency | Profiling | Runs |
|---|---:|---:|---|---:|
| Wide | 100 | 4 | On | 1 |
| Wide | 1000 | 4 | Off | 3 |
| Deep | 1000 | 4 | Off | 3 |
| Wide | 1000 | 4 | On | 3 |
| Deep | 1000 | 4 | On | 3 |
| Wide | 1000 | 1 | Off | 3 |
| Wide | 1000 | 8 | Off | 3 |
| Wide | 1000 | 16 | Off | 3 |
| Wide | 10000 | 4 | Off | 3 |
| Deep | 10000 | 4 | Off | 3 |

## 5. Metrics

- Scan Latency
- File Throughput
- Entry Throughput
- Path Guard Calls
- Path Revalidation Calls
- Filesystem API Calls
- Mean Operation Latency
- P95 Operation Latency
- CPU Time
- Sampled RSS Peak
- Sampled Heap Peak
- Event Loop Delay
- Catalog Build Time
- Catalog Query Latency
- Directory Browser Latency

## 6. Experiment Constraints

- Preserve all existing security checks.
- Validate scan correctness before reporting performance.
- Exclude dataset generation time.
- Separate profiled and non-profiled runs.
- Record hardware and runtime environment.
- Record Git revision and dirty status.
- Do not claim cold-cache performance.
- Treat sampled memory peaks as observed lower bounds.
- Do not sum nested operation durations.

## 7. Results

Pending local benchmark execution.

Raw reports: benchmarks/results/

## 8. Known Limitations

- No operating-system syscall tracing.
- No strict peak memory measurement.
- No Electron renderer responsiveness measurement.
- No controlled cold-cache experiment.
- No real-world concurrent modification simulation.
- Cancellation latency benchmark deferred.

## 9. Next Optimization

Sprint 05.6.2 — Path Guard & Metadata Optimization
