# LifeWorkshop 多会话并行开发

## 用户只需要提出需求

在 LifeWorkshop 项目中直接描述多个目标，也可以随时另开一个项目会话补充新需求。主控负责拆分依赖、调度、审核、隔离验证和汇报。用户不需要提供分支、文件名、端口或执行 Git 命令。没有常驻调度器，只有运行中的会话会处理任务。新会话从共享任务池和 Git 恢复进度。

> 例如“给 Explore 增加主题搜索，顺便改进素材库筛选，再检查手机横屏。可以独立的先一起做，最后告诉我如何体验。”

## 主控的默认动作

分级与派发遵循[自主调度](MULTI_AGENT.md)，实际占用按[任务看板](TASK_BOARD.md)核验，生命周期见[工作树](WORKTREE.md)。下列写命令仅在授权和各自前提满足时运行。

1. 进入 Git 根目录，读取 AGENTS、当前交接、AI_WORKFLOW、TESTING 和本页。确认 `git worktree list`、`git status -sb`、`git log -1 --oneline`、`node scripts/context.cjs status`、`node scripts/context.cjs board`。本机使用 **integration/lifeworkshop** 作为集成分支。新任务从该分支实际所在的干净目录发起。外层 github 目录、历史 task/K46、task/K47 和旧任务脚本不可用作新任务入口。历史树只读保存，旧版客户端不理解新的会话保护。
2. 查重并确定验收场景。按需求关联确定依赖，公共接口先明确输入、输出、兼容性与调用方。只读调查可并行。跨任务同时修改同一文件、同一公开契约或同一数据协议时先定基础任务，再分配依赖任务。文件检查不能自动发现隐式语义依赖。
3. 多个独立开发需求按资源和权限动态分派。并行写任务的执行者各自从集成根认领，单人 L1 默认不增开工作树。正式队列仍需另一会话独立审查，禁止自审或换身份冒充。开工、提交和集成前复核范围。
4. 每个执行者只写自己任务目录。主控汇总进度、失败、依赖和用户需要决定的事项，逐个在集成分支验证。一个任务在等待时可以继续做其他独立工作。没有自动推送、发布、清理分支或删除工作树的步骤。只在授权范围内执行本地提交与整合。

## 执行会话操作

下列命令由 Agent 使用。PowerShell 下使用 npm.cmd。示例 ID 须换成真实输出。执行工具读取 LW_SESSION_ID、CODEX_THREAD_ID、CODEX_SESSION_ID 中首个有效标识，只记录摘要。共享线程身份的不同子 Agent 由主控分配不同的随机会话标识。没有 Codex 标识时用 `$env:LW_SESSION_ID=[guid]::NewGuid().ToString()` 生成一次，在该执行者每条新 shell 命令中沿用原值。不要把凭据和本机路径写入跟踪的文档。此机制用于防误操作，不能防止直接操作系统文件或绕过 CLI。

```powershell
node scripts/context.cjs lookup "主题搜索"
node scripts/context.cjs plan "为主题搜索增加独立排序规则" --files src/lib/themeSearch.ts scripts/theme-search-regression.cjs
node scripts/context.cjs start "为主题搜索增加独立排序规则" --files src/lib/themeSearch.ts scripts/theme-search-regression.cjs
```

- plan 只读返回基线、冲突与旧任务提示。即便命令退出成功也要检查 blocked 和 legacyUnknown，历史风险或主区未交付改动仍可能阻止写任务。start 重新在锁内核对状态，为一个自然语言目标自动登记、分配 GPT、认领并生成 task/Kxx 和 .worktrees/Kxx。成功后立即切换到返回的 directory，核对真实 HEAD、分支和端口。不要再用桌面端另建第二份任务树。
- 尚无托管现场的已知任务可以用 ID 代替需求。已有托管工作树先读 task 和 events，再按下方原树恢复规则处理。指定模型可用 `worktree Kxx gpt --files ...`。已有独立、干净、与集成基线相同的 task/Kxx 分支才能在该树运行 `claim Kxx gpt --files ...`。模型不匹配时，集成人核实后用 `reassign Kxx gpt "原因"`。单次 start 只处理一个目标。多需求先拆分，各项分别 plan。
- `--files` 逐项声明相对文件路径，含新增文件，不接受目录、通配符及越界路径。大小写及路径分隔符归一化检查。交付时按 Git 实际文件名精确匹配。发现范围不足时先暂停写入，记录依赖或拆分另一任务，禁止扩大暂存范围。
- `--depends Kxx Kyy` 只在依赖 completed 后开工，且主控还要确认所需功能已进入本地起点。公共入口、依赖、数据库、路由、协议、全局样式、发布配置等只由集成人明确授权并分配一个执行者，加 `--shared`。工具保守串行已登记的公共任务，未被列表识别的公共合同仍由主控协调。
- `--ack Kxx` 仅用于已复核的旧待审或过期任务重叠，需要查明历史差异已保留并记下依据。旧任务没有文件清单时读交接和真实内容。新任务保留范围至完成，不能用 ack 跳过。未到期的旧活动任务缺少范围时禁止继续分配。
- 公共路径按契约和实际写入者双重核对。CLI 的 sharedFile 清单只覆盖部分公共文件，新规范文档、Repository 等也归主控协调。已释放或暂停的树可能不出现在占用提示中，先查 tasks、Git 和交接。
- Git common dir 的 lifeworkshop/state.json 是本机共享任务池。工作会话不写 docs/project-state.json，不运行 sync，不争写公共交接文档。新工作树按锁文件独立安装依赖，不在已有个人环境执行清理。首选 `npm.cmd ci --offline --no-audit --no-fund`，缓存不足再按权限联网安装。

## 开发、验证与交接

```powershell
node scripts/context.cjs heartbeat K99 gpt
node scripts/context.cjs progress K99 gpt "已完成的范围、验证、剩余风险"
node scripts/context.cjs check-scope K99
# 按 TESTING 实测，检查 git diff 和暂存/未跟踪，仅暂存声明文件，本地提交
node scripts/context.cjs submit K99 "实际变更、命令与退出码、证据相对位置、未验内容和回滚点"
```

- 默认四小时租约，长任务提前 heartbeat，关键节点 progress。用 `message K99 interface.changed gpt "说明"` 和 `events K99` 交接。事件不会启动会话或主动通知另一个 Agent。结束前核查 `task K99`、实际提交和工作树状态。
- 每个活动工作树有独立 Vite 端口，从 5200 开始。运行 `npm.cmd run dev` 自动使用任务端口，主目录默认 5173。Node 浏览器脚本按任务分支选端口。独立运行的旧 PowerShell 冒烟脚本必须传对应 `-Url` 和正确路由。使用临时浏览器配置、合成数据和独立输出目录，禁止共用个人目录、生产 Worker 或真实数据库。
- test:fixture、test:browser:explore 和 test:browser:explore:polish 由 runner 自启 Vite。托管端口已占用时中止，先关闭自己启动的同端口开发服务，不能抢占或终止其他服务。主目录可设 LW_TEST_PORT 做隔离测试。自动回忆脚本保留 LW_REPLAY_PORT 兼容，托管树不允许指定其他端口。
- check-scope 检查起点到 HEAD、未提交及未跟踪的非忽略文件。submit 要求干净工作树、有实际提交、身份匹配且变更未越界。建议先 `git diff --cached --check`。工具属于流程检查，不阻止编辑器写入，不能替代人工或独立 Agent 复核每个提交。

## 审查、合入和恢复

未授权提交时停在交付差异、进度与隔离验证，不执行要求真实提交的 submit、integrate 等步骤。用户明确批准的历史未提交交付例外仅按 [AGENTS](../AGENTS.md) 判定，不能用它满足新托管任务的前置要求。

独立审查者在集成根核对交接证据、基线、合同、所有提交及最终差异，审查通过后再排队。集成人逐项操作，禁止一次合入多个尚未验收的候选。

```powershell
node scripts/context.cjs task K99
node scripts/context.cjs transition K99 gpt waiting_merge "审查依据与回归范围"
node scripts/context.cjs integrate K99
# 在返回的集成 HEAD 运行相关回归和验收，通过后才继续
$sha = git rev-parse HEAD
node scripts/context.cjs transition K99 gpt completed "本次真实验证结果与范围" --commit $sha
node scripts/context.cjs sync
node scripts/context.cjs check
```

1. integrate 核对审查时的 SHA、起点、重叠及 Git 候选树，先持久化意图，再创建本地双亲提交。验收前阻止继续分发或合入。集成人在验收后统一写交接、变更、测试、问题与状态镜像，审阅后本地提交。远端 CI 未实际执行时不声称绿色。
2. 如需退回，集成人运行 `transition K99 gpt in_progress "原因"`，原执行者在原分支修正后重新 submit。已合入候选退回后暂停新分发，直到该任务修复并重新验收。不得用失败的 HEAD 继续派活。需要回滚时先保护现场，再按授权从上一个通过的 SHA 建隔离恢复分支，核对差异与回归，保留原始分支和数据。
3. 中断或租约到期先核对之前的 progress、所有工作树及本地改动。执行者可主动 `release K99 gpt` 或转 paused；原工作树用 `resume K99 gpt "核查依据"` 接管已暂停、已释放或租约到期的托管任务。工具重查冲突和依赖，保留进度。blocked 先由集成人确认阻塞解除转 pending_claim。无会话记录的已过期旧任务只能先在集成根 `park K99 gpt "核查依据"`，保留旧成果后再规划。
4. 若合入中断，核对 Git 分支、工作区、状态锁所有进程和两亲 SHA。禁止抢活锁，确认进程已终止后先另存共享状态及遗留锁目录再处理。集成人运行 `recover K99`，未动 HEAD 时取消意图，已合入时仅在父提交及树完全一致才恢复待验收状态。异常现场保留调查，不强行标完成。
5. 保留历史工作树，尤其未提交的 K46、K47。独立分支共享对象和状态，不等于备份。涉及数据升级先备份本地数据库与附件，Explore 主题及成员不在 v5 导出范围。跨机器需单独设计协调流程，本机锁不能跨独立克隆生效。

入口为 [项目协作](../AGENTS.md)、[AI 工作流](AI_WORKFLOW.md)、[测试标准](TESTING.md) 和 [当前状态](CURRENT_STATE.md)。
