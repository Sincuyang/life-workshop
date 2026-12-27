# LifeWorkshop 仓库协作入口

适用于本目录及其子目录。请从本 Git 根启动。若在外层 github 工作区，先进入 `life-workshop` 并显式读取本文件。外层 Flutter 工程、实验目录和历史 HTML 不属于本应用的源码。工具不能自动加载规则时，将本文件作为任务的第一份输入。

## 多会话入口

先读 [并行开发操作规范](docs/PARALLEL_DEVELOPMENT.md)。默认由 Codex 主控承担查重、分配、验证和交接。用户同时交付多个独立开发需求时，请用独立子 Agent 并行完成可拆分部分。写任务每人各自在集成根运行 `node scripts/context.cjs board`、`plan`、`start`，再进入各自工作树。禁止多会话共写一个目录。公共路径及集成按规范串行。单一小需求不必多开实现者，交付前由另一会话独立审查。只读任务无需认领。

## 开工顺序

1. 先按 [AI 开发工作流](docs/AI_WORKFLOW.md) 取得最小充分上下文：读本文件、[当前状态](docs/CURRENT_STATE.md) 与 [结构化项目状态](docs/project-state.json)，按需读 [模型交接摘要](docs/HANDOFF.md)；运行 `node scripts/context.cjs status`，核对 `git rev-parse --show-toplevel`、`git status --short --branch`、`git log -1 --oneline`。保留已有改动。不要每次重新扫描整个项目；只展开当前任务相关文档、代码和测试。新会话、上下文压缩、切换分支或接手时重新核对。
2. 按下表选最小资料集。`node scripts/context.cjs timeline bug` 只路由建议路径，`lookup <关键词...>`、`task <ID>`、`feature <ID>` 查询结构化状态；读实际源码/测试，命令输出不能代替阅读。发现记忆与源码不符时报告冲突与证据，需求和可复现行为优先。
3. 明确任务卡写在本次工作记录或任务状态中：目标、允许/禁止路径、风险模式、验收动作、依赖与回退。沿入口 → 数据/状态 → 消费者判断影响；小任务可自主合并执行，范围清楚后开始。
4. 只实现本次授权的改动。小步验证，遇新增风险缩小范围。未经明确授权不得改架构、全局视觉、数据协议或发布，不得覆盖别人改动、重置仓库或清空用户数据。工作区路径、鉴权值、真实照片/私人经历不写入公共样例。
5. 按下方收尾规则更新结构化状态、相关记忆与测试。用户只需描述产品目标/体验/问题；除非涉及产品方向、权限安全、核心取舍或无法合理推断，不让用户提供具体路径/函数等内部细节。只读任务不强行改文档。

### AI 开发流程的强制引用

- **所有 AI Agent 的开发任务必须遵循 [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md)**：接到任务先明确目标、模块、允许/可能修改范围、相关依赖、公共/数据/状态风险、历史问题与起始 Level；先读状态与相关材料，不重新扫描整个项目。
- 工作流程以 **AI_WORKFLOW.md 为唯一规范**；测试分类、失败 A/B/C/D、实际命令、验收与 CI 报告以 **[docs/TESTING.md](docs/TESTING.md) 为执行和验收规范**；当前事实摘要看 **[docs/CURRENT_STATE.md](docs/CURRENT_STATE.md)**。三份文件互相引用，不在各 Agent 自定规则里复制或改写标准。
- 测试级别按实际影响：局部 Level 1 → 关联 Level 2 → 核心公共/数据/全局/基础设施/发布或系统性风险 Level 3 完整回归。可为省成本选最小必要验证，**不能为省 Token 跳过必要测试，也不能为形式完整无差别全套重跑**；升级范围/失败处理/交接模板见 AI_WORKFLOW 与 TESTING。
- 发现与本文或 TESTING 冲突的旧说法，保留历史上下文但不得据此降低要求；先报告冲突并按当前实际代码/测试和更严格规则处理。其他既有任务池、收尾、权限约束继续适用。

## 自主需求处理、防重复与任务认领

- **统一事实源：** [docs/project-state.json](docs/project-state.json) 机器可读地索引功能地图（implemented/partial/defective/unimplemented）、模块导航、任务状态/模型/风险/依赖/验收/提交、当前交接与发行。说明、证据与历史留在现有 FEATURES/ARCHITECTURE/KNOWN_ISSUES/DECISIONS/HANDOFF/CHANGELOG，不在 JSON 重复长文；两边冲突时以源码、测试和 Git 为准并修正状态。
- **接需求先查重：** 用 `context.cjs lookup <关键词>`、`tasks`、`features`、`task <ID>` 检查完成、重复、认领、可复用模块。新自然语言需求用 `node scripts/context.cjs intake "<需求>"` 预览关联/拆分/风险/模型，确认新增才 `--add`（疑似重复会拒绝，确需新建才 `--force`）。不得无故重做已修复或已交付内容。
- **状态与认领：** 任务状态为 `pending_analysis`（待分析）、`pending_claim`（待认领）、`in_progress`、`blocked`、`waiting_review`、`waiting_merge`、`completed`、`paused`。认领必须走原子工具 start 或 worktree，外部已有同基线 task 分支才用 claim。共享状态存于 Git common dir，由原子锁串行写入；不要手工改共享状态或抢未过期锁。模型不匹配先用 `reassign` 或选其它任务；不要用 `--override` 绕过高风险分工。
- **租约、进度与接管：** 任务认领有租约，长任务用 `heartbeat` 续租，重要节点用 `progress <ID> <model> <说明>` 记录事实与 gitHead；中断后别手改状态。租约过期后其它 Agent 核对原工作树后可用 resume 接管，保留原 progress；不自动调用/通知模型。暂不执行用 `release`。事件用 `message <ID> <type> <from> <内容>`，`events <ID>` 查看；已配置的 `worktree`/claim 都是同一共享任务池。
- **并行与合并：** 每个 Agent 用独立 Git worktree/任务分支，不改同一工作目录。认领工具检查依赖（必须 completed）、模型匹配、文件重叠；高耦合就顺序执行。提交审查 `transition <ID> <model> waiting_review <说明> --commit <sha>`，通过后 `waiting_merge`，集成人用 integrate 合入并验收后用 `completed` 并写入真实提交；队列与审查 Skill 为 `lw-review-merge`。集成人合并时保留别人未提交改动，不硬覆盖；状态镜像由 `sync` 同步后再提交。
- **角色：** 自然语言 start 默认 GPT。保留 DeepSeek 的既有认领和路由，按需 reassign。任务风险高/跨模块/需产品取舍而当前模型不适配时，生成结构化任务说明并标 waiting_model，不假设可调用其它模型。
- **轻量化：** 优先用 `scripts/context.cjs`/Git/现有测试提取事实；按风险验证，只有相关事实变化时更新文档，不建并行重复台账、RAG、MCP 或多智能体框架。结构化状态修改后运行 `node scripts/context.cjs check`。

## 开发模式与验证强度

- **快速：** 纯 UI/样式、低风险且局部化的交互改动，只做相关局部检查；不默认构建或跑浏览器全回归。
- **标准：** 普通业务/Bug 修复，跑相关模块测试与必要类型检查；仅当改动触及构建、运行时或用户路径时才追加相应验证。
- **严格：** 数据存储、备份恢复、同步、迁移、核心架构，执行 `npm test` 等完整回归、类型检查与受影响路径的集成验证；未受影响的检查无需机械重跑。
- 先读 CURRENT_STATE、本文件与任务相关模块，不每次重扫全项目。已通过且不受影响的检查不复跑，不每改一点就全套构建/浏览器验证。低风险相关小任务可合并；保留必要检查点，避免无意义高频提交推送。高风险的发布、数据安全、迁移、恢复和同步验证不得省略或降级。

## 以实际验收为完成标准（长期强制）

本节的验收约束优先于“快速/标准”检查范围；降低检查成本只能缩小范围，不能把代码写完、编译通过或纯数学测试通过当作功能完成。

- **先定义验收场景。** 每个功能在实现前写清：用户要完成什么、正常结果是什么、异常和边界如何反馈、与哪些既有功能交互、用哪些自动化测试和真实浏览器操作验收。实际检查失败时记录复现步骤、命令、退出码与根因，不把测试断言错误误判为产品错误，也不把偶发通过当作稳定通过。
- **UI、动画、缩放、拖拽、布局、模式与状态必须有实际浏览器验收。** 纯函数测试只证明数学；`typecheck` 只证明可编译；`build` 只证明可打包。至少覆盖不同屏幕尺寸、缩放比例、连续操作、快速重复操作、模式进入/退出/快速切换、刷新或重新进入后的恢复、边界与异常输入；涉及触控的画布需有移动视口/触控验证，并注明不是实体真机。不能只靠隐藏 DOM 或截图冒充交互验收。
- **修改前后按事实工作。** 开工核对状态、分支、实际源码和未提交改动；保护不属于本次任务的改动。修改后立即跑对应检查。出现回归先定位根因，一次只做一个最小修复并立即验证；禁止用不断叠加定时器、全局变量、临时补丁或放宽断言掩盖根因。修改公共坐标、相机、store、数据或布局时检查全部直接和间接消费者。
- **未通过验收不得完成。** 每个功能或修复须同时满足：目标场景通过、相关旧功能回归通过、无已知阻塞缺陷、验证证据已记录。部分通过只能标为进行中或有明确阻塞，不得写成完成；未运行的检查列明原因，不能隐式视为通过。每轮交付汇报已完成、实际验证、未验证和遗留项。

### 开发状态（工程验收状态）

功能、修复或未提交改动统一用以下四种状态，写入 CURRENT_STATE 或任务进度；它们不是任务池的工作流状态：

- `STABLE`：已完成并通过对应实际场景验收与回归，可交付。
- `IN_PROGRESS`：正在实现或验证，尚未通过验收。
- `BLOCKED`：存在无法继续的阻塞，写明具体条件、证据和下一步。
- `BROKEN`：已有功能出现回归或异常，写明影响范围和复现；不得作为完成版本提交或发布。

任务池的 `pending_analysis` / `pending_claim` / `in_progress` / `waiting_review` / `waiting_merge` / `completed` 仍用于租约、认领和队列流程；共享 `completed` 只能映射到验收通过后的工程 `STABLE`，不能反向推导。出现 `BROKEN` 时应保留未完成增量并记录恢复点，不用提交状态掩盖问题。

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
| AI 工作方式 | [AI 开发工作流](docs/AI_WORKFLOW.md) · [测试规范](docs/TESTING.md) | 先读状态不重扫；写明范围；先跑相关测试；公共/发布才升级完整回归；如实记录证据与遗留。 |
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
- 收尾用 `context.cjs progress`/`transition` 更新共享状态并提交真实提交证据，`sync` 更新 `docs/project-state.json` 镜像；保持 CURRENT_STATE 摘要一致。运行 `node scripts/context.cjs check`。它检查结构/链接/索引/状态引用，不证明业务正确。检查新文件是否被 Git 忽略，交付前说明未验证和未发布项。区分本地提交与对外发布授权。本地提交按用户授权执行，不推送、不部署、不启用外部服务。
- **用户批准未提交交付的窄例外：** 标准 `completed` 仍必须有真实提交证据。只有用户明确验收并指示“不得 commit/push，但将任务置为 completed”时，才可在任务中记录 `completionEvidence:{kind:"user-approved-uncommitted-delivery",approvedBy:"user",recordedAt,noCommitRequested:true,approval,worktreeHead}`；`commits` 必须保持为空，禁止借用 HEAD/旧任务 SHA 冒充交付提交。`engineeringState:"STABLE"` 必须逐项列 `acceptedStableScopes` 与证据；`KNOWN_ISSUES` 的未解决/未验证项及其他模块不自动 STABLE。该例外已由 K32 最终审阅使用，`context check` 验证该记录；一旦另行提交推送，应补真实提交证据并将交付状态改为已提交。
- **每次任务结束由集成人统一更新 [CURRENT_STATE.md](docs/CURRENT_STATE.md)。** 至少写明：本阶段已完成内容、实际修改/新增文件、测试命令与真实结果（区分纯函数、浏览器自动化、人工/视觉验收及未运行项）、未解决问题与已知限制、当前分支/HEAD/未提交和未跟踪文件的 Git 状态、下一步建议及建议先做的检查。未完成或暂停时也写恢复点并标为 `IN_PROGRESS`/`BLOCKED`/`BROKEN`；不得只更新聊天或任务池。
- **新接手的 Agent 必须先读 AGENTS.md 和 CURRENT_STATE.md，再检查实际代码、Git diff、测试。** 历史聊天、任务标题、旧提交说明或文档摘要都不是“当前代码已实现且已验收”的证据；如有冲突以实际代码、可复现行为和测试为准。不得在未核对前声称某项功能完成或安全。

## 用户可用指令（Agent 自主解释，无需用户指定内部路径）

- “继续开发当前项目”：查共享状态/Git/租约，选 nextTaskIds 或适合独立任务，必要时先只读分析。
- “从任务池中选择适合你的任务”：按模型能力/风险/依赖/租约选择，先 `lookup` 再 `claim`。
- “接管上一个 Agent 未完成的工作”：按 `lw-takeover` 查看 progress/events/租约/未提交 diff，合法接管。
- “检查项目并提出下一步建议”：只读 `status`/`tasks`/audit，报告已实现、风险、下一步。
- “将这个新需求加入任务池”：`intake "<原文>"` 自动查重/拆分/风险模型建议，确认新需求才 `--add`。

## 统一测试与 CI/CD 规范（2026-12-27，K40）

- **唯一标准：** 所有模型/人工都先读 [docs/TESTING.md](docs/TESTING.md) 的总则、目录边界、失败分类 A/B/C/D、验收矩阵与报告规范；模块历史附录只作追溯。任务卡可以增加要求，不能自行降低断言、删测试、跳过关键用例或另立冲突标准。
- **改前识别测试：** 接任务先查相关回归/冒烟/夹具与最近真实结果；改业务与改测试分开范围。所有代码改动至少相关测试+typecheck；UI/交互要真实浏览器，数据/同步/备份要隔离数据与严格回归；未跑不能算通过。
- **失败先归类：** 保存完整日志、阶段、原始异常、失败截图和退出码；先区分 A产品 / B测试 / C数据夹具 / D环境，再决定改哪一层。测试失败不自动授权改业务；产品失败不通过修改断言制造绿。有限复跑用于诊断间歇，不能代替根因。
- **统一入口：** `npm test` 保留现有纯/模拟回归；`node scripts/run-verified-check.cjs <id>` 或 package 的 test:* 别名执行并落 `artifacts/test-results/<时间>-<id>/report.json + stdout.log + stderr.log`。浏览器检查复用/自启本地 Vite 与隔离 Edge；报告是命令级结果，不等于人工验收。`artifacts/` 全部产物不入库。
- **CI：** `.github/workflows/ci.yml` 是唯一 CI/CD 配置。ubuntu verify（npm ci、typecheck、test、context、build）→windows Explore持久浏览器回归→仅非PR main/manual 的候选web包，不出站部署、不上传externalserver、不自动Release。当前 `browser-explore-polish` 因已知K38.1真实CSS回归不纳入阻塞门禁。修改CI/runner/测试策略属工程任务；不得私自加secrets、换包管理器或发布。
- **收尾：** 汇报实际命令、通过/失败/未跑、报告路径与剩余风险，更新 CURRENT_STATE/KNOWN_ISSUES（行为变化再更FEATURES/ARCHITECTURE）。远端Actions在未commit/push时不曾触发；不得写“CI已绿色”。
