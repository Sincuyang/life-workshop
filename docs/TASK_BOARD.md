# 任务看板与状态判读

[调度](MULTI_AGENT.md) · [工作树](WORKTREE.md) · [命令与锁](PARALLEL_DEVELOPMENT.md) · [当前事实](CURRENT_STATE.md) · [交接](HANDOFF.md)

## 一个任务池，三个观察角度

主控负责维护看板。本页定义读取方式和统一显示口径，**不另建一份可写任务表**。从集成根读取下列命令。PowerShell 中将 K70 替换为要核实的真实 ID。

```powershell
node scripts/context.cjs status
node scripts/context.cjs tasks
node scripts/context.cjs board
node scripts/context.cjs task K70
node scripts/context.cjs events K70
git worktree list --porcelain
```

1. **认领与排队**。同一仓库的链接工作树共用 Git common dir 下的 `lifeworkshop/state.json`。查询优先读共享状态，缺失才回退到[跟踪镜像](project-state.json)。用 tasks 枚举所有状态，board 只显示 in_progress、waiting_review、waiting_merge 及占用警告。漏项不代表无成果。task 与 events 补充进度、提交、持有者和历史。
2. **实际执行**。对照分支、基准 SHA、暂存、未提交、未跟踪、实际运行的 Agent 和服务。工具不可见时写“运行情况待核实”。租约、工作树、端口和进度文字均不能单独证明 Agent 在运行。需要接手时按[恢复检查](WORKTREE.md)办理。
3. **交付证据**。按下表给每个任务或独立部分标注当前阶段。另列工程健康度（见 [AGENTS](../AGENTS.md)）及验证对象。主控在当前摘要和交接里只写关键增量、差异与下一步。真实数据和测试证据优先，历史快照不改变锁和正式队列。

## 统一显示阶段

沿用 CLI 的八个小写状态 `pending_analysis`、`pending_claim`、`in_progress`、`blocked`、`paused`、`waiting_review`、`waiting_merge`、`completed`。下列大写词是根据实际进展判定的看板阶段，不能传给 transition，也不代表脚本已新增列。不能仅靠一对一字符串替换判定。

| 看板阶段 | 判据与动作 |
| --- | --- |
| BACKLOG | 待分析、未授权排期或尚未查重。常见 pending_analysis。 |
| READY | 明确可执行，依赖、资源和基准已核实。pending_claim 如有原树先排查旧成果。 |
| IN_PROGRESS | 已开始实际开发且有当前执行证据。in_progress 只说明流程位置，未核实在线时另标未知。 |
| BLOCKED | 有具体前置或环境障碍，记录解除条件与复查人。可为 blocked 或仅部分受阻。 |
| PAUSED | 池中 paused、明确暂停或释放后仍待恢复决定。记录停在哪一步。 |
| REVIEW | 有待审查或人工确认的成果，包括未提交的联验候选。正式 waiting_review 还需核实提交及其独立审查。 |
| TESTING | 正在执行有明确目标版本和范围的检查。记录进程或命令及结果，结束后按结论更新。 |
| READY_TO_INTEGRATE | 独立验证和审查通过，范围、授权、基线、真实提交及队列条件齐备。托管任务核对 waiting_merge。 |
| INTEGRATED | 已核实目标集成区包含增量，明确标注本地未提交或实际合入 SHA、待验收项。隔离预览单列。 |
| DONE | 目标版本通过最终验收及必要回归，未决阻塞已解除。正式 completed 按 [AGENTS](../AGENTS.md) 和托管队列核对提交及验收，历史例外不能自行套用。 |
| CANCELLED | 明确取消，保留决定、差异和去向。使用现有许可的进度或交接记录，按流程停止占用，不能因过期自行取消。 |

先尊重明确取消、暂停和阻塞决定。已完成的里程碑单列保留。只有部分受阻时给各部分分别标注。状态冲突未核实前标明差异和待核动作，不自动推进队列。例如 K70 已释放而有联验证据，进入 REVIEW 等待确认，不能再当空白 READY 派发。

## 任务卡和更新责任

沿用原 ID，不为同一个任务另造编号。组内每个 ID 继承共同信息，其余逐项填写。结构化字段用已有值，缺项由主控在任务记录、progress 或交接补充。旧记录不明时写“待核实”，不猜测优先级或执行状态。

```text
ID / 名称 / 优先级及依据 / 模块 / 目标与验收
调度等级 / 依赖分类 / 测试 Level / 负责人、写入者与审查者
池状态 / 看板阶段 / 执行证据与时间 / 工程健康度
分支 / 工作树 / 基准 SHA / 允许文件 / 禁止项 / 公共资源唯一负责人
前置依赖 / 阻塞原因 / 解除条件与复查人 / 下一步
独立验证 / 集成目标与状态 / 联合回归 / 最终验收 / 遗留与回退点
```

- 领取、暂停、转交、测试结束、冲突解除、集成和验收时更新。执行者通过自己的 CLI progress、message 或交付消息提供证据，events 只用于查询，只有主控汇总。子 Agent 不得手改共享状态、同步镜像或并发改公共文档。
- 有提交和授权时走[正式队列](PARALLEL_DEVELOPMENT.md)。集成人按流程 sync 并复核镜像差异。无提交授权时保留实际进度、相对路径、基准和测试证据，不虚构提交。不同克隆不能共享本地锁，需要明确交接、核对版本和未提交增量。
- 当前批次与历史例外见[当前状态](CURRENT_STATE.md)。新会话以查询和复核结果刷新，不能把本文或旧快照作为实时调度服务。
