---
name: lw-claim
description: 从任务池选择、认领、释放、续租或创建独立 worktree 时使用。
---

# 任务认领与并行隔离

## 触发

开始开发前、并行执行、中断后续租或重新分配任务时。

## 步骤

1. 运行 `node scripts/context.cjs status`、`tasks`、`lookup <需求关键词>`；确认任务未完成、未重复，状态为待认领或已暂停。
2. 新建托管任务才在 integration/lifeworkshop 的目录核对 board 和 plan，再 start 或 worktree。已有同基线、干净且未托管的独立任务分支才用 claim。已有托管树直接按第 5 步核查。禁止工作会话 sync。见 [并行开发](../../../docs/PARALLEL_DEVELOPMENT.md)。
3. 任务依赖全部 completed、执行模型匹配、没有与其他进行中任务重叠文件才可 claim。模型不匹配先 `reassign <ID> <model> <原因>` 或选择其它任务，不盲目 `--override`。
4. 长任务用 `heartbeat` 续租；每完成一个可恢复节点用 `progress` 记录事实和 gitHead。租约默认 4 小时（`LW_LOCK_TTL_MS` 可调）。
5. 中断不手改 JSON；按[工作树恢复检查](../../../docs/WORKTREE.md)核对授权、差异和依赖，满足条件后在原树用 resume 接管已释放、暂停或租约过期的托管任务，保留 progress。按需 release，获准提交后才可走正式审查流程。

## 约束

认领写入 Git common dir 的共享 `state.json`，用原子目录锁串行化同机进程/worktree；仅凭 JSON patch 不算可靠认领。高耦合或文件重叠任务必须顺序执行。

## 验收

`task <ID>` 显示 assignee、lease、branch/worktree；提交/释放后 `current.activeTaskIds` 与事件正确，无重复认领。

## 禁止

禁止同时多人修改同一工作目录、抢未过期锁、把人工 override 当常规模型路由、为合并阻塞而删除别人工作树。
