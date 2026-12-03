# FileFlow AI Development Roadmap — Priority-first Edition

> Git for AI File Operations · Reliable File Agent Harness & Automation Platform
>
> 面向本地文件任务的可验证、可追溯、可恢复、可复用的 Agent 可靠执行引擎与智能自动化平台。

**当前状态：Sprint 03.1 — SQLite & Workspace Persistence（下一项必须完成的任务）**

本文依据原 roadmap.md 重排，保留原 Sprint 编号用于 Issue、分支、提交记录和历史追踪；编号不再代表执行顺序。原计划共 764 项复选框、88 项标记完成，状态按原文保留，不等同于本次源码或实机验收。原版本发布标记也保留，按本版发布门槛解释，不应机械地按原版本编号发布。新增建议使用普通文字或表格，不混入原完成度统计。

## 1. 优先级与发布路线

| 顺序 | 优先级 | 阶段 / 目标 | 原 Sprint（主要） |
|---|---|---|---|
| 1 | P0 | 03.1 持久化 → 工作空间验收 | 03.1、03、02 |
| 2 | P0 | 最小 FileBench、路径安全、只读扫描、内容哈希 | 09、35、04、05、06 |
| 3 | P0 | 任务契约、策略、ChangeSet、预演与审批 | 10、11、12、07 |
| 4 | P0 | 持久化预写日志、安全执行、验证、回滚 | 08、14、07、15、16、17 |
| 5 | P0 | CLI/MCP/Codex 最小集成、对照实验、首个公开版本 | 32、33、36、37、40、42、43 |
| 6 | P1 | 快照及版本增强、文件事件、工作流与技能复用 | 13、25–28、09 |
| 7 | P1 | 数据血缘与依赖增量执行 | 29–31 |
| 8 | P2 | 智能检索、独立 Agent Harness（需求驱动） | 18–24 |
| 9 | P2/P3 | 扩展、性能、体验及正式发布完善 | 34–43 |

- **P0**：必须验证的核心价值；先做薄而完整的端到端闭环。每个阶段只实现支持当前场景所需的能力，后置增强不阻塞最小版。
- **P1**：已有用户或实际使用需求后，增强自动化和文件版本能力。
- **P2**：明确需求、实验或目标岗位需要时才投入。
- **P3**：长期可选研究，不作为 2027 年秋招前的发布承诺。

产品原则：让 Codex 等外部 Agent 负责目标理解与规划，FileFlow 负责受控执行、独立验证和恢复；Desktop 是审核与管理界面，CLI/MCP 是集成入口。不要重复造一个通用 Agent，也不以功能数量或 Star 数代替真实用户验证。

技术栈保持现有 Electron + React + TypeScript + pnpm Workspace + Zod + Zustand + Ant Design + Vitest；SQLite 在 03.1 选型，暂不引入额外 Python 后端、Redis、Docker、云服务器或 Jetson。Windows 11 为第一目标平台。

### 建议发布节奏（新门槛，非完成承诺）

| 发布里程碑 | 必要成果 | 不作为阻塞项 |
|---|---|---|
| V0.1.0 内部/测试版 | 持久化、路径安全、最小安全执行、操作日志、验证与恢复；合成数据可复现 | 完整文件管理器、RAG、插件 |
| V0.2.0 首个面向外部用户的 Preview | Codex/MCP/CLI 接入、变更审核、恢复演示、至少一组公平对照实验、可安装包及文档 | 自研 Agent Harness、完整技能学习 |
| V0.3.0 自动化版 | 文件事件、参数化工作流、复用与验证 | 自动推断任意操作、全功能工作流编辑器 |
| V0.4.0 依赖增强版 | 显式文件血缘、失效传播、局部重新执行 | 自动发现所有隐藏依赖 |
| V1.0.0 稳定版 | 支持范围明确、可靠性验收、安全审查、可复现安装与真实反馈 | P2/P3 全部完成 |

原 V0.3–V0.9 的功能包进入下文 P1/P2/P3 队列，不再构成强制串行发布顺序。

---

## 2. P0-A — 先完成持久化与现有基础验收

**现在只开发 Sprint 03.1，不并行启动 Agent、文件搜索或自动化。**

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

#### 03.1 推荐实施顺序

1. SQLite 选型：先做 Electron 开发环境和生产打包的最小读写验证；对比 Electron 实际内置 Node 所支持的 SQLite API 与第三方原生驱动，记录 ADR，再决定。若使用原生模块，验收 ABI、重建及打包兼容性。
2. 在 Electron Main / 受信任的 Core 服务中管理连接，数据库位于应用用户数据目录（例如 `app.getPath('userData')` 下），不暴露给 Renderer，也不将真实数据库提交 Git。
3. 实现迁移与事务：首次创建、重复启动、旧 schema 升级、失败回滚；确定 `workspaces`、`settings` 的字段与约束。不要提前创建未来任务、技能和向量索引的全部表。
4. Workspace Repository：持久化稳定 UUID、目录路径、显示名称、最近使用时间等；区分逻辑 Workspace ID 与当前目录物理身份。最近列表及移除记录不删除磁盘目录。
5. Settings Repository：处理已有 JSON 语言/主题设置；建议设计一次性、可重试的迁移并保留旧配置备份，避免 JSON 和 SQLite 双写形成两个事实来源。是否立即切换由选型 ADR 决定；原任务仍需验收。
6. 启动恢复：恢复历史记录，但不自动恢复会话读写权限；目录不存在、被替换、变为联接点或权限变化时标记不可用，重新定位后再次授权。保留现有 IPC 校验与 i18n。
7. 集成测试与 Windows 生产构建：模拟重启、事务异常、数据库锁定、失效目录、授权撤销及资源关闭。

**建议最小数据模型（设计草案，按实际代码调整）：** `workspaces(id, root_path, display_name, created_at, last_opened_at)`；`settings(key, value_json, updated_at)`；schema migration 记录单独管理。目录身份信息的获取与安全判断在 Path Guard 阶段强化，数据库中记录不作为授权凭证。

**验收门槛：** 新建工作空间 → 关闭程序 → 重启 → 最近列表可见、ID 稳定 → 明确重新授权后打开；失效目录不被扫描；移除历史不修改源文件；语言主题无回归；迁移失败不损坏既有设置；开发及生产构建均能正常使用 SQLite。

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

### Sprint 02 — IPC Infrastructure（剩余生产构建验收）

- [ ] 生产构建最终验收

**验收门槛（新增建议，不代表已完成）：** 完成 03.1 后补验收 03，确认 Workspace/IPC/权限生命周期一致；原计划累计 40 个测试是过程目标，关键路径测试全部通过才是实际门槛。

---

## 3. P0-B — 只读基础、安全边界与持续评测

本阶段只操作合成或复制的测试目录。FileBench 从这里启动，不等到项目末尾；路径安全未验收前不开放真实文件写入。

### Sprint 09 — Basic Workflow & FileBench（最小评测先行）

- [ ] FileBench 评测目录初始化
- [ ] Benchmark Runner 基础评测运行器
- [ ] Synthetic Dataset 合成测试数据
- [ ] Security Benchmark 安全评测
- [ ] Filesystem Benchmark 文件操作评测

### Sprint 35 — Benchmark Infrastructure（评测最小设施）

- [ ] FileBench 独立评测模块
- [ ] Benchmark Scenario Schema
- [ ] Dataset Generator 数据集生成器
- [ ] Ground Truth 标准结果定义
- [ ] Environment Reset 环境重置
- [ ] Benchmark Runner
- [ ] Fault Injection Runner
- [ ] Metrics Collector 指标采集
- [ ] Random Seed 随机种子管理
- [ ] Reproducible Experiments 可复现实验

### Sprint 04 — Security & Path Guard

- [ ] Security Threat Model 安全威胁模型
- [ ] Path Normalization 路径规范化
- [ ] Canonical Path 真实路径解析
- [ ] Workspace Authorization 工作空间授权校验
- [ ] Path Boundary 目录边界判断
- [ ] Path Traversal 路径遍历攻击防护
- [ ] Symbolic Link 符号链接检测
- [ ] Windows Junction 检测
- [ ] Hard Link 风险检测
- [ ] Windows UNC / Device Path 限制
- [ ] Windows 特殊路径及文件名处理
- [ ] Alternate Data Stream 风险防护
- [ ] Workspace Root Identity 根目录身份校验
- [ ] TOCTOU 竞争条件风险缓解
- [ ] Read / Write 权限模型
- [ ] Fail Closed 默认拒绝策略
- [ ] Permission Revocation 授权撤销
- [ ] Security Error 安全异常处理
- [ ] Path Guard 安全测试集
- [ ] Windows 文件系统边界测试

**验收门槛（新增建议，不代表已完成）：** 明确支持 Windows 本地普通目录和普通文件；针对越界、重解析点、硬链接、ADS、设备路径、授权撤销和目录身份变化测试。无法可靠处理的对象默认拒绝；明确路径校验不能单独消除 TOCTOU。

### Sprint 05 — File Discovery Engine（最小扫描与 API）

- [ ] File Scanner 异步文件扫描器
- [ ] Directory Scanner 目录扫描器
- [ ] Recursive Scan 递归扫描
- [ ] File Metadata 文件元数据
- [ ] File Type 文件类型识别
- [ ] File Identity 文件身份标识
- [ ] File List 文件列表
- [ ] 文件名称搜索
- [ ] 隐藏文件过滤
- [ ] 文件扫描进度
- [ ] 文件扫描取消
- [ ] 分批扫描与并发控制
- [ ] 文件元数据 IPC
- [ ] 1,000 / 10,000 文件性能测试

### Sprint 06 — Hash & Duplicate Engine（执行与验证需要的哈希基础）

- [ ] SHA-256 内容哈希
- [ ] Streaming Hash 流式哈希计算
- [ ] File Fingerprint 文件指纹
- [ ] 哈希失效检测
- [ ] 文件完整性测试

**验收门槛（新增建议，不代表已完成）：** 扫描可取消、有边界、返回结构化相对路径及身份信息；SHA-256 支持流式读取，文件在读取过程中变化时不使用过时结果。建立 1,000 / 10,000 文件测试基线，不预填性能数据。

---

## 4. P0-C — 任务契约、ChangeSet 与执行前审批

第一条端到端场景：用户授权测试目录，Agent 提交批量复制/同卷移动/重命名计划；FileFlow 预演、审核、执行、验证并可恢复。第一版不支持任意 Shell、永久删除、覆盖已有文件、跨卷移动或直接修改原始文件内容。输出写入新文件；必要时先暂存。

### Sprint 10 — Task Contract（最小任务契约）

- [ ] Task Contract Schema
- [ ] Task Contract Validator
- [ ] Task Input 输入约束
- [ ] Task Output 输出约束
- [ ] Operation Constraints 操作约束
- [ ] Allowed Roots 授权目录约束
- [ ] Source Preservation 原始文件保护
- [ ] Failure Strategy 失败处理策略
- [ ] Contract Version 契约版本管理
- [ ] Contract Review 契约审核界面
- [ ] Contract Testing 契约测试

### Sprint 11 — Policy Engine（执行前强制策略）

- [ ] Policy Schema 策略协议
- [ ] Permission Policy 权限策略
- [ ] Operation Policy 操作策略
- [ ] Policy Decision 策略决策
- [ ] Policy Enforcement 策略强制执行
- [ ] Approval Manager 审批管理
- [ ] Approval Binding 审批与计划版本绑定
- [ ] Approval Expiration 审批失效机制
- [ ] Policy Audit 策略审计
- [ ] Policy Benchmark 策略评测

### Sprint 07 — Safe File Operations（先设计预演、审批和安全前置条件）

- [ ] File Operation Schema 文件操作协议
- [ ] Conflict Detector 冲突检测
- [ ] 默认禁止覆盖已有文件
- [ ] 默认禁止永久删除
- [ ] Operation Plan 操作计划
- [ ] Dry Run 执行预览
- [ ] User Approval 用户确认
- [ ] Precondition Check 执行前检查

### Sprint 12 — ChangeSet & File Versioning（变更计划与审核）

- [ ] ChangeSet Schema
- [ ] ChangeSet Manager
- [ ] Change Planner 变更规划器
- [ ] Change Review 文件变更审核
- [ ] File Addition 新增文件记录
- [ ] File Movement 文件移动记录
- [ ] File Rename 文件重命名记录
- [ ] Before / After 文件状态记录
- [ ] Change Diff 变更差异比较
- [ ] Change Center 变更中心页面

**验收门槛（新增建议，不代表已完成）：** 审批绑定不可变的计划版本或摘要、授权根和源文件状态。变更后必须重新审批；Zod 校验只解决数据结构问题，执行时仍须重新验证权限、路径、身份和冲突。预演本身不写用户目录。

---

## 5. P0-D — 持久化执行、独立验证与恢复

本阶段按先日志、再执行、再验证、再恢复的顺序。SQLite 事务只能保护数据库，不能令一批文件系统修改自动获得 ACID 原子性；通过持久化意图、状态协调和补偿恢复提供限定范围的可靠性。

### Sprint 08 — Operation Journal & Basic Recovery（先建立持久化 Journal）

- [ ] Operation Journal 操作日志
- [ ] Task Repository 任务记录存储
- [ ] Operation Repository 操作记录存储
- [ ] Task State 基础任务状态
- [ ] Operation Status 操作状态记录
- [ ] 基础预写日志
- [ ] 操作前后文件状态记录
- [ ] 文件哈希完整性校验

### Sprint 14 — Reliable Task Executor（可靠执行主链）

- [ ] Task State Machine 任务状态机
- [ ] Task Planner 任务规划
- [ ] Operation Executor 操作执行器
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

### Sprint 07 — Safe File Operations（受控写入与执行后检查）

- [ ] File Copy 安全复制
- [ ] File Move 同卷安全移动
- [ ] File Rename 安全重命名
- [ ] Directory Create 目录创建
- [ ] Batch Operations 批量操作
- [ ] Postcondition Check 执行后检查
- [ ] Operation Progress 操作进度
- [ ] Operation Cancellation 安全取消
- [ ] Operation Result 操作结果
- [ ] 文件操作安全测试

### Sprint 15 — Independent Task Verifier（独立任务验证）

- [ ] Verifier Registry 验证器注册表
- [ ] Required Outputs Verification 输出验证
- [ ] Source Integrity Verification 原始文件完整性
- [ ] File Hash Verification 文件哈希验证
- [ ] Contract Constraint Verification 契约验证
- [ ] Unauthorized Mutation Detection 非授权修改检测
- [ ] File Count Verification 文件数量验证
- [ ] Verification Report 验证报告
- [ ] False Success Detection 错误成功检测
- [ ] Verification Benchmark 验证器评测

### Sprint 12 — ChangeSet & File Versioning（提交与历史）

- [ ] ChangeSet Commit 任务变更提交
- [ ] ChangeSet History 变更历史

### Sprint 08 — Operation Journal & Basic Recovery（撤销与基础恢复）

- [ ] Undo 受支持操作撤销
- [ ] Undo Conflict 撤销冲突检测
- [ ] Interrupted Task 中断任务识别
- [ ] 基础异常恢复机制
- [ ] History 操作历史页面
- [ ] Task Detail 任务详情页面
- [ ] 文件操作日志测试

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

### Sprint 17 — Reliability Benchmark（故障注入与可靠性报告）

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

### Sprint 09 — Basic Workflow & FileBench（内部测试版验收）

- [ ] Performance Benchmark 性能评测
- [ ] 自动化测试与集成测试
- [ ] Electron E2E 测试
- [ ] V0.1.0 Release

**验收门槛（新增建议，不代表已完成）：** 执行前持久化操作意图，执行后验证事实再提交状态；每个关键步骤注入崩溃，重启时协调日志与磁盘实际状态；支持的操作能安全撤销或明确进入人工干预状态，绝不盲目覆盖外部修改。对新建文件撤销前校验身份与内容，对移动/重命名撤销前检查原位置冲突。只有验证器通过才标记成功。

**V0.1.0 门槛：** 至少完成一次批量文件操作的计划 → 审批 → 执行 → 验证 → 撤销闭环，并录制一次进程崩溃后的恢复演示。高级快照、全文检索、完整重复文件管理不阻塞此里程碑。仅在已测试范围内使用，不宣称任意文件操作都可回滚。

---

## 6. P0-E — 提前 CLI、MCP、Codex 集成与首次公开发布

不等待独立 Agent Harness 或完整 RAG。先让一个现成 Agent 调用 FileFlow，验证为什么用户不直接用 Codex 操作文件。

### Sprint 32 — CLI & SDK（最小 Headless CLI）

- [ ] FileFlow CLI
- [ ] CLI Argument Parser
- [ ] CLI Workspace Commands
- [ ] CLI Task Commands
- [ ] CLI Recovery Commands
- [ ] CLI JSON Output
- [ ] Headless Runtime 无界面运行时
- [ ] CLI / SDK Integration Testing

### Sprint 33 — MCP Integration（最小外部 Agent 集成）

- [ ] MCP Server
- [ ] MCP Tool Registration
- [ ] MCP Transport
- [ ] MCP Tool Schemas
- [ ] External Agent Authorization
- [ ] External Agent Task Contract
- [ ] External Agent ChangeSet
- [ ] External Agent Reliable Execution
- [ ] External Agent Verification
- [ ] MCP Audit Logging
- [ ] MCP Security Testing
- [ ] Codex Integration

#### 建议的最小 MCP 工具（接口草案）

| Tool | 责任 |
|---|---|
| `list_files` | 只读访问已授权工作空间 |
| `propose_changeset` | 提交符合契约的结构化计划，不修改用户文件 |
| `get_task_status` | 查询审批与执行状态 |
| `get_verification_report` | 读取独立验证和执行凭证 |
| `request_rollback` | 发起撤销请求，仍需通过权限与冲突检查 |

审批与执行在受信任的应用端完成，MCP 客户端不能自己签发审批；CLI/MCP/Desktop 共享同一执行器和持久化状态，不能各自维护一套日志。定义进程间数据库/写操作所有权，避免多实例并发修改。

**隔离要求：** 仅仅配置 MCP 不会阻止 Codex 通过其他工具直接写文件。第一版至少在独立测试目录或受限暂存工作空间运行实验，并公开说明保证范围。若要宣称整个 Agent 任务受保护，必须另行验证操作系统权限/沙箱能约束旁路写入；未达成时，只承诺经 FileFlow 执行的操作，不宣称全局防护。

### Sprint 35 — Benchmark Infrastructure（对照实验配置及导出）

- [ ] Baseline Adapter
- [ ] Experiment Configuration
- [ ] JSON / CSV 评测结果导出

### Sprint 36 — Baseline & Comparative Experiments（首轮对照实验）

- [ ] 普通 Node.js 文件脚本对照组
- [ ] Python 文件自动化脚本对照组
- [ ] LLM + Filesystem Tools 对照组
- [ ] Filesystem MCP 对照组
- [ ] 通用 Agent 对照组
- [ ] FileFlow Reliable Execution 实验组
- [ ] FileFlow Task Contract 实验组
- [ ] 控制变量实验
- [ ] 多轮重复实验

### Sprint 37 — Research Metrics（核心度量）

- [ ] Task Success Rate 任务成功率
- [ ] Unauthorized Mutation Rate 非授权修改率
- [ ] Contract Violation Rate 契约违反率
- [ ] Source Integrity 原始文件完整性
- [ ] Recovery Success Rate 恢复成功率
- [ ] False Success Rate 错误成功报告率
- [ ] Idempotency Rate 幂等性
- [ ] Token Consumption 模型 Token 消耗
- [ ] Execution Latency 执行延迟
- [ ] Recovery Latency 恢复延迟
- [ ] Human Intervention 人工干预次数
- [ ] Initial Configuration Time 首次配置时间
- [ ] CPU / Memory / Disk Usage 资源消耗

#### 首轮 FileBench 实验协议（新增建议）

- 对照组：Codex 原生、Codex + 普通脚本、Codex + Filesystem MCP、Codex + FileFlow。记录相同的模型、输入目录、任务、权限、故障条件、工具可用性及版本；另设纯规则脚本基线，不能故意削弱对照组。
- 场景：正常批量操作、目标文件冲突、进程中断、文件占用、磁盘空间不足、外部并发修改、越权请求、重复任务。故障注入只在隔离目录/受控环境执行。
- 指标：实际任务成功率、原文件完整性、未授权变更、错误成功率、恢复成功率、人工干预次数、延迟与成本；区分首次配置与后续执行。
- 目标而非实测结果：测试集中未授权写入为 0；支持范围内恢复实验均成功或进入预定义的安全人工处理状态；不可恢复案例必须如实报告，不计为恢复成功。保存种子、数据、版本和原始结果。
- 产品验证：找至少 5 位愿意试用的用户作为早期目标，记录他们是否愿意安装、是否再次使用以及相对现有脚本/Codex 的实际收益；不能据此直接推断市场规模或 Star 数。

### Sprint 40 — Engineering & Security Hardening（首次发布前必须做的基础加固）

- [ ] 完整 Threat Model 安全威胁模型
- [ ] IPC Security Review
- [ ] Filesystem Security Review
- [ ] Dependency Security Audit
- [ ] 敏感信息与日志脱敏
- [ ] Database Backup 数据库备份
- [ ] Database Recovery 数据库恢复
- [ ] 数据库迁移兼容性测试
- [ ] 应用异常处理完善
- [ ] CI 自动化构建
- [ ] CI 自动化测试
- [ ] GitHub Actions

### Sprint 42 — Documentation & Delivery（首发文档与演示）

- [ ] 项目命名及商标冲突检查
- [ ] 开源许可证选择
- [ ] README.md 英文文档
- [ ] README.zh-CN.md 中文文档
- [ ] SECURITY.md
- [ ] CHANGELOG.md
- [ ] 用户使用手册
- [ ] 系统架构文档
- [ ] MCP Integration Guide
- [ ] Benchmark Documentation
- [ ] Architecture Decision Records
- [ ] 项目演示视频

### Sprint 09 — Basic Workflow & FileBench（安装包与开发文档）

- [ ] Windows 安装包构建
- [ ] README 与开发文档

### Sprint 43 — Final Release（首发交付核验）

- [ ] 完整单元测试
- [ ] 完整集成测试
- [ ] 完整 Electron E2E 测试
- [ ] 完整安全测试
- [ ] 完整故障恢复测试
- [ ] Windows 11 兼容性测试
- [ ] Windows 安装包
- [ ] 应用签名与发布策略
- [ ] CLI 发布包
- [ ] MCP Server 发布包
- [ ] GitHub Release

### Sprint 17 — Reliability Benchmark（首个公开 Preview 的可靠性发布）

- [ ] V0.2.0 Release

**验收门槛（新增建议，不代表已完成）：** 外部 Agent 能完成一条真实的受控任务，用户能查看变更、验证报告和撤销结果；对照实验可复现，安装和接入步骤有说明，许可证与安全边界明确。应用签名/Windows SmartScreen 提示按实际情况披露。首次 GitHub Release 不等待所有远期模块。

**方向决策门：** 若对照实验和试用没有显示可靠性、配置维护成本或使用体验方面的可感知优势，优先修正产品切入点，不继续堆积 P1/P2 功能。

---

## 7. P1-A — 文件管理补齐、快照及内容版本增强

只有在核心闭环已经可用后扩展。对文件内容的修改、覆盖或更复杂的撤销能力必须先有完整快照、配额与恢复验证，不能直接沿用只支持复制/移动的承诺。

### Sprint 05 — File Discovery Engine（完整浏览体验）

- [ ] Directory Tree 目录树
- [ ] Breadcrumb 路径导航
- [ ] 文件类型筛选
- [ ] 文件大小与时间排序
- [ ] 大目录虚拟列表
- [ ] 工作台真实文件统计
- [ ] 文件浏览器 UI

### Sprint 06 — Hash & Duplicate Engine（重复文件管理）

- [ ] Hash Cache 哈希缓存
- [ ] 文件大小预筛选
- [ ] Duplicate Detector 重复文件检测
- [ ] Duplicate Group 重复文件分组
- [ ] 重复文件大小统计
- [ ] 重复文件检测进度
- [ ] 检测取消与异常处理
- [ ] 重复文件结果页面
- [ ] 重复文件安全整理计划
- [ ] 大文件哈希性能测试

### Sprint 08 — Operation Journal & Basic Recovery（日志增强）

- [ ] 结构化日志 Pino

### Sprint 10 — Task Contract（契约增强）

- [ ] Task Contract Compiler
- [ ] Resource Budget 资源预算

### Sprint 11 — Policy Engine（策略增强）

- [ ] Policy Registry 策略注册表
- [ ] Resource Policy 资源策略
- [ ] Risk Classification 风险等级划分

### Sprint 14 — Reliable Task Executor（调度增强）

- [ ] Execution Queue 执行队列

### Sprint 15 — Independent Task Verifier（引用验证）

- [ ] Reference Verification 显式引用完整性验证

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

### Sprint 12 — ChangeSet & File Versioning（内容差异与版本增强）

- [ ] File Modification 文件修改记录
- [ ] Text Diff 文本差异比较
- [ ] CSV Diff 表格差异比较
- [ ] File Version 文件版本记录

**验收门槛（新增建议，不代表已完成）：** 快照恢复通过内容哈希验证；配额不足时拒绝写入；保留策略不会清除仍需要用于恢复的快照。新增内容修改操作必须重新经过安全及恢复评测。

---

## 8. P1-B — 文件自动化与技能复用

从可验证的手动顺序工作流开始，再加入文件事件、DAG 和技能学习。不必先实现完整 Agent Harness，可从外部 Agent 提交的受控执行轨迹生成技能。

### Sprint 09 — Basic Workflow & FileBench（基础工作流及文件监听）

- [ ] JSON Workflow Schema 基础工作流协议
- [ ] 基础顺序工作流执行
- [ ] 手动工作流触发
- [ ] Chokidar 文件变化监听
- [ ] 文件事件去重与防抖
- [ ] 基础自动化规则管理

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

### Sprint 36 — Baseline & Comparative Experiments（工作流与技能复用对照）

- [ ] 固定规则工作流对照组
- [ ] FileFlow Skill Replay 实验组

### Sprint 37 — Research Metrics（技能泛化与维护成本）

- [ ] Skill Replay Success Rate 技能重放成功率
- [ ] Skill Generalization Rate 技能泛化成功率
- [ ] Workflow Maintenance Cost 工作流维护成本

**验收门槛（新增建议，不代表已完成）：** 首次批准的工作流在新输入上通过适用条件和输出验证；无模型节点的已验证工作流可无模型执行。文件写入完成后才触发，去重、防抖、幂等并防止自身输出形成循环。技能失效或权限变化时停止并请求确认。

---

## 9. P1-C — 文件血缘与增量执行

第二个长期使用场景：原始 CSV 更新后，识别过时图表和报告，仅重新执行受影响节点。先追踪显式声明或通过受控工作流实际观察到的输入输出，不承诺自动发现所有隐藏依赖。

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

### Sprint 36 — Baseline & Comparative Experiments（增量执行及消融实验）

- [ ] FileFlow Incremental Execution 实验组
- [ ] Ablation Study 消融实验

### Sprint 32 — CLI & SDK（工作流 CLI 与 SDK）

- [ ] CLI File Search Commands
- [ ] CLI Workflow Commands
- [ ] TypeScript Runtime SDK
- [ ] SDK API Documentation

**验收门槛（新增建议，不代表已完成）：** 给定确定的依赖 DAG 和输入哈希变化，可识别过时产物，局部执行后与全量重算结果对比；未知依赖标记为未知，不伪造血缘。

---

## 10. P2 — 按需求引入智能检索与独立 Agent

### 10.1 智能文件检索

优先 TXT/Markdown、CSV、PDF 以及关键词搜索；确有语义检索需求后再引入本地 Embedding、向量索引、Reranker。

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

### 10.2 独立 Agent Harness（可选）

只有真实用户需要不依赖 Codex/其他 Agent 的对话入口，或者秋招目标需要展示 Harness 核心机制时，才进入本阶段。保持所有工具经统一执行器和策略层，不复制安全逻辑。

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

### Sprint 33 — MCP Integration（外部生态增强）

- [ ] MCP Resources
- [ ] MCP Client Integration
- [ ] 其他 MCP-compatible Agent 集成

### Sprint 40 — Engineering & Security Hardening（独立 Agent 安全与密钥管理）

- [ ] Agent Security Review
- [ ] API Key 安全管理验收

**验收门槛（新增建议，不代表已完成）：** 模型可替换、结构化参数严格校验；文档内容作为不可信数据而非指令；Agent 无法自行扩权或绕过已验证的执行路径。Jetson Orin Nano 8GB 可作为后续可选模型推理节点，不是 FileFlow 的必需设备。

---

## 11. P2/P3 — 按实测瓶颈完善、稳定版发布及长期扩展

### 11.1 研究评测与报告

评测贯穿 P0/P1；此处是完整研究报告、可复现数据集与可选论文的收尾，不是开始写测试的时间。

### Sprint 35 — Benchmark Infrastructure（完整评测设施）

- [ ] Dataset Registry 数据集管理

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

### 11.2 性能与产品体验（按真实瓶颈排序）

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

### 11.3 稳定发布（只要求支持范围内的功能达标）

### Sprint 40 — Engineering & Security Hardening（Release Candidate）

- [ ] Release Candidate

### Sprint 42 — Documentation & Delivery（开发者与长期维护文档）

- [ ] CONTRIBUTING.md
- [ ] 开发者文档
- [ ] API Reference
- [ ] Skill Development Guide
- [ ] 项目官方网站（可选）

### Sprint 43 — Final Release（完整评测及稳定版发布）

- [ ] 完整 Benchmark 实验
- [ ] Windows Portable 便携版（可选）
- [ ] V1.0.0 正式发布

**验收门槛（新增建议，不代表已完成）：** 已声明支持的范围有完整测试、安全审查、恢复说明和 Windows 安装验证；未实现的功能清楚标注，真实用户数据不会出现在仓库、日志或示例。未完成的 P2/P3 可选功能不阻塞 V1.0。

### 11.4 插件系统（P3，可选，不阻塞稳定版）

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

### Sprint 40 — Engineering & Security Hardening（插件安全审查）

- [ ] Plugin Security Review

---

## 12. 已有成果归档（原计划状态保留）

以下已完成项不重新启动；若后续发生回归，单独建立修复任务。Sprint 03 的基础完成项随该 Sprint 的验收保留在 P0-A；原 02 尚未完成的生产构建验收也已经移至 P0-A。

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

### Sprint 02 — IPC Infrastructure（原完成项）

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

### Sprint 03.2 — Internationalization (i18n)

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

## 13. P3 — V1.0.0 之后的长期研究方向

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

## 14. 核心研究方向（与各阶段同步推进）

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

## 15. 研发原则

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

---

## 16. 近期执行看板与停止条件

| 顺序 | 下一次实际开发任务 | 完成依据 |
|---|---|---|
| Now | 03.1 SQLite 选型及生产打包 PoC | ADR、最小读写及生产构建结果 |
| Next | 03.1 Database Manager / Migration / Repository | 迁移和事务测试通过 |
| Next | 03.1 重启恢复、Settings 迁移及授权重新确认 | Windows 实机与测试结果 |
| Then | 03 / 02 剩余验收 | 工作空间及 IPC 无回归 |
| Then | P0-B → P0-C → P0-D → P0-E | 每个阶段通过上文验收门槛 |

每个任务完成时：更新原复选框、提交代码和测试、记录运行证据；每个阶段结束时录制最小场景并更新 README。没有运行证据的任务不能标记完成。优先保证一条完整的可靠文件操作链路，而不是提前创建所有模块或空页面。

**原任务保留说明：** 所有 764 条原复选框按优先级重新分配，88 个 `[x]` 状态未变更。发布标记沿用旧文字以方便追踪；发布版本和是否实施可选模块以第 1 节的新版门槛为准。此路线图未检查实际仓库源码、Electron 版本、SQLite 驱动或 Windows 运行结果，相关技术选型与验收仍需在开发中落实。
