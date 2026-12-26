# 当前交接 · 2026-12-26 · DeepSeek 开发中

> **最新 Android 发行：v0.4.0** — [GitHub Release](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0)。APK `life-workshop-android-v0.4.0-debug.apk`，5,580,375 字节，SHA-256 `56fb948f050da93fbbff0ac2565ade4b4931165c53c0526ec94b65d23c44ba66`；versionCode 3，调试签名 v1/v2 已验证，minSdk 23。GitHub `/releases/latest` 已核对；未做真机安装/升级测试。

> **自主协作入口（v2 共享任务池）：** 先运行 `node scripts/context.cjs status`，再按 [AGENTS](../AGENTS.md) 执行。任务池运行状态在 Git common dir `.git/lifeworkshop/state.json`（同机所有 linked worktrees 共享），`docs/project-state.json` 是可提交镜像；写操作经原子锁串行，任务有租约/续租/过期接管。用 `intake "<需求>" [--add]`、`lookup`、`worktree <ID> <model>`、`claim`、`heartbeat`、`progress`、`message`、`events`、`transition`、`release`；并行每 Agent 独立 worktree。说明与证据仍在原专题文档，不另建重复台账。MCP/自动调度/可视化暂缓评估见 D15。

> **模块化 / 多版本 APK（待确认，未实施）：** 架构审查提案见 [MODULARIZATION_PROPOSAL.md](MODULARIZATION_PROPOSAL.md)，任务 `K20` pending_analysis/high/gpt。当前仍单一 bundle、`npm run android:debug` 单包；`F-VARIANTS` unimplemented。不要宣称已有 full/lite/专项/自定义变体。等待用户确认是否从 P1 清单/依赖校验开始、轻量版范围、包名/签名策略与运行时布局优先级。

> **完整版内聚第一步（K21，已完成 · `448867c`）：** 用户暂缓多变体，先做完整版低耦合。`src/modules/registry.json` 集中 13 个页面模块的 id/路由/标题/图标/桌面与手机导航顺序，`registry.ts` 是唯一页面组合根；`App.tsx` 与 `AppShell.tsx` 从它生成，不再各自维护页面、标题、菜单三份列表。仍静态导入全部页面、单一完整包；未实现变体剔除/运行时隐藏/store 解耦。D16；后续高风险 store/domain 边界仍未开始。

> **AI 助手导入容错（K22，已完成 · `792ab20`）：** `src/lib/aiImport.ts` 标准 JSON 优先、Markdown 围栏/回复文字提取、失败后最小修复（反斜杠/注释/尾逗号/字符串内换行）、失败中文原因+原回复位置+一键修复；`draftFromData` 显式校验 cards 结构/唯一 ID/parent/循环。`Assistant.tsx` 保留原文并在修复成功后预览/创建，旧 YAML/`extract`/旅程轴回归保持。D17。未重发 APK。

> **人生树与 AI 升级阶段一（K23，已完成 · `d5e3fab`）：** 已实现选中节点六种局部动作+上下文提示词；同模式增量只放新增节点、不改旧位置，`scopeRootId` 限制改动在选中子树；预览新增/修改/删除统计，删除确认/取消保留；`applyAssistant` 应用当前作品，Studio 新增撤销/重做且重开后以最终保存为准。**阶段二 K24（聚焦/折叠/语义缩放）、三 K25（智能布局/移动端）、四 K26（成长状态/模板）、五 K27（大型性能/全回归）仍 pending_analysis，推荐 GPT，未实现**。D18。

> **统一画布补充（K28，已完成 · `ed07b0e`）：** 检查现有8种实际 `mode`（时间轴/人生树/旅程轴/自由画布/星系图/故事册/成长路线/自定义轴）与独立主题 `Style/skins`。新增 `src/lib/canvasProfiles.ts`：按结构集中提示约束/示例/动作/scope；`Assistant` 不再硬编码树动作或对所有画布强制 parent/唯一根。人生树保持 subtree+六动作；其余结构 selection（既有节点只改选中项、允许新增相关内容且不要求 parent），由原 `readBoard` 校验。D19。K24–K27 任务已改为统一画布范围（阶段二按结构启用聚焦/折叠/语义缩放、阶段三跨结构布局/移动、阶段四可选状态/进度/模板、阶段五多结构性能），仍 pending_analysis，未实现。



> **记录页纵向连续日历 · K31（已完成 · `c33a147`）**：`JournalPage` 的左右换月月格替换为真实原生纵向滚动 `JournalCalendar`：固定360px虚拟月轴覆盖2000-01..2100-12，仅挂载窗口附近3–6个月，rAF同步顶部月份标题，跨年/惯性/触控原生；点击日期仍打开原记录表单并已实测新建/编辑2028-02-29，今天/年月跳转只滚动不改变选中，点击今天日期格才选中。`npm test`（含calendar回归）、`typecheck`、`build` 与真实Edge桌面滚轮/390模拟touch双方向通过；详见 D22/HANDOFF§33。
> **个性化时间轴展示模式 · K30（已完成 · `2127052`）**：复用同一 `TimelineCanvas` 与既有 `events/assets/presentations`，在 `?mode=showcase` 隐藏编辑工具/检查器、提供独立入口/返回。扩展 `PresentationRecord.display` v1（五风格模板、横纵布局、主题/纯色/渐变/图片背景、轴线/节点/刻度/今天样式、卡片底色/圆角/阴影/边框/密度/纵向间距、图片比例/尺寸/适配/圆角/密度、分类/事件 include/exclude、隐藏描述/日期/图片）与 collection/view/default 作用域。工作室草稿实时预览不落库，保存当前/另存独立/复制/重命名/删除/切换/默认/恢复；旧无 display 记录兼容。`npm test/typecheck/build` 通过，真实 Edge 桌面+390模拟手机与重新加载通过，详见 TESTING/D21/HANDOFF。已知限制：横向卡片保持已存位置、特殊卡专属构图不全部遵循通用图片/文案开关；无实体真机/大型性能基准；背景图片浏览器视觉未测。
> **时间轴双向导航（K29，已完成 · `697df4d`）：** 复用真实横向 camera/纵向原生 scroll，新增共享 `TimelineNavigator`（拖拽 thumb、按住连续箭头、边界/键盘、缩放联动、触控尺寸）、`timelineNavigation.ts` 纯模型、横向/纵向“今天”标记和方向切换日期锚点；TodayControl 仍复用并升级。真实 Edge 横纵拖动/按住/释放/边界/缩放/日期更新/方向切换/resize/模拟390px 均通过，`npm test/typecheck/build` 通过。未改事件/DB/主题数据，未重发 APK。D20。

入口 [AGENTS](../AGENTS.md)。完整模型交接与逐任务记录见 [HANDOFF](HANDOFF.md)，问题见 [KNOWN_ISSUES](KNOWN_ISSUES.md)。本页保留当前接手所需摘要；历史沉入 [CHANGELOG](CHANGELOG.md)。

## 基线与责任

- **当前负责模型：** DeepSeek，临时接管；GPT 因额度耗尽中断，最后完整任务卡/验收清单/未落盘内容仍未知。用户要求后续不直接改 `main`、每个独立任务单独验证/提交/推送。
- **用户阶段约束：** 当前重功能完整、业务逻辑正确、数据与状态稳定；界面只需整洁可操作，不投入视觉美化。遵循现有架构/文档，业务逻辑、数据模型、状态与 UI 解耦，复用现有组件，不硬编码、不新增框架/依赖/复杂架构、不擅改核心交互。涉及核心架构或复杂交互的取舍先记录备选并等确认；后续高级 UI/复杂交互/架构审查交给更强模型。按任务风险选快速/标准/严格模式，避免重复全项目审查、无效重跑和机械全套构建；具体规则见 [AGENTS](../AGENTS.md)。
- **分支：** `dev/deepseek`，跟踪 `origin/dev/deepseek`。GPT 交接快照 `1d4c440b4284a1a6eef627881b9d5adf9bff633a`（父 `4d259b8`）同时已快进推至 `origin/main`；DeepSeek 文档 `a43be4d`、编号小修 `11b7e9e`、K11 修复 `23822a7`、K02 修复在其后。精确 HEAD 用 `git log -1 --format='%H %s' dev/deepseek` 核对；`main` 仍停在交接快照，不要 force push。
- **远程权限：** 已有公开仓库 `Sincuyang/life-workshop`，账号 `Sincuyang` 具备 admin/push；未新建私有仓库或改变可见性。所有交接/修复提交已实推。
- **接管现场：** GPT 留下 34 个修改 + 37 个未跟踪文件；DeepSeek 补 `.gitignore` 后保存 72 文件快照并保留 GPT 原工作，无回滚/删除。发现 0 字节旧 `.git/index.lock`（20:36:12），确认无 Git 进程后移到 `.git/index.lock.interrupted-20261226-203612.bak`，提交推送正常。旧文档落后于最后代码到 21:05，已纠正。
- **开发进展：** K11 客户端修复与自动回归已包含在 v0.4.0 APK，仍待真实 Worker/设备端到端复验、Worker 未部署、K11 未关闭。K02、K03、K05、K07、K10、K12、K13、K14、K15–K19 已修复并有相应回归/隔离浏览器/VM 验证。K05 事件独立副本快照标题/图标/完整正文/日期/结构化字段与图库压缩封面内嵌，加载期禁用入口；不保留 source/标签等绑定。K09 仍根因未知，已增强条件等待/拖动短让帧/截图错误诊断，修改后 `spaces` 首次通过，但需继续观察。统一结构化状态已升级为共享任务池/原子锁/租约/worktree/事件（D14–D15，替代 D13 单进行中限制）；其余决策见 D06–D15。

## 最近验证（DeepSeek，Node v20.19.0 / npm 10.8.2）

| 检查 | 结果 |
|---|---|
| `npm test` | 退出 0。依次运行原逻辑回归（含 K11 mock、K12/K13 规则、K03 Service Worker）、`restore-regression.cjs`、v2 `project-state-regression.cjs`（真实活跃 claim 隔离，结构/并发认领/租约接管/进度/事件/审查合并/intake）及 `module-registry-regression.cjs`（13 模块唯一路由、桌面/手机顺序文案、主入口、注册表消费）。输出 `Project-state v2 validation, lookup, atomic parallel claim, model routing, lease takeover, progress, messages, review/merge flow and intake passed` 与 `Module registry contract: 13 modules, unique routes, desktop/mobile order, labels, primary tabs and single composition root passed`。 |
| `node scripts/timeline-contracts.cjs` | 接管基线退出 0：288 组屏幕坐标 SVG 连线用例；未改主轴。 |
| `npm run typecheck` | K13 后及 K15–K19 批量修复后均退出 0，无类型错误。 |
| `npm run build -- --outDir artifacts/context/k02-build` | 退出 0，1833 模块；主 JS 1,158.62 kB（gzip 363.53 kB）、CSS 108.44 kB（gzip 22.91 kB）；仅有 >500 kB 警告，未改分包/未刷新 `dist/`。 |
| `npm run build -- --outDir artifacts/context/k12-build` | 退出 0，1834 模块；主 JS 1,158.88 kB（gzip 363.67 kB）、CSS 108.44 kB（gzip 22.91 kB）；仅有 >500 kB 警告，未改分包/未刷新 `dist/`。 |
| `npm run build -- --outDir artifacts/context/k14-build` | 退出 0，1835 模块；主 JS 1,163.37 kB（gzip 365.16 kB）、CSS 108.46 kB（gzip 22.92 kB）；仅有 >500 kB 警告，未改分包/未刷新 `dist/`。 |
| `node scripts/context.cjs check` | 退出 0：`25 files, local links, 10 skills, 14 named routes, schema markers and project-state OK`；同时校验 v2 共享状态结构、真实路径/任务引用/提交/事件/镜像索引。 |
| `node scripts/context.cjs audit` | 退出 0：`files: 233, lines: 30093, src: 135, staticReach: 135, review: [], possibleStaleHooks: ['data-tick']`；提示对应 K01，不替代业务证明。 |
| `npm run typecheck` / `npm run build` / `studio-smoke baseline`（K21） | 通过；注册表改造后 1839 模块、单 JS 1,164.83 kB（gzip 365.91 kB）、CSS 108.46 kB；临时 Vite 上真实 Edge `/studio` baseline 通过。仍完整版单包，未做变体构建。 |
| AI 导入容错（K22） | `npm test` 新增 `assistant-import-regression.cjs` 通过（标准/Markdown JSON、多平台代表性格式、合法转义保留、错误位置/原文保留、cards/parent/循环）；`typecheck`/`build`（1840模块、JS1,174.00kB/gzip368.99kB、CSS108.63kB）通过；真实 Edge `assistant-browser-smoke.cjs` 通过：截断错误保留原文→反斜杠+尾逗号修复预览→创建画布落库正文正确。 |
| 标准 `node --experimental-websocket scripts/studio-smoke.cjs` | K11 后首次失败于合成 WebM `readyState>=1` 超时，第二次退出 0，包含新增 `Studio payload limit guard passed` 与 `Studio smoke passed`（测试标题 500 万字符被拒、提示、输入回退旧值、IndexedDB 行长度未变）。 |
| 严格模式标准 `node --experimental-websocket scripts/studio-smoke.cjs`（K14 后） | 退出 0，原日期/自定义/画布/媒体/触屏宽度/蓝图/保存上限断言全部通过。 |
| `node --experimental-websocket scripts/studio-sync-smoke.cjs` | 退出 0，`STUDIO_SYNC_REFRESH_CHECK_PASSED`：外部写入改名并新增卡片后编辑器自动刷新并提示；随后本地改名保存，最终名称为“本机继续编辑”且卡片为 `local-card`、`remote-card`，未覆盖远端新增。 |
| `node --experimental-websocket scripts/studio-smoke.cjs spaces`（测试可靠性修改后） | 退出 0，`Creative checks passed`：条件等待播放进度、拖动短让帧后首次通过；K09 仍开放观察，不能据一次通过关闭。 |
| 扩展 `node --experimental-websocket scripts/studio-smoke.cjs spaces` | K11 后间歇失败于 `Page.captureScreenshot` 超时与人生树拖动断言，一次诊断重跑 `Creative checks passed`；K09 未关闭。 |
| `node --experimental-websocket scripts/restore-browser-smoke.cjs` | 退出 0，输出 `REAL_BROWSER_RESTORE_CHECK_PASSED`：全新临时 Edge profile，真实 IndexedDB merge 后 1 栏目/6 事件变 2 栏目/7 事件，恢复画布 2 幅、引用/艺术照片与 override/人物/市场副本正确；实际打开恢复画布渲染 6 卡、无运行时异常。 |
| `node --experimental-websocket scripts/studio-links-smoke.cjs` | 退出 0：输出 `STUDIO_LINKS_BROWSER_CHECK_PASSED`（K12）、`ASSET_USAGE_BROWSER_CHECK_PASSED`（K13）与 `COLLECTION_DELETE_BROWSER_CHECK_PASSED`（K07：删栏目/工作空间后各项设置、事件、容器消失，其它栏目 settings 保留）。 |

- **K11 证据范围：** `scripts/regression.cjs` 的 mock Worker 按真实上限拒绝；旧实现抛 `invalid_changes`，新实现预检报明确错误且不上传、不推进基线。标准浏览器脚本验证正常数据增长到超限被拒且本机行未变。旧超限逐步精简只测 helper 边界，其他 settings 写入者未逐个加保存前防护，但同步预检可拦截。真实 Worker/设备端到端待验。
- **K02 证据范围：** `scripts/restore-regression.cjs` 用内存表替身调用真实 `restoreBackup`：merge 后现有工作空间/栏目/画布/人物/档案/市场设置保持；新栏目 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*` 复制；卡片事件/人物/素材/文件引用、事件 `personId`/`studioId`、艺术方案照片/节点/override 键和素材重映射；失效引用不保留旧 ID；市场安装用新 ID 且分类/模板/图标指向副本、收藏去重；现有生日不覆盖、缺失时复制、设备偏好不导入、孤儿设置不落库、replace 原行为保持。`scripts/restore-browser-smoke.cjs` 进一步在独立 Edge profile 的真实 IndexedDB 上执行 merge 并实际打开恢复画布，6 张卡与引用标题正确、无运行时异常。K02 已修复；剩余补充覆盖（非已证缺陷）：含真实 Blob 的导出文件通过备份页导入、连续两次 merge、大数据/中断，不使用真实用户库。
- **K09 最新观察：** 标准模式首次失败于合成 WebM 元数据等待；扩展模式有 75 秒 `Page.captureScreenshot` 超时与树拖动 `Math.abs(pos.x-moved.x)>60` 失败，重跑可过。失败/重跑日志在忽略目录 `artifacts/context/*smoke*.log`，工件 `artifacts/visual/*-failed-run1` 等；根因未知，不能靠重试/删断言关闭。旧 Vite PID 24284 核对后停止；DeepSeek 启动了新测试用 Vite（检查时 PID 28012，仍在运行的后台任务），最终交付前应停止或交接。
- **未运行：** 真机安装/触控/安全区、旧版覆盖升级、PWA 离线升级、生产 Cloudflare Worker/同步部署、真实备份文件浏览器导入、真实用户库或旧 PowerShell UI 全量回归、自动像素差分。**v0.4.0 已实际完成 Android Gradle 构建、签名/元数据/内嵌资源校验并刷新 `dist/`**；此前 K02/K12/K14 隔离验证构建的“未刷新 dist”描述是历史状态。

## 有效实现范围（代表路径，不等于全矩阵）

- **主题画布：** 12 类主题入口；时间轴/自定义轴/自由画布、预设/空白、顺序/刻度、媒体与短 WebM、手绘、图层、多选/组合/复制、连线、裁剪/旋转/透明度/锁定/背景、刷新、触屏缩放、宽度适配、蓝图副本、横竖回跳及单条同步负载上限保护。标准脚本覆盖代表路径，未穷举全部模板/字段/颜色分支。
- **人生树与其他空间：** 14 类树模板逻辑几何；UI 可创建、点枝生长、自由/自动塑形、引用更新、非破坏移除；多个空间入口可进入；时间轴艺术有 13 主题、两套保存、控制点、播放及移动宽度。`spaces` 曾在隔离合成浏览器通过，稳定性受 K09 限制；K16–K19 的局部逻辑已修复并有回归/类型检查，未新增浏览器/真机交互验证。
- **备份与恢复：** 完整备份校验/导出、replace 整库恢复及本次扩展的 merge 设置/引用/安装历史副本（K02、D07）。K11 上限属于同步负载，不是完整备份大小上限；备份仍可能包含私人媒体。
- **前序能力：** 时间线、日历、洞察、素材/模板、内容库、Cloudflare 同步、PWA/下载中心；历史实现存在，逻辑回归覆盖部分，非全链路验收。

## 下一步优先级

1. **数据保留边界 K05：** StudioBox 副本只复制部分字段，特别是已有事件的 `coverAssetId` 媒体不随副本；先明确完整复制边界，再最小修复并做隔离回归。
2. **测试可靠性 K09/K10：** 间歇失败需阶段计时/条件等待/可诊断错误，不无条件重试；直接运行 `creative-checks.cjs` 空跑返回 0，应防 CLI 误用。
3. **K11 端到端复验：** 真实 Worker/设备部署验证；K14 若进一步做真双设备同步，可复用 `studio-sync-smoke.cjs` 场景；K02 的含 Blob 导出文件导入、连续两次 merge 为补充覆盖；K07 的未使用素材是否自动回收需另行明确。复杂 UI、时间轴交互、移动端整体体验、架构分包留给后续高级模型。
