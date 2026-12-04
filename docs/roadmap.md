# FileFlow AI Development Roadmap

> Reliable File Agent Harness & Automation Platform
>
> 面向本地文件任务的 Agent 可靠执行引擎与智能自动化平台。

## 一、项目核心目标

- 安全性（Safety）：限制 Agent 的文件访问与操作权限。
- 可靠性（Reliability）：保证受支持任务的执行正确性与状态一致性。
- 可验证性（Verifiability）：通过独立验证器判断任务是否完成。
- 可恢复性（Recoverability）：支持操作撤销、异常补偿与崩溃恢复。
- 可复用性（Reusability）：将成功任务转换为确定性工作流。
- 可追溯性（Traceability）：记录文件版本、操作历史与数据血缘。
- 可扩展性（Extensibility）：支持 MCP、CLI、Skills 与外部 Agent。
- 国际化（Internationalization）：提供多语言交互与国际化工程支持。

---

## 二、V0.1.0 — Foundation & File Engine

> 基础设施与文件引擎
>
> 目标：建立独立、稳定、安全、可测试的本地文件操作系统。

### Sprint 00 — Desktop Foundation

- [x] Electron + React + TypeScript 工程初始化
- [x] pnpm Workspace Monorepo 架构
- [x] Main / Preload / Renderer 分层
- [x] Ant Design UI 组件库
- [x] Zustand 全局状态管理
- [x] Desktop Shell 桌面应用外壳
- [x] Sidebar / Header / AppLayout
- [x] Dashboard 工作台
- [x] Files 文件管理页面
- [x] Duplicates 重复文件页面
- [x] Automation 自动化页面
- [x] History 操作历史页面
- [x] ESLint 与 Prettier 基础配置

### Sprint 01 — Core & Protocol

- [x] Core 核心业务包
- [x] Protocol 共享协议包
- [x] 公共 TypeScript 配置
- [x] Zod Schema 运行时校验
- [x] Result 统一响应结构
- [x] ErrorCode 统一错误码
- [x] CoreError 业务异常
- [x] RuntimeInfo 运行时信息
- [x] Package 公共 API 导出
- [x] Monorepo 统一构建命令
- [x] Vitest 自动化测试基础设施
- [x] 12 个基础测试通过

### Sprint 02 — IPC Infrastructure

- [x] IPC Channel Registry 通道注册表
- [x] Desktop API 类型安全接口
- [x] IPC Sender Validation 来源校验
- [x] IPC Request Validation 参数校验
- [x] IPC Response Validation 响应校验
- [x] IPC Handler Factory 通用处理器
- [x] IPC Error Normalization 异常转换
- [x] IPC Lifecycle 生命周期管理
- [x] ContextBridge 安全通信桥接
- [x] Renderer API Client
- [x] Runtime Store 运行时状态管理
- [x] Core Connected 连接状态
- [x] Runtime Information 运行时信息卡片
- [x] 10 个 IPC 自动化测试
- [x] 累计 22 个测试通过
- [x] 真实 Electron IPC 通信验证
- [ ] 生产构建最终验收

### Sprint 03 — Workspace Manager

- [x] Workspace 工作空间基础功能
- [ ] Workspace Schema 最终验收
- [ ] Directory Validator 目录验证器验收
- [ ] Permission Registry 会话授权注册表验收
- [ ] Workspace Manager 生命周期验收
- [ ] Windows 原生目录选择器验收
- [ ] Workspace IPC 接口验收
- [ ] Workspace Store 状态管理验收
- [ ] WorkspaceCard 工作空间组件验收
- [ ] Dashboard 目录选择功能验收
- [ ] FilesPage 工作空间展示验收
- [ ] 工作空间切换与关闭验收
- [ ] 授权撤销及并发冲突测试
- [ ] 累计 40 个自动化测试通过

### Sprint 03.1 — SQLite & Workspace Persistence

- [ ] SQLite 数据库技术选型
- [ ] Database Manager 数据库连接管理
- [ ] Database Migration 数据库迁移机制
- [ ] Schema Version 数据库版本管理
- [ ] Workspace Repository 工作空间存储
- [ ] Settings Repository 应用设置存储
- [ ] Workspace ID 跨会话身份稳定
- [ ] Workspace 自动保存
- [ ] Workspace 启动恢复
- [ ] 恢复时重新验证目录状态
- [ ] 跨会话授权重新确认
- [ ] 最近工作空间列表
- [ ] 历史工作空间切换
- [ ] 工作空间记录移除
- [ ] 目录失效及重新定位机制
- [ ] 数据库事务与异常处理
- [ ] 数据库关闭及资源释放
- [ ] 持久化与重启恢复测试

### Sprint 03.2 — Internationalization (i18n)

> 状态：核心完成

- [x] 独立 @fileflow/i18n 公共包
- [x] i18next 国际化引擎
- [x] react-i18next React 集成
- [x] zh-CN 简体中文语言资源
- [x] en-US 英文语言资源
- [x] Namespace 模块化语言资源
- [x] TypeScript 翻译 Key 类型约束
- [x] Translation Fallback 语言回退
- [x] Language Switcher 语言切换组件
- [x] Header 国际化
- [x] Sidebar 国际化
- [x] Dashboard 国际化
- [x] Workspace 国际化
- [x] FilesPage 国际化
- [x] Duplicates 国际化
- [x] Automation 国际化
- [x] History 国际化
- [x] RuntimeStatusCard 国际化
- [x] Settings 国际化
- [x] Ant Design Locale 同步
- [x] Electron Menu 国际化最终验收
- [x] Native Dialog 国际化最终验收
- [x] 国际化自动化测试最终验收

### Sprint 03.3 — Application Settings

> 状态：核心完成

- [x] Settings Protocol
- [x] Settings Schema
- [x] Settings Storage
- [x] Settings Service
- [x] Settings IPC
- [x] Settings Preload API
- [x] Settings Zustand Store
- [x] SettingsPage 设置页面
- [x] General 常规设置
- [x] Appearance 外观设置
- [x] About 关于页面
- [x] Light Theme 浅色主题
- [x] Dark Theme 深色主题
- [x] System Theme 跟随系统主题
- [x] Design Tokens 统一设计令牌
- [x] 全局 CSS 主题适配
- [x] 语言设置 JSON 持久化
- [x] 主题设置 JSON 持久化
- [x] 应用启动时恢复设置
- [x] 恢复默认设置
- [x] 深浅色主题界面验收
- [x] Settings 自动化测试最终验收
- [x] Production Build 生产构建验收

### Sprint 04 — Security & Path Guard

> 状态：当前开发
>
> 目标：建立 FileFlow Core 统一的文件访问安全边界。

#### Path Security

- [x] Security Threat Model 安全威胁模型
- [x] Path Policy 路径安全策略
- [x] Relative Path Validation 相对路径验证
- [x] Path Normalization 路径规范化
- [x] Path Boundary 路径边界判断
- [x] Path Traversal Defense 路径遍历防护
- [x] Windows Device Path 防护
- [x] Windows Reserved Names 检查
- [x] Windows ADS 防护
- [x] Path Length & Depth Limit

#### Filesystem Security

- [x] Filesystem Inspector
- [x] Filesystem Identity
- [x] Canonical Path Validation
- [x] Directory Ancestor Inspection
- [x] Symbolic Link Detection
- [x] Junction Detection
- [x] Hard Link Policy
- [x] Cross-device Restriction
- [x] Workspace Root Identity
- [x] Protected Application Roots

#### Authorization

- [x] Permission Registry 升级
- [x] Immutable Directory Grant
- [x] Session Authorization
- [x] Permission Revocation
- [x] Authorization Lifecycle
- [x] Workspace Manager Integration
- [x] Authorization Revalidation

#### Path Guard

- [x] Path Intent
- [x] Read File Validation
- [x] List Directory Validation
- [x] Create Destination Preview
- [x] No Overwrite Policy
- [x] Checked Path
- [x] Path Revalidation
- [x] TOCTOU 风险缓解
- [x] Core Public API
- [x] Electron Host Integration

#### Testing

- [x] Path Policy Tests
- [x] Path Guard Tests
- [x] Permission Registry Tests
- [x] Workspace Regression Tests
- [x] SQLite Regression Tests
- [x] Windows Junction Tests
- [x] Hard Link Tests
- [x] Authorization Revocation Tests
- [x] Root Replacement Tests
- [x] File Replacement Tests
- [x] ESLint / TypeScript
- [x] Production Build

#### Deferred Security Hardening

- [x] Windows Native Reparse Tag Inspection
- [x] Handle-based Filesystem Operations
- [x] Volume Identity Verification
- [x] Persistent File Identity
- [x] Read / Write Permission Enforcement
- [x] OS-level Filesystem Isolation
- [x] Concurrent Filesystem Mutation Stress Tests
- [x] Adversarial TOCTOU Benchmark

### Sprint 05 — File Discovery Engine

- [ ] File Scanner 异步文件扫描器
- [ ] Directory Scanner 目录扫描器
- [ ] Recursive Scan 递归扫描
- [ ] File Metadata 文件元数据
- [ ] File Type 文件类型识别
- [ ] File Identity 文件身份标识
- [ ] Directory Tree 目录树
- [ ] File List 文件列表
- [ ] Breadcrumb 路径导航
- [ ] 文件名称搜索
- [ ] 文件类型筛选
- [ ] 文件大小与时间排序
- [ ] 隐藏文件过滤
- [ ] 文件扫描进度
- [ ] 文件扫描取消
- [ ] 分批扫描与并发控制
- [ ] 大目录虚拟列表
- [ ] 工作台真实文件统计
- [ ] 文件元数据 IPC
- [ ] 文件浏览器 UI
- [ ] 1,000 / 10,000 文件性能测试

### Sprint 05.1 — File Protocol & Metadata

> 状态：当前开发
>
> 目标：建立统一、安全、类型明确的文件元数据基础设施。

#### Protocol

- [x] FileCategory Schema
- [x] FileKind Schema
- [x] FileMetadata Schema
- [x] RelativeFilePath Schema
- [x] RegularFileEntry Schema
- [x] DirectoryEntry Schema
- [x] FileEntry Discriminated Union

#### Core

- [x] File Classifier 文件类型分类器
- [x] File Extension Normalization
- [x] Extension Category Mapping
- [x] Hidden Name Detection
- [x] File Metadata Reader
- [x] File Size Normalization
- [x] File Timestamp Extraction
- [x] Path Guard Integration
- [x] File Identity Validation
- [x] Authorization Revalidation
- [x] Discovery Public API

#### Testing

- [x] File Protocol Tests (11)
- [x] File Classifier Tests (25)
- [x] File Metadata Tests (15)
- [x] Security Regression Tests
- [x] Workspace Regression Tests
- [x] TypeScript Check
- [x] Git Commit

#### Deferred

- [x] Windows Hidden Attribute Detection
- [x] MIME / Magic Number Detection
- [x] Persistent Logical File Identity
- [x] Metadata Cache
- [x] Batch Metadata Optimization

### Sprint 05.2 — Directory Browser

> 状态：当前开发
>
> 目标：建立安全、可取消、支持分页的单层目录浏览引擎。

#### Directory Protocol

- [x] DirectoryPath Schema
- [x] DirectoryQuery Schema
- [x] DirectoryListing Schema
- [x] DirectoryIssue Schema
- [x] DirectoryListRequest Schema
- [x] DirectoryListResult Schema

#### Authorization

- [x] Expected DirectoryGrant
- [x] Authorization Binding
- [x] Authorization Revalidation
- [x] Stale Grant Rejection
- [x] FileMetadataReader Integration

#### Directory Browser

- [x] Async Directory Enumeration
- [x] Directory Handle Lifecycle
- [x] Single-level Directory Listing
- [x] Directory Candidate Sorting
- [x] Directory-first Sorting
- [x] Candidate Pagination
- [x] Hidden Name Filtering
- [x] Directory-only Filtering
- [x] Lazy Directory Tree Support
- [x] Secure Metadata Extraction
- [x] Symbolic Link Filtering
- [x] Hard Link Filtering
- [x] Protected Directory Filtering
- [x] Entry Error Collection
- [x] AbortController Cancellation
- [x] Directory Resource Limits
- [x] Directory Identity Revalidation
- [x] Core Public API
- [x] Electron Storage Integration

#### Testing

- [x] Directory Protocol Tests (19)
- [x] Directory Browser Tests (24)
- [x] Authorization Regression Tests (2)
- [x] Security Regression Tests
- [x] Metadata Regression Tests
- [x] Workspace Regression Tests
- [x] ESLint
- [x] TypeScript
- [x] Electron Integration
- [x] Git Commit

#### Deferred Optimization

- [x] Windows Hidden Attribute Detection
- [x] Large Directory Support
- [x] Stable Directory Snapshot
- [x] Cursor-based Pagination
- [x] Bounded Concurrency
- [x] Batch Path Validation
- [x] Metadata Cache
- [x] Handle-based Directory Security

### Sprint 05.2 — Directory Browser

> 状态：开发完成
>
> 目标：建立安全、可取消、资源可控的递归文件扫描引擎。

#### Scan Protocol

- [x] ScanOptions Schema
- [x] ScanStatus Schema
- [x] ScanProgress Schema
- [x] ScanSnapshot Schema
- [x] ScanCoverage Schema
- [x] Scan IPC Protocol

#### Directory Scanner

- [x] Symbolic Link Filtering
- [x] Hard Link Filtering
- [x] Protected Directory Filtering

#### Scan Manager

### Sprint 06 — Hash & Duplicate Engine

- [ ] SHA-256 内容哈希
- [ ] Streaming Hash 流式哈希计算
- [ ] File Fingerprint 文件指纹
- [ ] Hash Cache 哈希缓存
- [ ] 哈希失效检测
- [ ] 文件大小预筛选
- [ ] Duplicate Detector 重复文件检测
- [ ] Duplicate Group 重复文件分组
- [ ] 重复文件大小统计
- [ ] 重复文件检测进度
- [ ] 检测取消与异常处理
- [ ] 重复文件结果页面
- [ ] 重复文件安全整理计划
- [ ] 文件完整性测试
- [ ] 大文件哈希性能测试

### Sprint 07 — Safe File Operations

- [ ] File Operation Schema 文件操作协议
- [ ] File Copy 安全复制
- [ ] File Move 同卷安全移动
- [ ] File Rename 安全重命名
- [ ] Directory Create 目录创建
- [ ] Batch Operations 批量操作
- [ ] Conflict Detector 冲突检测
- [ ] 默认禁止覆盖已有文件
- [ ] 默认禁止永久删除
- [ ] Operation Plan 操作计划
- [ ] Dry Run 执行预览
- [ ] User Approval 用户确认
- [ ] Precondition Check 执行前检查
- [ ] Postcondition Check 执行后检查
- [ ] Operation Progress 操作进度
- [ ] Operation Cancellation 安全取消
- [ ] Operation Result 操作结果
- [ ] 文件操作安全测试

### Sprint 08 — Operation Journal & Basic Recovery

- [ ] Operation Journal 操作日志
- [ ] Task Repository 任务记录存储
- [ ] Operation Repository 操作记录存储
- [ ] 结构化日志 Pino
- [ ] Task State 基础任务状态
- [ ] Operation Status 操作状态记录
- [ ] 基础预写日志
- [ ] 操作前后文件状态记录
- [ ] 文件哈希完整性校验
- [ ] Undo 受支持操作撤销
- [ ] Undo Conflict 撤销冲突检测
- [ ] Interrupted Task 中断任务识别
- [ ] 基础异常恢复机制
- [ ] History 操作历史页面
- [ ] Task Detail 任务详情页面
- [ ] 文件操作日志测试

### Sprint 09 — Basic Workflow & FileBench

- [ ] JSON Workflow Schema 基础工作流协议
- [ ] 基础顺序工作流执行
- [ ] 手动工作流触发
- [ ] Chokidar 文件变化监听
- [ ] 文件事件去重与防抖
- [ ] 基础自动化规则管理
- [ ] FileBench 评测目录初始化
- [ ] Benchmark Runner 基础评测运行器
- [ ] Synthetic Dataset 合成测试数据
- [ ] Security Benchmark 安全评测
- [ ] Filesystem Benchmark 文件操作评测
- [ ] Performance Benchmark 性能评测
- [ ] 自动化测试与集成测试
- [ ] Electron E2E 测试
- [ ] Windows 安装包构建
- [ ] README 与开发文档
- [ ] V0.1.0 Release

---

## 三、V0.2.0 — Reliable Execution Engine

> Agent 可靠执行引擎
>
> 目标：实现文件操作的 Git 化、任务契约、独立验证与异常恢复。
>
> 项目第一核心研究方向。

### Sprint 10 — Task Contract

- [ ] Task Contract Schema
- [ ] Task Contract Validator
- [ ] Task Contract Compiler
- [ ] Task Input 输入约束
- [ ] Task Output 输出约束
- [ ] Operation Constraints 操作约束
- [ ] Allowed Roots 授权目录约束
- [ ] Source Preservation 原始文件保护
- [ ] Resource Budget 资源预算
- [ ] Failure Strategy 失败处理策略
- [ ] Contract Version 契约版本管理
- [ ] Contract Review 契约审核界面
- [ ] Contract Testing 契约测试

### Sprint 11 — Policy Engine

- [ ] Policy Schema 策略协议
- [ ] Policy Registry 策略注册表
- [ ] Permission Policy 权限策略
- [ ] Operation Policy 操作策略
- [ ] Resource Policy 资源策略
- [ ] Risk Classification 风险等级划分
- [ ] Policy Decision 策略决策
- [ ] Policy Enforcement 策略强制执行
- [ ] Approval Manager 审批管理
- [ ] Approval Binding 审批与计划版本绑定
- [ ] Approval Expiration 审批失效机制
- [ ] Policy Audit 策略审计
- [ ] Policy Benchmark 策略评测

### Sprint 12 — ChangeSet & File Versioning

- [ ] ChangeSet Schema
- [ ] ChangeSet Manager
- [ ] Change Planner 变更规划器
- [ ] Change Review 文件变更审核
- [ ] File Addition 新增文件记录
- [ ] File Movement 文件移动记录
- [ ] File Modification 文件修改记录
- [ ] File Rename 文件重命名记录
- [ ] Before / After 文件状态记录
- [ ] Change Diff 变更差异比较
- [ ] Text Diff 文本差异比较
- [ ] CSV Diff 表格差异比较
- [ ] ChangeSet Commit 任务变更提交
- [ ] ChangeSet History 变更历史
- [ ] File Version 文件版本记录
- [ ] Change Center 变更中心页面

### Sprint 13 — Snapshot & Content Addressed Storage

- [ ] Snapshot Schema 快照协议
- [ ] Snapshot Manager 快照管理
- [ ] Content Addressed Storage 内容寻址存储
- [ ] SHA-256 Blob 文件内容标识
- [ ] Blob Deduplication 快照去重
- [ ] Snapshot Metadata 快照元数据
- [ ] Snapshot Integrity 快照完整性验证
- [ ] Snapshot Restore 快照恢复
- [ ] Copy-on-Write 策略研究与原型
- [ ] Snapshot Retention 保留策略
- [ ] Snapshot Garbage Collection 垃圾回收
- [ ] Storage Quota 存储配额
- [ ] Snapshot Benchmark 快照性能评测

### Sprint 14 — Reliable Task Executor

- [ ] Task State Machine 任务状态机
- [ ] Task Planner 任务规划
- [ ] Operation Executor 操作执行器
- [ ] Execution Queue 执行队列
- [ ] Resource Lock 资源锁
- [ ] Concurrent Conflict 并发冲突检测
- [ ] File State Precondition 文件状态前置条件
- [ ] Write-Ahead Log 预写日志
- [ ] Durable Journal 持久化日志
- [ ] Execution Checkpoint 执行检查点
- [ ] Idempotency Key 幂等标识
- [ ] Task Commit 任务提交
- [ ] Execution Receipt 执行凭证
- [ ] Execution Events 执行事件
- [ ] Task Timeout 超时控制
- [ ] Task Cancellation 任务取消

### Sprint 15 — Independent Task Verifier

- [ ] Verifier Registry 验证器注册表
- [ ] Required Outputs Verification 输出验证
- [ ] Source Integrity Verification 原始文件完整性
- [ ] File Hash Verification 文件哈希验证
- [ ] Contract Constraint Verification 契约验证
- [ ] Unauthorized Mutation Detection 非授权修改检测
- [ ] File Count Verification 文件数量验证
- [ ] Reference Verification 显式引用完整性验证
- [ ] Verification Report 验证报告
- [ ] False Success Detection 错误成功检测
- [ ] Verification Benchmark 验证器评测

### Sprint 16 — Rollback & Crash Recovery

- [ ] Rollback Engine 回滚引擎
- [ ] Compensation Transaction 补偿事务
- [ ] Reverse Operation 逆向操作
- [ ] Rollback Preconditions 回滚前置条件
- [ ] Rollback Conflict 回滚冲突处理
- [ ] Recovery Manager 恢复管理器
- [ ] Interrupted Task Discovery 未完成任务识别
- [ ] Journal Replay 日志重放
- [ ] Filesystem Reconciliation 文件状态协调
- [ ] Recovery Checkpoint 恢复检查点
- [ ] Recovery Idempotency 恢复幂等性
- [ ] Manual Intervention 人工干预状态
- [ ] Recovery Report 恢复报告
- [ ] Task Rollback UI 任务撤销界面
- [ ] Crash Recovery Testing 崩溃恢复测试

### Sprint 17 — Reliability Benchmark

- [ ] Fault Injection 故障注入框架
- [ ] Process Crash 进程崩溃实验
- [ ] Disk Full 磁盘空间不足实验
- [ ] File Lock 文件占用实验
- [ ] Concurrent Mutation 并发文件修改实验
- [ ] Journal Failure 日志写入异常实验
- [ ] Recovery Failure 恢复过程再次失败实验
- [ ] Data Consistency 文件状态一致性评测
- [ ] Unauthorized Operation 非授权操作评测
- [ ] Baseline Runner 普通脚本对照组
- [ ] Ablation Study 消融实验
- [ ] Reliability Report 可靠性报告
- [ ] V0.2.0 Release

---

## 四、V0.3.0 — Intelligent File Retrieval

> 智能文件理解与混合检索

### Sprint 18 — Document Understanding

- [ ] Document Parser Registry 文档解析器注册表
- [ ] TXT / Markdown 解析
- [ ] PDF 文本解析
- [ ] DOCX 文档解析
- [ ] CSV 数据解析
- [ ] XLSX 表格解析
- [ ] JSON / YAML 结构解析
- [ ] Document Metadata 文档元数据
- [ ] Text Chunker 文本分块
- [ ] Document Content Cache 内容缓存
- [ ] Parsing Error Handling 解析异常处理
- [ ] Document Preview 文档预览
- [ ] Document Parsing Benchmark

### Sprint 19 — Search & Index Engine

- [ ] SQLite FTS5 全文索引
- [ ] Keyword Search 关键词检索
- [ ] BM25 相关性排序
- [ ] Embedding Provider 向量模型适配
- [ ] Local Embedding 本地向量生成
- [ ] Remote Embedding 远程向量生成（可选）
- [ ] Vector Store 向量存储
- [ ] Semantic Search 语义检索
- [ ] Hybrid Search 混合检索
- [ ] Reciprocal Rank Fusion 排名融合
- [ ] Reranker 重排序（可选）
- [ ] Search Filters 检索过滤
- [ ] Incremental Index 增量索引
- [ ] Index Invalidation 索引失效检测
- [ ] Search Result Citation 文件来源定位
- [ ] Intelligent Search UI 智能搜索界面
- [ ] Retrieval Benchmark 检索质量评测
- [ ] V0.3.0 Release

---

## 五、V0.4.0 — Agent Harness

> 自研 Agent Harness
>
> 目标：构建独立于特定大模型的智能体运行时。
>
> 项目第二核心研究方向。

### Sprint 20 — Model Provider

- [ ] LLM Provider Interface
- [ ] OpenAI-compatible API Adapter
- [ ] DeepSeek Adapter
- [ ] Ollama Local Model Adapter
- [ ] Model Configuration 模型配置
- [ ] Model Capabilities 模型能力描述
- [ ] API Key 安全存储
- [ ] Streaming Response 流式响应
- [ ] Structured Output 结构化输出
- [ ] Tool Calling 工具调用
- [ ] Model Error Handling 模型异常处理
- [ ] Retry Policy 重试策略
- [ ] Token Accounting Token 统计
- [ ] Model Provider 测试

### Sprint 21 — Agent Runtime & Loop

- [ ] Agent Runtime
- [ ] Agent Configuration
- [ ] Agent Loop
- [ ] Agent State Machine
- [ ] Agent Session
- [ ] Agent Lifecycle
- [ ] Agent Events
- [ ] Agent Message Protocol
- [ ] Reason / Act / Observe 执行循环
- [ ] Agent Step Limit 步数限制
- [ ] Token Budget Token 预算
- [ ] Execution Timeout 执行超时
- [ ] Agent Cancellation 主动取消
- [ ] Agent Trace Recorder 执行轨迹记录
- [ ] Agent Runtime 测试

### Sprint 22 — Tool System

- [ ] Tool Schema 工具协议
- [ ] Tool Registry 工具注册
- [ ] Tool Dispatcher 工具调度
- [ ] Tool Validation 参数校验
- [ ] Tool Authorization 工具授权
- [ ] Tool Risk Classification 风险等级
- [ ] Tool Execution Result 工具执行结果
- [ ] Tool Error Normalization 异常转换
- [ ] File Search Tools 文件搜索工具
- [ ] File Read Tools 文件读取工具
- [ ] Workspace Tools 工作空间工具
- [ ] Task Contract Tools 任务契约工具
- [ ] ChangeSet Tools 文件变更工具
- [ ] Reliable Execution Tools 可靠执行工具
- [ ] Tool Call Benchmark 工具调用评测

### Sprint 23 — Context & Session Management

- [ ] Context Manager 上下文管理
- [ ] System Instructions 系统指令
- [ ] User Instructions 用户指令
- [ ] Workspace Context 工作空间上下文
- [ ] Retrieved Context 检索上下文
- [ ] Tool Observation 工具观察结果
- [ ] Context Window Management
- [ ] Context Truncation 上下文截断
- [ ] Context Compaction 上下文压缩
- [ ] Conversation History 对话历史
- [ ] Session Persistence 会话持久化
- [ ] Session Restore 会话恢复
- [ ] Prompt Injection Defense
- [ ] Trusted / Untrusted Data Separation
- [ ] Context Benchmark 上下文评测

### Sprint 24 — Contract-Driven Agent

- [ ] Goal Understanding 用户目标理解
- [ ] Contract Generation 任务契约生成
- [ ] Contract Clarification 契约澄清
- [ ] Task Decomposition 任务分解
- [ ] Agent Planner 智能任务规划
- [ ] Plan Validation 执行计划验证
- [ ] Human-in-the-Loop 人工审批
- [ ] Reliable Execution Integration
- [ ] Independent Verification Integration
- [ ] Agent Error Recovery 异常处理
- [ ] Agent Task Report 任务报告
- [ ] Agent Chat UI 对话界面
- [ ] Tool Call Visualization 工具调用可视化
- [ ] Task Plan Visualization 执行计划可视化
- [ ] Agent Reliability Benchmark
- [ ] V0.4.0 Release

---

## 六、V0.5.0 — Workflow & Skill Learning

> 确定性工作流与 Agent 技能学习
>
> 目标：将成功 Agent 轨迹编译为可验证、可复用的自动化程序。
>
> 项目第三核心研究方向。

### Sprint 25 — Advanced Workflow Engine

- [ ] Workflow DSL
- [ ] Workflow Schema
- [ ] Workflow Registry
- [ ] Workflow Versioning
- [ ] Workflow Node Registry
- [ ] DAG Engine 有向无环图执行
- [ ] Topological Sort 拓扑排序
- [ ] Cycle Detection 循环依赖检测
- [ ] Variable Binding 变量绑定
- [ ] Conditional Execution 条件执行
- [ ] Sequential Execution 顺序执行
- [ ] Controlled Parallel Execution 受限并行执行
- [ ] Workflow Checkpoint 执行检查点
- [ ] Workflow Idempotency 幂等性
- [ ] Workflow Retry 重试机制
- [ ] Workflow Recovery 异常恢复
- [ ] Workflow Editor 工作流编辑器
- [ ] Workflow Execution History

### Sprint 26 — Automation & Trigger Engine

- [ ] Trigger Registry 触发器注册表
- [ ] Manual Trigger 手动触发
- [ ] File Created Trigger 文件新增触发
- [ ] File Modified Trigger 文件修改触发
- [ ] Directory Event Trigger 目录事件触发
- [ ] Schedule Trigger 定时触发
- [ ] Event Debouncing 事件防抖
- [ ] Event Deduplication 事件去重
- [ ] Trigger Idempotency 触发幂等性
- [ ] Automation Scheduler 自动化调度器
- [ ] Execution Queue 执行队列
- [ ] Backpressure 背压机制
- [ ] Automation Authorization 自动化授权
- [ ] Automation Monitoring 自动化监控
- [ ] Automation UI 自动化管理界面

### Sprint 27 — Trace-to-Skill Compiler

- [ ] Agent Trace Schema
- [ ] Trace Recorder 执行轨迹记录
- [ ] Trace Normalizer 轨迹标准化
- [ ] Trace Success Verification 轨迹成功验证
- [ ] Parameter Extractor 参数提取
- [ ] Input Pattern Recognition 输入模式识别
- [ ] Data Dependency Extraction 数据依赖提取
- [ ] Workflow Compiler 工作流编译器
- [ ] Candidate Skill Generation 候选技能生成
- [ ] Skill Applicability 适用条件判断
- [ ] Skill Test Generation 技能测试生成
- [ ] Skill Validator 技能验证器
- [ ] Skill Approval 技能确认
- [ ] Trace Compiler Benchmark

### Sprint 28 — Skill Registry & Replay

- [ ] Skill Schema
- [ ] Skill Registry
- [ ] Skill Metadata
- [ ] Skill Versioning
- [ ] Skill Parameters
- [ ] Skill Permissions
- [ ] Skill Search 技能检索
- [ ] Skill Matching 技能匹配
- [ ] Deterministic Replay 确定性重放
- [ ] Replay Verification 重放结果验证
- [ ] Replay Failure Detection 重放失败检测
- [ ] Agent Fallback 重新进入 Agent 模式
- [ ] Skill Repair 技能修复（实验性）
- [ ] Skill Import / Export
- [ ] Skill Library UI 技能库界面
- [ ] Skill Generalization Benchmark
- [ ] Token Reduction Benchmark
- [ ] V0.5.0 Release

---

## 七、V0.6.0 — File Graph & Data Lineage

> 文件依赖图与数据血缘
>
> 目标：实现可追溯的文件生成关系和增量自动化执行。
>
> 项目第四核心研究方向。

### Sprint 29 — File Identity & Version Graph

- [ ] Logical File ID 逻辑文件身份
- [ ] Physical File Identity 物理文件身份
- [ ] File Version Metadata 文件版本元数据
- [ ] File Version Graph 文件版本图
- [ ] Task-to-File Mapping 任务与文件映射
- [ ] Cross-task Dependencies 跨任务依赖
- [ ] File Provenance 文件来源记录
- [ ] Version Comparison 版本比较
- [ ] Version History UI 版本历史界面

### Sprint 30 — Dependency Graph

- [ ] Dependency Schema 依赖协议
- [ ] Dependency Graph 数据结构
- [ ] File-to-File Dependencies
- [ ] File-to-Task Dependencies
- [ ] Task-to-File Dependencies
- [ ] Workflow Input / Output Tracking
- [ ] Provenance Recorder 数据血缘记录
- [ ] Graph Traversal 图遍历
- [ ] Dependency Cycle Detection
- [ ] Dependency Query API
- [ ] File Graph UI 文件关系图界面

### Sprint 31 — Incremental Execution

- [ ] File Change Detection 文件变化检测
- [ ] Dependency Invalidation 依赖失效传播
- [ ] Impact Analyzer 影响分析器
- [ ] Stale Output Detection 过时产物检测
- [ ] Dirty Node Tracking 脏节点追踪
- [ ] Incremental Execution Planner
- [ ] Incremental Workflow Executor
- [ ] Dependency-aware Scheduling
- [ ] 自动重新执行受影响节点
- [ ] 增量执行结果验证
- [ ] Dependency Benchmark
- [ ] Incremental Execution Benchmark
- [ ] V0.6.0 Release

---

## 八、V0.7.0 — MCP & Extensibility

> 外部 Agent 集成与平台扩展

### Sprint 32 — CLI & SDK

- [ ] FileFlow CLI
- [ ] CLI Argument Parser
- [ ] CLI Workspace Commands
- [ ] CLI File Search Commands
- [ ] CLI Task Commands
- [ ] CLI Workflow Commands
- [ ] CLI Recovery Commands
- [ ] CLI JSON Output
- [ ] Headless Runtime 无界面运行时
- [ ] TypeScript Runtime SDK
- [ ] SDK API Documentation
- [ ] CLI / SDK Integration Testing

### Sprint 33 — MCP Integration

- [ ] MCP Server
- [ ] MCP Tool Registration
- [ ] MCP Resources
- [ ] MCP Transport
- [ ] MCP Tool Schemas
- [ ] MCP Client Integration
- [ ] External Agent Authorization
- [ ] External Agent Task Contract
- [ ] External Agent ChangeSet
- [ ] External Agent Reliable Execution
- [ ] External Agent Verification
- [ ] MCP Audit Logging
- [ ] MCP Security Testing
- [ ] Codex Integration
- [ ] 其他 MCP-compatible Agent 集成

### Sprint 34 — Plugin System

- [ ] Plugin Manifest 插件清单
- [ ] Plugin Registry 插件注册表
- [ ] Plugin Lifecycle 插件生命周期
- [ ] Plugin Permissions 插件权限
- [ ] Plugin Trust Model 插件信任模型
- [ ] Plugin Tool Extension
- [ ] Plugin Parser Extension
- [ ] Plugin Workflow Node Extension
- [ ] Plugin Skill Extension
- [ ] Plugin Isolation 隔离机制原型
- [ ] Plugin Installation / Uninstallation
- [ ] Plugin Compatibility Check
- [ ] Plugin Manager UI
- [ ] Plugin Security Testing
- [ ] V0.7.0 Release

---

## 九、V0.8.0 — FileBench & Research Evaluation

> Agent 文件操作专项评测平台
>
> 项目第五核心研究方向。

### Sprint 35 — Benchmark Infrastructure

- [ ] FileBench 独立评测模块
- [ ] Benchmark Scenario Schema
- [ ] Dataset Generator 数据集生成器
- [ ] Dataset Registry 数据集管理
- [ ] Ground Truth 标准结果定义
- [ ] Environment Reset 环境重置
- [ ] Benchmark Runner
- [ ] Baseline Adapter
- [ ] Fault Injection Runner
- [ ] Metrics Collector 指标采集
- [ ] Experiment Configuration
- [ ] Random Seed 随机种子管理
- [ ] Reproducible Experiments 可复现实验
- [ ] JSON / CSV 评测结果导出

### Sprint 36 — Baseline & Comparative Experiments

- [ ] 普通 Node.js 文件脚本对照组
- [ ] Python 文件自动化脚本对照组
- [ ] LLM + Filesystem Tools 对照组
- [ ] Filesystem MCP 对照组
- [ ] 通用 Agent 对照组
- [ ] 固定规则工作流对照组
- [ ] FileFlow Reliable Execution 实验组
- [ ] FileFlow Task Contract 实验组
- [ ] FileFlow Skill Replay 实验组
- [ ] FileFlow Incremental Execution 实验组
- [ ] 控制变量实验
- [ ] 多轮重复实验
- [ ] Ablation Study 消融实验

### Sprint 37 — Research Metrics

- [ ] Task Success Rate 任务成功率
- [ ] Unauthorized Mutation Rate 非授权修改率
- [ ] Contract Violation Rate 契约违反率
- [ ] Source Integrity 原始文件完整性
- [ ] Recovery Success Rate 恢复成功率
- [ ] False Success Rate 错误成功报告率
- [ ] Idempotency Rate 幂等性
- [ ] Skill Replay Success Rate 技能重放成功率
- [ ] Skill Generalization Rate 技能泛化成功率
- [ ] Token Consumption 模型 Token 消耗
- [ ] Execution Latency 执行延迟
- [ ] Recovery Latency 恢复延迟
- [ ] Human Intervention 人工干预次数
- [ ] Initial Configuration Time 首次配置时间
- [ ] Workflow Maintenance Cost 工作流维护成本
- [ ] CPU / Memory / Disk Usage 资源消耗

### Sprint 38 — Research Report

- [ ] Benchmark 测试结果统计
- [ ] 性能对比图表
- [ ] 可靠性对比分析
- [ ] 安全性对比分析
- [ ] Token 成本对比分析
- [ ] 异常恢复能力分析
- [ ] 工作流复用能力分析
- [ ] 实验局限性分析
- [ ] 竞品实验报告
- [ ] 系统架构报告
- [ ] Technical Report 技术报告
- [ ] Academic Paper Draft 候选论文初稿
- [ ] V0.8.0 Release

---

## 十、V0.9.0 — Optimization & Release Candidate

> 性能优化、工程完善与正式发布准备

### Sprint 39 — Performance Optimization

- [ ] 文件扫描性能优化
- [ ] 文件哈希性能优化
- [ ] SQLite 查询性能优化
- [ ] 文档解析性能优化
- [ ] 检索延迟优化
- [ ] 大规模文件列表优化
- [ ] Worker Thread 后台计算
- [ ] 内存占用优化
- [ ] CPU 占用优化
- [ ] 快照存储空间优化
- [ ] Agent Context 优化
- [ ] Agent Token 消耗优化
- [ ] Electron 启动速度优化
- [ ] 长时间运行稳定性测试

### Sprint 40 — Engineering & Security Hardening

- [ ] 完整 Threat Model 安全威胁模型
- [ ] IPC Security Review
- [ ] Filesystem Security Review
- [ ] Agent Security Review
- [ ] Plugin Security Review
- [ ] Dependency Security Audit
- [ ] 敏感信息与日志脱敏
- [ ] API Key 安全管理验收
- [ ] Database Backup 数据库备份
- [ ] Database Recovery 数据库恢复
- [ ] 数据库迁移兼容性测试
- [ ] 应用异常处理完善
- [ ] CI 自动化构建
- [ ] CI 自动化测试
- [ ] GitHub Actions
- [ ] Release Candidate

### Sprint 41 — Product Experience

- [ ] 统一设计规范
- [ ] 完善 Settings 页面
- [ ] 完善 Dashboard 工作台
- [ ] 完善文件管理体验
- [ ] 完善 Agent 对话体验
- [ ] 完善任务审核体验
- [ ] 完善变更中心体验
- [ ] 完善工作流编辑体验
- [ ] 全局加载状态
- [ ] 全局错误提示
- [ ] 空状态设计
- [ ] 键盘快捷键
- [ ] 可访问性优化
- [ ] 英文翻译质量检查
- [ ] 多语言布局适配
- [ ] Onboarding 新用户引导
- [ ] V0.9.0 Release

---

## 十一、V1.0.0 — Open Source Release

> FileFlow AI 正式开源发布

### Sprint 42 — Documentation & Delivery

- [ ] 项目命名及商标冲突检查
- [ ] 开源许可证选择
- [ ] README.md 英文文档
- [ ] README.zh-CN.md 中文文档
- [ ] CONTRIBUTING.md
- [ ] SECURITY.md
- [ ] CHANGELOG.md
- [ ] 用户使用手册
- [ ] 开发者文档
- [ ] 系统架构文档
- [ ] API Reference
- [ ] MCP Integration Guide
- [ ] Skill Development Guide
- [ ] Benchmark Documentation
- [ ] Architecture Decision Records
- [ ] 项目演示视频
- [ ] 项目官方网站（可选）

### Sprint 43 — Final Release

- [ ] 完整单元测试
- [ ] 完整集成测试
- [ ] 完整 Electron E2E 测试
- [ ] 完整安全测试
- [ ] 完整故障恢复测试
- [ ] 完整 Benchmark 实验
- [ ] Windows 11 兼容性测试
- [ ] Windows 安装包
- [ ] Windows Portable 便携版（可选）
- [ ] 应用签名与发布策略
- [ ] CLI 发布包
- [ ] MCP Server 发布包
- [ ] GitHub Release
- [ ] V1.0.0 正式发布

---

## 十二、V1.0.0 之后的长期研究方向

### V1.1.0 — Cross-platform Support

- [ ] macOS 支持
- [ ] Linux 支持
- [ ] 跨平台路径安全适配
- [ ] 跨平台文件系统行为测试

### V1.2.0 — Advanced Local Intelligence

- [ ] 本地模型优化
- [ ] 图片内容理解
- [ ] OCR 文档识别
- [ ] 多模态文件检索
- [ ] 本地模型自动选择
- [ ] 模型路由与成本控制

### V1.3.0 — Advanced Agent Collaboration

- [ ] Multi-Agent 多智能体协作
- [ ] Agent Delegation 子任务委托
- [ ] Multi-Agent Permission Isolation
- [ ] Concurrent Agent Execution
- [ ] Agent Collaboration Benchmark

### V1.4.0 — Advanced File Versioning

- [ ] 跨任务文件版本追踪
- [ ] 文件版本分支
- [ ] 复杂版本合并策略研究
- [ ] 格式感知文件差异比较
- [ ] 跨任务依赖感知回滚
- [ ] 高级快照压缩策略

---

## 十三、核心研究方向

### RQ1 — Reliable File Execution

- [ ] 研究文件操作事务语义
- [ ] 研究预写日志与文件状态一致性
- [ ] 研究补偿事务与崩溃恢复
- [ ] 研究并发冲突与恢复正确性
- [ ] 完成可靠性对照实验

### RQ2 — Contract-Driven Agent Reliability

- [ ] 研究任务契约表达能力
- [ ] 研究确定性权限约束
- [ ] 研究独立任务验证
- [ ] 研究错误成功报告检测
- [ ] 完成任务契约消融实验

### RQ3 — Trace-to-Skill Compilation

- [ ] 研究 Agent 轨迹标准化
- [ ] 研究可复用参数提取
- [ ] 研究确定性工作流编译
- [ ] 研究技能泛化与失效判断
- [ ] 完成 Token 与延迟对照实验

### RQ4 — File Dependency & Incremental Execution

- [ ] 研究文件生成关系
- [ ] 研究文件数据血缘
- [ ] 研究依赖失效传播
- [ ] 研究增量工作流执行
- [ ] 完成增量执行对照实验

### RQ5 — Agent Filesystem Benchmark

- [ ] 构建标准任务数据集
- [ ] 构建文件安全测试集
- [ ] 构建故障注入测试集
- [ ] 构建技能泛化测试集
- [ ] 建立可复现评测规范
- [ ] 发布 FileBench 评测结果

---

## 十四、研发原则

- Local First：优先本地处理与本地数据存储。
- Security First：安全机制先于文件写入功能。
- Reliability First：可靠执行先于智能决策。
- Contract Driven：所有任务遵循明确的数据契约。
- Least Privilege：最小权限原则。
- Fail Closed：无法验证安全性时默认拒绝。
- Human in the Loop：高风险操作需要人工审核。
- Deterministic First：能够确定性执行时优先使用确定性程序。
- Test Driven：核心模块同步建设自动化测试。
- Evidence Driven：以实验结果而非主观判断证明技术优势。
- Modular Design：模块职责明确，保持单向依赖。
- Internationalization：所有新增用户界面遵循国际化规范。
- No Overengineering：不提前实现没有实际需求的抽象。
