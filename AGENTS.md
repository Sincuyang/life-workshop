# LifeWorkshop 仓库协作入口

适用于本目录及其子目录。请从本 Git 根启动。若在外层 github 工作区，先进入 `life-workshop` 并显式读取本文件。外层 Flutter 工程、实验目录和历史 HTML 不属于本应用的源码。工具不能自动加载规则时，将本文件作为任务的第一份输入。

## 开工顺序

1. 读本文件、[模型交接摘要](docs/HANDOFF.md)、[当前状态](docs/CURRENT_STATE.md) 与 [结构化项目状态](docs/project-state.json)。运行 `node scripts/context.cjs status`，核对 `git rev-parse --show-toplevel`、`git status --short --branch`、`git log -1 --oneline`。保留已有改动。新会话、上下文压缩、切换分支或接手时重新核对。
2. 按下表选最小资料集。`node scripts/context.cjs timeline bug` 只路由建议路径，`lookup <关键词...>`、`task <ID>`、`feature <ID>` 查询结构化状态；读实际源码/测试，命令输出不能代替阅读。发现记忆与源码不符时报告冲突与证据，需求和可复现行为优先。
3. 明确任务卡写在本次工作记录或任务状态中：目标、允许/禁止路径、风险模式、验收动作、依赖与回退。沿入口 → 数据/状态 → 消费者判断影响；小任务可自主合并执行，范围清楚后开始。
4. 只实现本次授权的改动。小步验证，遇新增风险缩小范围。未经明确授权不得改架构、全局视觉、数据协议或发布，不得覆盖别人改动、重置仓库或清空用户数据。工作区路径、鉴权值、真实照片/私人经历不写入公共样例。
5. 按下方收尾规则更新结构化状态、相关记忆与测试。用户只需描述产品目标/体验/问题；除非涉及产品方向、权限安全、核心取舍或无法合理推断，不让用户提供具体路径/函数等内部细节。只读任务不强行改文档。

## 自主需求处理、防重复与任务认领

- **统一事实源：** [docs/project-state.json](docs/project-state.json) 机器可读地索引功能地图（implemented/partial/defective/unimplemented）、模块导航、任务状态/模型/风险/依赖/验收/提交、当前交接与发行。说明、证据与历史留在现有 FEATURES/ARCHITECTURE/KNOWN_ISSUES/DECISIONS/HANDOFF/CHANGELOG，不在 JSON 重复长文；两边冲突时以源码、测试和 Git 为准并修正状态。
- **接需求先查重：** 用 `context.cjs lookup <关键词>`、`tasks`、`features`、`task <ID>` 检查完成、重复、认领、可复用模块。新自然语言需求用 `node scripts/context.cjs intake "<需求>"` 预览关联/拆分/风险/模型，确认新增才 `--add`（疑似重复会拒绝，确需新建才 `--force`）。不得无故重做已修复或已交付内容。
- **状态与认领：** 任务状态为 `pending_analysis`（待分析）、`pending_claim`（待认领）、`in_progress`、`blocked`、`waiting_review`、`waiting_merge`、`completed`、`paused`。认领必须走原子工具：`node scripts/context.cjs worktree <ID> <model>`（推荐，认领并创建 `.worktrees/<ID>`、`task/<ID>`），或 `claim <ID> <model> [branch]`。共享状态存于 Git common dir，由原子锁串行写入；不要手工改共享状态或抢未过期锁。模型不匹配先用 `reassign` 或选其它任务；不要用 `--override` 绕过高风险分工。
- **租约、进度与接管：** 任务认领有租约，长任务用 `heartbeat` 续租，重要节点用 `progress <ID> <model> <说明>` 记录事实与 gitHead；中断后别手改状态。租约过期后其它 Agent 可 `claim` 接管，保留原 progress；不自动调用/通知模型。暂不执行用 `release`。事件用 `message <ID> <type> <from> <内容>`，`events <ID>` 查看；已配置的 `worktree`/claim 都是同一共享任务池。
- **并行与合并：** 每个 Agent 用独立 Git worktree/任务分支，不改同一工作目录。认领工具检查依赖（必须 completed）、模型匹配、文件重叠；高耦合就顺序执行。提交审查 `transition <ID> <model> waiting_review <说明> --commit <sha>`，通过后 `waiting_merge`，合并后用 `completed` 并写入真实提交；队列与审查 Skill 为 `lw-review-merge`。集成人合并时保留别人未提交改动，不硬覆盖；状态镜像由 `sync` 同步后再提交。
- **角色：** GPT 优先架构、复杂交互、UI 和疑难决策；DeepSeek 优先常规功能、测试、批量修改、文档和普通 Bug。任务风险高/跨模块/需产品取舍而当前模型不适配时，生成结构化任务说明并标 waiting_model，不假设可调用其它模型。
- **轻量化：** 优先用 `scripts/context.cjs`/Git/现有测试提取事实；按风险验证，只有相关事实变化时更新文档，不建并行重复台账、RAG、MCP 或多智能体框架。结构化状态修改后运行 `node scripts/context.cjs check`。

## 开发模式与验证强度

- **快速：** 纯 UI/样式、低风险且局部化的交互改动，只做相关局部检查；不默认构建或跑浏览器全回归。
- **标准：** 普通业务/Bug 修复，跑相关模块测试与必要类型检查；仅当改动触及构建、运行时或用户路径时才追加相应验证。
- **严格：** 数据存储、备份恢复、同步、迁移、核心架构，执行 `npm test` 等完整回归、类型检查与受影响路径的集成验证；未受影响的检查无需机械重跑。
- 先读 CURRENT_STATE、本文件与任务相关模块，不每次重扫全项目。已通过且不受影响的检查不复跑，不每改一点就全套构建/浏览器验证。低风险相关小任务可合并；保留必要检查点，避免无意义高频提交推送。高风险的发布、数据安全、迁移、恢复和同步验证不得省略或降级。

## 按需索引

| 任务 | 事实来源 | 操作指引 |
|---|---|---|
| dev 环境与功能 | [启动](README.md) · [产品](docs/PRODUCT.md) · [能力](docs/FEATURES.md) · [架构](docs/ARCHITECTURE.md) | [开发](.agents/skills/lw-workflow/SKILL.md) |
| ui 外观 | [设计](docs/DESIGN_SYSTEM.md) · [交互](docs/INTERACTION.md) | [界面](.agents/skills/lw-ui/SKILL.md) |
| timeline 轴、卡片、定位 | 交互、架构；涉及触屏再读 mobile | [时间轴](.agents/skills/lw-timeline/SKILL.md) |
| mobile 手机、平板、桌面、安卓 | 设计、交互 | [跨平台](.agents/skills/lw-responsive/SKILL.md) |
| data 存储、备份、同步 | [数据](docs/DATA_MODEL.md) · [决策](docs/DECISIONS.md) · 架构 | 开发与回归 |
| studio 画布、素材、助手 | 能力、数据、交互 | 开发与跨平台 |
| bug 缺陷 | [已知问题](docs/KNOWN_ISSUES.md) · 能力 | [修复](.agents/skills/lw-bugfix/SKILL.md) |
| test 验证 | [测试手册](docs/TESTING.md) · 已知问题 | [回归](.agents/skills/lw-regression/SKILL.md) |
| handoff / 任务管理 / 功能定位 | [结构化状态](docs/project-state.json) · [交接摘要](docs/HANDOFF.md) · [当前状态](docs/CURRENT_STATE.md) · [变更](docs/CHANGELOG.md) · [决策](docs/DECISIONS.md) · [已知问题](docs/KNOWN_ISSUES.md) | [交接](.agents/skills/lw-handoff/SKILL.md) · `context.cjs status/task/feature/lookup/claim/release` |
| takeover 新会话/额度中断/恢复 | 结构化状态、CURRENT_STATE、Git 工作树/未提交 diff | [接管](.agents/skills/lw-takeover/SKILL.md) |
| claim 认领/锁/释放/worktree | [AGENTS](AGENTS.md)、shared state、任务 ID | [认领](.agents/skills/lw-claim/SKILL.md) |
| review 审查/合并队列/冲突 | 测试手册、决策、事件与提交 | [审查合并](.agents/skills/lw-review-merge/SKILL.md) |
| 模块化 / 多版本 APK | [架构](docs/ARCHITECTURE.md) · [待确认提案](docs/MODULARIZATION_PROPOSAL.md) · [结构化状态](docs/project-state.json) | 先确认任务 `K20` 与用户决策，不擅自移动 store/DB/同步或改签名 |

## 多模型写入边界

GPT、DeepSeek 和其他客户端遵循同一份任务卡。权限按角色与用户授权分配。默认一个集成人负责最终差异、回归和共享文档。辅助实现者只能写任务卡列出的文件，未分配写范围时仅分析。审查者报告路径、证据、风险和验证动作。切换模型不扩大权限。

并行工作必须分配互斥路径和同一基线。集成人独占 `AGENTS.md`、规则、共享状态和跨模块合同的最终合并。核心包括路由、坐标与相机、全局 CSS、store、迁移、备份、云协议、依赖锁、构建和发布配置。涉及这些区域需任务明确覆盖，不能因局部测试失败自行扩大授权。发现同文件重叠时停止该文件写入，比较基线和差异，再由集成人整合。交接用可审查的补丁或提交标识，未提交内容列明路径。

## 收尾与长期记忆

- 先复核 `git diff`、`git diff --cached` 和未跟踪文件，按测试手册跑适用检查。给出成功、失败、未运行及原因，区分模拟和实体设备。
- 行为变化改 FEATURES 与对应契约；数据变化改 DATA_MODEL；长期取舍才追加 DECISIONS；问题新增、解决或复发改 KNOWN_ISSUES。问题无变化在 CURRENT_STATE 写明即可。有效旧说明保留或标明替代依据。
- CHANGELOG 追加有意义的交付记录。CURRENT_STATE 仅保留接手所需的当前摘要、证据、遗留与下一步，历史沉到变更和问题表。中断也要留下恢复点。只读任务不强行改文档。
- 收尾用 `context.cjs progress`/`transition` 更新共享状态并提交真实提交证据，`sync` 更新 `docs/project-state.json` 镜像；保持 CURRENT_STATE 摘要一致。运行 `node scripts/context.cjs check`。它检查结构/链接/索引/状态引用，不证明业务正确。检查新文件是否被 Git 忽略，交付前说明未验证和未发布项。用户未授权发布时不自行提交、推送、部署或启用外部服务。

## 用户可用指令（Agent 自主解释，无需用户指定内部路径）

- “继续开发当前项目”：查共享状态/Git/租约，选 nextTaskIds 或适合独立任务，必要时先只读分析。
- “从任务池中选择适合你的任务”：按模型能力/风险/依赖/租约选择，先 `lookup` 再 `claim`。
- “接管上一个 Agent 未完成的工作”：按 `lw-takeover` 查看 progress/events/租约/未提交 diff，合法接管。
- “检查项目并提出下一步建议”：只读 `status`/`tasks`/audit，报告已实现、风险、下一步。
- “将这个新需求加入任务池”：`intake "<原文>"` 自动查重/拆分/风险模型建议，确认新需求才 `--add`。
