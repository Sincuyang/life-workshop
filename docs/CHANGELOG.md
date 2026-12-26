# 交付变更

仅记录可定位的变化和兼容性，不复制功能清单。目录结构以 [协作入口](../AGENTS.md) 为准。尚未发布的工作注明工作树状态。

> 2026-12-26 的模型交接快照 `1d4c440` 已收存下文当时标为“未提交/工作树未提交”的内容；旧标题保留以反映当时状态，后续以本文件和 [当前状态](CURRENT_STATE.md) 为准。

## 2026-12-26 · 协作基线 · 未提交

- 新增项目说明、当前状态、专题记忆与七项仓库技能；新增按需读取、静态审查、文档一致性检查和 SVG 连线回归。
- 不改业务 UI、数据、依赖、构建命令和已存在的云部署说明。基线前已有图标与壳文件工作树差异，未打包或提交。
- 发现旧脚本与当前选择器、线宽约定不一致，追踪 K01。测试执行结果见 [当前状态](CURRENT_STATE.md)。

## 基线前的 Git 线索

来源为提交标题，需追溯时使用 git show 对照具体差异，不等于发布记录。

| 提交 | 主题 |
|---|---|
| 4d259b8 | Android 更新与旧 Service Worker 缓存 |
| a1c60e9 | 创作空间与日常功能 |
| 8a653e0 | 时间分析和自我洞察 |

## 2026-12-26 · 主题画布 · 工作树未提交

- 在原创作空间中增加 12 类主题创建、预设与空白选择、无日期自定义轴，扩展原时间轴及自由画布。新增手绘、媒体、装饰、组合、图层、吸附与连线工具，修正曲线节点位置和窄屏首站阅读比例。
- 总时间线沿用事件创建和定位，摘要按栏目打开原作品。保持 Dexie v10、备份 v5、画布蓝图 v1，新增可选数据见 [数据合同](DATA_MODEL.md)。K02、K08 影响作品迁移和大媒体，未实测旧版回存。
- 逻辑、类型、构建、主轴连线、隔离 Edge 代表场景通过，验证范围见 [测试手册](TESTING.md) 与 [交接](CURRENT_STATE.md)。未发包、未同步线上、未改全局视觉。

## 2026-12-26 · DeepSeek 接管基线、备份与交接文档 · dev/deepseek

- 检查 GPT 中断时的工作树：34 个既有文件修改、37 个新增文件；未发现硬编码密钥、环境变量文件或私人照片，补全 `.gitignore` 并验证忽略样例；把 0 字节残留 `.git/index.lock` 移出索引竞争路径并保留副本。没有删除、覆盖或回滚 GPT 的源码与资源。
- 在原 `main` 上创建并推送交接快照 `1d4c440b4284a1a6eef627881b9d5adf9bff633a`（快进 `4d259b8..1d4c440`，未强推）；从该快照创建并推送 `dev/deepseek`。GitHub 远程为既有公开仓库 `Sincuyang/life-workshop`，登录账号有 admin/push 权限。快照提交说明标记 GPT 额度耗尽、开发中断、可能含未完成功能。
- 在新分支完成接管文档：新增 `docs/HANDOFF.md`，重写 `docs/CURRENT_STATE.md`，扩充 `docs/KNOWN_ISSUES.md` 与 `docs/TESTING.md`，并把 HANDOFF 纳入 `AGENTS.md` 入口与 `scripts/context.cjs` 检查。没有业务代码修复或行为改动；没有改全局 UI、数据协议或发布。
- 基线验证：`npm test`、`node scripts/timeline-contracts.cjs`、`npm run typecheck`、隔离 `npm run build -- --outDir artifacts/context/deepseek-baseline`、`node scripts/context.cjs check`、`node scripts/context.cjs audit`、标准 `studio-smoke` 均退出 0。扩展 `studio-smoke spaces` 第一次因 CDP 截图超时退出 1，第二次通过，记为 K09；记录 K01–K19（其中 K11–K19 为对快照的只读静态复核，未复现修复）。没有 Android/真机、生产同步/部署或真实库恢复验证。未刷新 `dist/` 或发布任何产物。详见 [交接摘要](HANDOFF.md) 与 [当前状态](CURRENT_STATE.md)。
