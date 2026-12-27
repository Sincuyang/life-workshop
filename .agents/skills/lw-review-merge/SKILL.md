---
name: lw-review-merge
description: 任务提交审查、等待合并、合并验收、冲突预警或代码审查时使用。
---

# 审查与合并验收

## 触发

实现完成需复核、任务进入 waiting_review/waiting_merge、合并独立 worktree 或需要冲突预警时。

## 步骤

1. 核对任务验收、diff、未提交文件、commit、测试记录与 `events`；先读任务卡，不重复实现已完成工作。
2. 审查者用 `transition <ID> <model> waiting_merge <说明> [--commit sha]` 记录通过；发现问题退回说明并保持未完成。
3. 合并队列按 `waiting_merge` 顺序处理：确保其他改动不重叠、先在临时/隔离目录重跑受影响验收、再由集成人从 integration/lifeworkshop 运行 node scripts/context.cjs integrate <ID> 合入已审核提交，禁止直接重置他人工作区。
4. 合并后复验当前 HEAD，失败时退回 in_progress，禁止继续分发。通过后用 `transition <ID> <model> completed <说明> --commit <合并提交>`；同步文档状态并运行 `context check`。接口变化/冲突用 `message` 或对应事件记录并关联 commit。

## 约束

审查不是重跑全项目；按严格/标准/快速和风险选验证。模型可动态调整，但高风险任务不能仅因 GPT 不可用交给不合适模型。

## 验收

验收证据、提交号、审查事件和最终状态齐全；未通过项明确，不把 waiting_review 写成 completed。

## 禁止

禁止未验证声称通过、删断言/测试、强推共享分支、把未提交接手内容归入自己提交或跳过冲突检查。
