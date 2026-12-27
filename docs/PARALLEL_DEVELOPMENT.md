# 多会话并行开发

用户只需描述目标、体验和限制。主控负责查重、拆分、依赖判断、安排独立会话、测试和本地集成。在此项目同时存在多个独立开发需求时，由主控调用子 Agent 并行处理，或接收其他独立 Codex 会话发起的任务。只读分析可以共享目录。任何写任务先由执行者本人从集成目录认领，成功后只在返回的工作树工作。不要让多个会话在集成工作区直接写业务代码。

## 角色与基线

- 集成人独占 integration/lifeworkshop。以本地提交为共享起点，工作区存在未交付内容时先核对，禁止覆盖。已有 K46、K47 是历史现场，不从其中发起新任务。
- 工作会话从集成目录运行 node scripts/context.cjs board，并读 AGENTS.md、CURRENT_STATE.md、AI_WORKFLOW.md 和相关测试。先查任务、模块、历史事件与验收条件，明确只读依赖及允许修改的具体文件。公共接口由集成人协调，状态镜像和公共交接文档由集成人在收尾统一更新。
- 任务工具使用 Git common dir 共享状态，独立工作树隔离代码。用 Codex 会话身份区分同型号 Agent。非 Codex 客户端或共享线程身份的子进程应在每个会话设置独立稳定的 LW_SESSION_ID，后续操作沿用同一值。身份用于防误操作，不属于权限隔离。

## 从需求到交付

在集成目录先 plan，再 start。下列命令供 Agent 使用。

```powershell
node scripts/context.cjs plan "为素材库搜索补充空结果反馈" --files src/pages/AssetLibraryPage.tsx src/pages/library.css
node scripts/context.cjs start "为素材库搜索补充空结果反馈" --files src/pages/AssetLibraryPage.tsx src/pages/library.css
```

实际 ID、目录和端口以命令输出为准。已有任务用 ID 代替需求文本。旧待审任务重叠时，先核对提交和待审改动，明确无覆盖才可用 --ack 加旧任务 ID。新任务的文件锁保持到完成。只在各自新工作树内装依赖、验证、提交及交接，禁止改主目录、修改共享 JSON、推送或清理其他现场。

```powershell
npm.cmd ci --offline --no-audit --no-fund
node scripts/context.cjs check-scope K99
node scripts/context.cjs progress K99 gpt "本次验证与未验事项"
# 仅暂存指定文件并本地提交后
node scripts/context.cjs submit K99 "变更摘要、风险、测试结果与证据"
```

集成会话独立审查后转 waiting_merge，用 integrate 按已审核 SHA 集成，再按 TESTING 验证。只在通过后用真实集成提交转 completed。集成人同步镜像、记录结果并提交。任何失败保留现场，不以重置或关闭测试解决。
