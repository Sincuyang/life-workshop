# 运行结构与变更影响

相对路径从 Git 根开始。表关系看 [数据模型](DATA_MODEL.md)，路由清单看 [功能清单](FEATURES.md)。依赖版本以 package-lock.json 为准。

## 运行链

- Vite 8、React 18、TypeScript、React Router 7。`src/main.tsx` 初始化 PWA 支持，StrictMode 和 BrowserRouter 包住 App。`src/App.tsx` 等待 Zustand 初始化、展示错误、切主题并挂 CloudSyncRuntime。AppShell 管导航、工作空间与共用弹窗。副作用注意重复挂载与清理。
- `src/store.ts` 是多数操作入口。初始化和 refreshFromDb 从 Dexie 读表，按 Blob 重建 URL 并释放旧 URL。拖动中的内存更新与结束时落库分开。直接写库要检查消费者使用 store 快照还是 liveQuery，不能只看当前页变化。
- `src/modules/registry.json` + `src/modules/registry.ts` 是完整版的唯一模块组合根：集中模块 id、路由、标题/副标题、图标与导航顺序/可见位置；`App.tsx` 生成路由，`AppShell.tsx` 生成桌面导航、手机底部主导航与手机抽屉菜单，页面组件只在 registry.ts 静态导入。当前仍是完整版单包，未做多变体或运行时隐藏；新增页面/改标题/改导航只改注册表，公共行为用 `npm test` 的 `module-registry-regression` 验证。store/domain 解耦是后续高风险阶段（D16）。
- AI 助手增量链：`Assistant.tsx` 只负责选中节点动作/提示词/预览；`assistant.ts` 的 `selectedContext` 给局部上下文、`draftFromData(...scopeRootId)` 强制变更归属，`placeNewNodes` 只摆新增节点并保留旧坐标，返回 `{board,changes,repairs,stats}`；`Studio.tsx` 的 `applyAssistant` 经既有 `update/save` 写当前 Project 与 undo 历史。撤销/重做只是两层内存 Project 快照，不改变 Board/Card schema；旧 `draft/extract` 保留。聚焦、折叠、语义缩放、智能布局、进度与大型性能仍是 K24–K27 未实现。

## 统一画布能力：实际分层与结构配置

人生工坊是综合可视化创作平台，人生树只是 `Board.mode` 的一种结构；视觉主题 `Style/skins` 独立于结构。不能把树形父子约束、单根要求或六种分支动作强加给所有画布。

| 层 | 当前所有者 | 已共享/已实现 | 尚未完成的统一能力 |
|---|---|---|---|
| 数据层 | `types.ts`、Dexie `db.ts`、`Board/Card/Wire/Source/Branch`、`blueprint/readBoard` | 共同 Card 数据、位置、日期、素材、字段引用、wires、主题样式；版本/坐标/日期/父引用校验 | 可选成长状态/通用进度、跨结构统一关系模型（K26，未实现）；不因画布类型改 schema |
| 画布核心/编辑 | `pages/Studio.tsx`、`StudioTools.tsx`、`StudioBox.tsx`、sync K14 保存保护 | 新增/编辑/复制/删除、单选/多选、拖拽、平移缩放/全览、素材、统一 AI 导入/预览/应用、K23 撤销/重做、Project 历史 | 框选、通用聚焦视口栈、折叠树状态、语义缩放、视口裁剪（K24/K27，未实现） |
| 结构/布局 | `lib/studio.ts` 的 `modes/layout/axisLayout`、`lib/lifeTree.ts`、`lib/canvasProfiles.ts` | 8 种现有 mode；树形/轴/旅程/故事/自由/放射各有布局；`canvasProfileFor(mode)` 给 AI 的 scope、promptRules、example、actions | 统一智能布局/碰撞/局部更新、按结构 capabilities 驱动的工具启用、未来思维导图/知识关系图等（K25/K24，未实现） |
| 主题/渲染 | `skins/Style`、`TreeBranches`、`ArtScene`、`StudioLine`、`axisArt` | 藤蔓/樱花等主题与画布结构分离；树用枝干/花叶，轴用线条/节点等；现有主题可切换不改节点数据 | 成长状态在藤蔓等主题上的非纯颜色表现（K26，未实现）；新主题不应复制编辑器 |
| 交互/界面 | `pages/Studio.tsx`、`pages/Assistant.tsx`、`AppShell`、mobile touch/camera | 共同节点选中/编辑/AI 流程与导入修复；移动端现有手势和底部/上下文工具 | 统一节点菜单、移动上下文工具栏、聚焦返回、批量折叠入口、三端完整体验验证（K24/K25，未实现） |

`src/lib/canvasProfiles.ts` 是**结构能力配置**而非新编辑器：当前 `人生树` = hierarchy/subtree；其余实际 mode 归为 timeline、journey、free、radial、story、growth、custom-axis，`scope` 均为 selection。每个 profile 声明 summary、约束提示规则、示例和动作；Assistant 仅按当前 mode 读取，不再自己硬编码树形规则/动作。树动作需 `nodeOnly` 且新增/修改/删除限选中子树；其他结构只要求既有节点修改/删除限于选中节点，允许新增相关卡片且不强制 parent/唯一根/日期/顺序。所有例子由单测送入原 `draftFromData/readBoard` 验证有效。主题和布局算法仍由原所有者负责，不在本步重写。

已实现的通用能力要优先复用：AI 解析/修复/预览/删除确认/历史由所有 mode 共用；坐标与保存校验共用；树的自然生长仍是树专属算法，铁路轨道等仍是主题表现。规划中的 K24–K27 已按统一画布范围更新：聚焦/折叠/语义缩放按结构启用；布局/移动交互跨结构共享；状态/进度可选且不强制普通节点；性能覆盖多种大型画布。未来新增结构只需补结构约束、布局、渲染、特有交互、能力 flag 与 AI prompt/example，不得复制整套编辑器。
- `src/db.ts` 管索引、升级、初始数据。`src/types.ts` 定义多数记录，画布与蓝图在 lib 各有独立类型。`src/backup.ts` 管导入导出。`src/sync/cloudflare.ts` 管变更和冲突，Worker 在 cloudflare-sync，部署独立。
- Tailwind 3、CSS 变量、Radix Dialog、Lucide。画布混合 HTML 卡片与 SVG 图层。Android 壳入口 MainActivity 继承 BridgeActivity，Capacitor 7 从 dist 同步。Web 生产注册 public/service-worker.js，原生入口走注销和清理缓存分支。开发态和安装态需分开验证。

## 改动前沿调用链查找

| 入口 | 主要实现 | 需要回看的消费者 |
|---|---|---|
| pages/TimelinePage | features/timeline/TimelineCanvas 协调相机、筛选、指针、聚合和选中；VerticalTimeline 按日分组 | EventInspector、重要事件层、AppShell 的触屏导航 |
| 横轴几何 | coords、adaptiveScale → TimelineScaleOverlay；TimelineSvg 负责假期区间与命中等；CardLinks 单独画屏幕连线 | EventCard、固定尺寸重投影、活动气泡、定位、拖动 |
| 记录 / 素材 | JournalPage、EventDialog、CardTemplateLibrary → store.createEvent 或编辑入口 | 主页、搜索、图库、分析、备份、同步 |
| 分类 / 模板 | MaterialsPage → CategoriesPage、TemplatesPage、Market；lib/market 写事务并刷新；catalog、useCatalog、toolboxData 提供可用素材 | 时间轴与 StudioBox，EventContentWorkspace 实例与内容库 |
| 画布 | pages/Studio 管相机与作品，lib/studio 管布局和格式，StudioLine 绘线 | settings、作品副本、Assistant 和主题应用 |
| AI 辅助 | pages/Assistant → lib/assistant → lib/studio 或 lib/blueprint | 画布另存和 Market 安装。外链、剪贴板与本地解析分开 |
| 洞察 | pages/InsightsPage → analytics/timeAnalysis | 活动区间、心情、专注度和日期口径 |

## 审查方法

`node scripts/context.cjs audit --map` 扫描 Git 可见源码，按 TypeScript 静态 import 建图。动态加载、跨页面存储键、CSS 选择器、运行时分支和服务器协议需要另查。改动前用 `git grep -n 关键字 -- src scripts cloudflare-sync`，另外核对未跟踪文件。构建产物及历史预览不得反向充当源码。

## 时间轴导航边界（K29）

- 纯模型：`src/features/timeline/timelineNavigation.ts` 将横向 camera 与纵向原生 scroll 归一化为同一 `TimelineNavigationMetrics`（contentSize/viewportSize/offset/maxOffset/progress/viewportRatio），并负责水平 camera offset 反算和方向步长；不包含 React/DOM。
- 共享 UI：`TimelineNavigator.tsx` 同一组件提供横向/纵向轨道、可拖拽滑块、可按住方向箭头、键盘 Home/End/PageUp/PageDown、禁用/按住状态。`ElementTimelineNavigator` 只观察纵向真实滚动元素的 scrollHeight/clientHeight/scrollTop，避免滚动事件驱动整个事件列表重渲染。横向导航在 `TimelineCanvas.tsx` 连接 `camera.panX` 与 `setCamera/persistCamera`（固定卡片模式继续调用既有 reproject）；纵向导航改变真实 `scrollTop`，沿用既有 `verticalTimelineScrollTop` 持久化。
- 视口边界：横向显示条件 `viewportWidth/zoom < AXIS.endX-AXIS.startX`，滑块比例同上；缩放只改变该比例，不把 zoom 当作进度。导航 footer/纵向 rail 占布局空间而非盖在内容上；导航显隐带来的纯高度变化不会取消 TodayControl 的相机动画。纵向方向切换/定位用锚点日期跨帧稳定，用户交互取消待执行定位。
- 今天标识：`TodayControl.tsx` 复用原按钮并导出 `TodayMarkerHorizontal`（屏幕坐标 overlay，细线 z3 在卡片 z4 后面，pointer-events none）与 `TodayMarkerVertical`（插入日期列表的独立行）。`TimelineCanvas.tsx`/`VerticalTimeline.tsx` 使用 `useTodayKey`（分钟/focus/visibility 更新）与真实 `dateToAxisX` 坐标；不改 Card/Event/DB schema。跨端真机和超大量事件性能仍是后续 K27/现有 K04 范围。
## 个性化展示模式与方案（K30）

- 数据结构/纯逻辑：`types.ts` 的 `PresentationDisplayConfig`/`PresentationBackgroundStyle` 等可选扩展；`src/lib/presentationSchemes.ts` 提供旧记录默认值、v1 修复/归一化、五个风格模板、作用域/默认方案解析、只读事件过滤、主题/纯色/渐变/图片背景 CSS 计算与方案色块。
- 入口/UI：`TimelineCanvas.tsx` 读取 `mode=showcase`，桌面 active canvas toolbar 与移动 `MobileTimelineControls` 的“展示模式”按钮进入；`data-showcase-bar` 提供返回编辑、方案切换、打开 `PresentationDialog`（改为方案工作室）、今天和缩放。展示模式隐藏原编辑工具/Profile/检查器（`TimelinePage.tsx`）/纵向 TodayControl 重复行与增改按钮；`onPointerDown` 卡片不编辑、空格拖动画布，键盘编辑快捷键禁用，返回后恢复原编辑界面。`PresentationDialog.tsx` 使用本地草稿+`onPreview`，显式保存当前/另存/复制/重命名/删除/默认/新建；切换/保存触发 store。
- store：`updatePresentation(patch,id?)` 支持指定 id；`savePresentation(name, source?)` 负责新 id 与当前 collection/view scope；`deletePresentation` 清理默认映射；`presentationDefaults` + `setDefaultPresentation` 持久化 settings；`refreshFromDb` 后用纯解析得到目标方案视图。原始事件数据表与数据库版本不变。
- 渲染复用：`TimelineCanvas` 将 `visualPresentation`/`effectivePresentation` 传给同一 EventCard、TimelineSvg/ScaleOverlay、VerticalTimeline；扩展背景/轴/节点/刻度/今天样式、卡片底色/边框/半径/阴影/密度、普通和图片卡片的显示内容与图片 fit/ratio/size/radius/density；纵向 list gap 使用 display.card.gap。横向位置保持，展示布局通过原 orientation 设置切换，编辑预览取消时恢复原方向。
- 测试：`scripts/presentation-schemes-regression.cjs` 纳入 `npm test`；真实 Edge `scripts/presentation-mode-browser-smoke.cjs` 见 TESTING.md。
## 记录页连续滚动日历（K31）

- `src/lib/calendar.ts`：保留原 `monthCells/adjacentMonth`，新增 2000–2100 月轴索引/反向月份/中文标签、固定 `CALENDAR_MONTH_HEIGHT=360`、`calendarMonthAtScroll`（视口顶部 64px 阅读线）、`calendarVisibleWindow`（首尾钳制、overscan 边界）和范围枚举，均为纯函数。
- `src/features/journal/JournalCalendar.tsx`：真实 `overflow-y:auto` 容器内放一个总高度虚拟 spacer，绝对定位挂载窗口内月份；每个 section 固定360px，42格固定六行（确保月份位置可预测），标题/事件照片/心情/重要符号/日期选中仍复用原 `days/images/studioPhotos`。`onScroll` 仅 requestAnimationFrame 一次更新 viewIndex/range；ResizeObserver 更新窗口/尾部；初载定位今天月，今天按钮仅滚动并确保今天格在视窗（短视窗再微调但不超过本月）；年月跳转是年份2000–2100/月1–12的选择弹窗，只移动浏览而不改选中日期。点击某天继续调用原 Journal `show(date)`，新增/编辑/保存/取消/脏稿保护原流程未复制。
- `JournalPage.tsx`：旧左右按钮/type=month/星期行/`journal-month` 单月/横向 touch 逻辑移除，换成 `<JournalCalendar ... onSelectDate={show}/>`；studio photo liveQuery 不再只取当月，改为当前 collection 的全部已关联记录（可视月份才渲染），`load` 不再切月；底部提示更新。“事件编辑”通用 `EventDialog`、重要事件/Bond/Profile 等其它日期输入未改。
- CSS：`.journal-page` 改为固定视口网格（外 overflow hidden），新增 toolbar/weekdays/scroll/month heading/grid；移动端沿用原 day 样式并保持约45px 高天格、触控纵向原生惯性。