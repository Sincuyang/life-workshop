---
name: lw-takeover
description: 新会话、模型切换、额度中断后恢复项目或接管未完成任务时使用。
---

# 项目与任务接管

## 触发

用户说“继续/接管/检查项目”，或上下文压缩、模型切换、前一个 Agent 中断时。

## 步骤

1. 读 `AGENTS.md`、`docs/CURRENT_STATE.md`；运行 `node scripts/context.cjs status` 与 `task <ID>`，查看共享状态中的 `progress`、`events`、租约和阻塞。
2. 核对 `git status --short --branch`、`git worktree list`、当前 HEAD、未提交 diff 和最近提交；绝不清理他人修改。
3. 若有进行中任务：检查租约是否有效、负责人是否仍在。有效则只读核查，不抢锁。按[工作树恢复检查](../../../docs/WORKTREE.md)核实原树、基准、依赖、范围和授权。已暂停、已释放或租约过期的托管任务在原树用 `resume <ID> <model> "核查依据"`。无会话的过期旧任务由集成人按并行手册判断 park，禁止直接 claim 覆盖现场。
4. 新托管任务从集成根按[并行手册](../../../docs/PARALLEL_DEVELOPMENT.md)预检和分配，切入返回的工作树；没有可执行任务则先 `lookup` 查重，再 `intake "<需求>"` 分析入池。风险超出能力或需 GPT/用户决策，标记 blocked/paused 并写清原因，不强行接管。
5. 用 `progress` 留下当前证据和下一步；恢复后先验证原假设再继续。

## 约束

共享状态在 Git common dir，是同一仓库及 worktree 的跨会话事实源；`docs/project-state.json` 是其可提交镜像。不得手工改写锁或删除别人进度。

## 验收

能说出当前任务/租约、已改文件、已验证与未验项、下一步 ID；工作区与 Git 基线已核对。

## 禁止

禁止覆盖未提交代码、重置仓库、把租约过期当作无主删除进度、依赖聊天摘要代替状态/源码。
