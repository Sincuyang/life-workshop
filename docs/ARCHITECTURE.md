# 运行结构与变更影响

## 相机与手势 · 2026-12-29

TimelineCanvas 用手势起始倍率投影固定卡片，收尾时经 store.reprojectEventRects 提交。离散 setCamera(camera, true) 原子更新相机与投影，旧单参数调用只更新相机。viewportCards 只裁剪绘制集，完整事件仍供定位、时间刻度和艺术轴取色。touchGlide 用视觉帧积分，未引入新的持久化字段。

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

## 全览与演示双模式（K32）

本节记录当前实现，不把视图状态扩充成新的业务数据模型。K32 的公共模式词为 `CanvasViewMode = "edit" | "overview" | "presentation"`，定义在 `src/lib/canvasModes.ts`；K30 的 Timeline `/timeline?mode=showcase` 仍是独立展示方案入口。

### 模块与责任

| 模块 | 责任 | 不负责 |
|---|---|---|
| `src/lib/canvasModes.ts` | 模式词、模式说明、`ContentBounds/unionBounds`、屏幕矩形转世界、通用 `fitContentToViewport`、可读下限与 `fullyVisible` | 不理解 Timeline 事件、不读写 store、不修改相机 |
| `src/components/CanvasModeBar.tsx` | Overview/Presentation 共用控制条：模式标签、适配、缩小/放大、比例、提示、退出；带可访问名称与 `data-canvas-mode-bar` | 不保存模式、不计算相机；回调由宿主提供 |
| `src/features/timeline/timelineOverview.ts` | Timeline 专用纯投影：fixed/free 屏幕公式、重投影不变量、全部卡片+轴的范围、O(cards×迭代) 的 fit；不依赖 React/DOM/store | 不调用 store、不写事件 |
| `src/features/timeline/TimelineCanvas.tsx` | 绑定真实 store camera、Overview 快照/入口/fit/退出、事件渲染、pointer/wheel/touch、导航与持久化；展示方案沿用 K30 同一画布 | 不重复实现数学；Overview 不持久化临时相机 |
| `src/pages/Studio.tsx` | Studio 本地相机与模式状态机、唯一写入口、layout effect、ResizeObserver、内容测量、只读/可编辑行为 | 不借用 Timeline 的坐标轴/卡片模型，不改画布业务数据来切模式 |
| `src/pages/studio.css`、`src/index.css` | Studio 非编辑 chrome hide/fixed viewport、公共模式条样式与触控最小高度；Studio 内直接切换条复用公共条 class | 不写状态、不参与 fit |

### Timeline 相机、世界与屏幕

- 状态所有权是 `src/store.ts` 的 `camera:{zoom,panX,panY}`，横向使用世界→屏幕仿射 `screen = pan + world × zoom`；反向为 `world=(screen-origin-pan)/zoom`。真实横向轴范围 `AXIS.startX=220,endX=3180,y=720`。日期必须经 `coords.ts` 的 `dateToAxisX`，不要直接复制日期到像素公式。
- 轴线/SVG 在世界层由 `translate(panX,panY) scale(zoom)` 变换；`EventCard` 按同一相机投影，但卡片宽度/偏移由卡片视觉比例决定，不能把整个卡片当作普通世界矩形缩放。
- **fixedCardZoom=true（编辑用户偏好）：** `cardScreenScale=0.36`，屏幕外框 `left=panX+event.x×zoom`、`top=panY+event.y×zoom`、`width=event.width×0.36`。zoom 前后 `store.reprojectEventRects(from,to)` 让相对日期锚点的屏幕偏移 `δx=zoom×(event.x-dateX)`、`δy=zoom×(event.y-AXIS.y)` 保持不变；偏移是固定像素，不会随 zoom 缩小。
- **fixedCardZoom=false（编辑可读自适应）：** 不重投影，事件 `x/y` 是世界位置；`S(z)=clamp(1.15z,.36,.82)`，屏幕外框 `left=panX+x×z`、`top=panY+y×z`、`width=event.width×S(z)`、`height=event.height×S(z)`。
- **Overview 的有效策略：** 只读同步 `isFixedScaleActive()`/本地 `effectiveFixedCardZoom=fixedCardZoom&&!immersive` 决定行为；进入 Overview 不调用 store 的持久化 `setFixedCardZoom(false)`，不重投影、不写事件坐标。所有原生 wheel、pinch、卡片/时间调整边界、zoom/fit、Quick Create、导航 commit 都读有效策略，避免只有渲染切 free 而交互仍按 fixed。
- `timelineOverview.ts` 的投影输入只包含当前筛选/聚合后实际可见卡片和完整真实轴安全范围。free 用世界 x/y/w/h；fixed 用日期锚点×z+恒定屏幕 δ 和固定屏幕宽高。边界相对 pan 表示为 `minLeft/maxRight/minTop/maxBottom`，轴额外带描边/刻度安全带。HUD、Today 标签与模式栏不是内容边界。
- `fitTimelineOverview` 在可用视口（默认 inset top68/right24/bottom24/left24）内求满足宽度和高度约束的最大 `z∈[.08,1]`；正常数据下 extents 随 z 非减，使用 56 次二分，然后 `pan = inset+可用区中心偏移 - 相对边界中心`。可读下限仍放不下时保持 `.08`、居中整个包围盒并返回 `fullyVisible:false, limiting:"readability"`；不能把 pan 推到内容全部离屏。fixed 模型的不可缩放偏移可以数学上不可容纳，因此生产 Overview 临时用 free 投影；fixed 仍由纯函数正确计算并测试，不声称所有 fixed 内容可整体适配。

### Timeline 模式状态与恢复（已提交 K30 之后、K32 未提交增量）

- Overview 复用原 `immersive` 状态并加 `data-canvas-mode/data-canvas-overview`；Presentation 复用 K30 `showcase`，其根也建立全屏与 `data-canvas-mode="presentation"`。编辑模式的旧工具、Profile、检查器、导航等照常。
- `overviewReturn` 只保存在内存：原 `camera/panel/quickCreate/quickTitle/selectedEventId/selectedIds/viewport`。首次进入建立；进入用 `useLayoutEffect` 在最终 DOM/viewport commit 后调用纯 fit 并 **一次 setCamera**，不再用多帧 rAF/定时器决定最终值。Overview 中禁止 `persistCamera/persistEventRects`，保留原 store 相机作为返回快照。
- Overview 临时隐藏水平 footer（导航），这样 fit 不会因 footer 显隐改变 viewport 高度；工具栏提供拖动、滚轮/触控、加/减、Fit、退出。ResizeObserver 在 Overview 中只更新记录的 viewport，不对相机做中心补偿；退出先恢复进入前记录的 viewport 与 camera、panel/selection/quick-create，再恢复原工作状态，store fixed 偏好从未修改。普通 Edit resize/固定卡片重投影/profile 导航保持 K29 行为。
- 纵向 Timeline 当前只隐藏编辑 chrome、保留原生上下滚动并显示“纵向时间线可上下滑动浏览”提示，不做完整列表自动 fit。这是已登记的 K32 范围限制，不是横向 fit 的替代证明。
- 旧 Timeline navigation/camera/card坐标逻辑不改；K32 的更改在方案层把 Overview 的取景从错误地把固定屏幕偏移除 zoom 改为上述分模式模型。K29/K30/K31 的既有测试仍保留。

### Studio 相机、内容测量与状态机

- Studio `Editor` 的相机是组件本地 `{x,y,z}`（每个活动作品 Editor 挂载独立），不是 Timeline `camera` 也不是 DB 业务字段。世界→屏幕同样是 `screen=pan+world×z`，指针反算用 `world=(screen-sceneOrigin-pan)/z`；wheel/pinch 围绕指针/双指中点缩放，拖动空背景平移。
- **唯一权威写者：** React 的 `cam` 只镜像渲染；`camRef.current` 是同步权威。唯一 `commitCamera(nextOrUpdater)` 负责同步更新 `camRef.current` 再 `setCamState(next)`；直接值和函数式更新都读取最新权威值。滚轮/pinch、平移、节点拖动后机位、fit/排列、临时 Draw、普通 resize 补偿和退出恢复都只能走它。`viewModeRef.current` 同理由唯一 `commitViewMode` 同步，比 React viewMode 更早、事件闭包不读旧 state。不要在 render 中回写 ref，另建 `setCam`/直接改 ref 会重新引入多 writer。
- `studioContentBounds`：以实际 `[data-leaf]` 的 `getBoundingClientRect`、scene rect 和 `camRef.current` 转成世界范围，再并入 map `[0,2000]×[0,1000]` 与 axis 的显式外扩。`fitContentToViewport` 用 `.08..1` 与 top64/right24/bottom24/left24 求最终相机。因模式切换不再用 CSS transform 过渡，fit 测量的 DOM 是最终相机态，不会读动画中间矩形。
- **事务：** `modeTransactionRef` 是单调 token。`enterCanvasMode`（同模式幂等）取消正在进行的拖动；首次编辑→非编辑保存 `modeSnapshot={camera,viewport,panel,ids,multi,tool,ai}`；Overview↔Presentation 保持同一原 Edit 快照。每次切换递增 token、`modeFitRequestRef=token`、清空非编辑工具/面板；`useLayoutEffect([viewMode])` 校验 token，测最终 stage，`fitModeCanvas(token)` 再次校验后才提交 fit camera。旧的已排队 fit/恢复 token 不匹配即丢弃；当前没有 rAF/timer 用于模式相机。
- **退出：** `exitCanvasMode` 取走并清空快照、递增 token、清 `modeFitRequestRef`、设 `modeRestoreRef={token,snapshot}`、同步 `commitCamera(saved.camera)` 并恢复 panel/ids/multi/tool/ai，然后 `commitViewMode("edit")`。layout effect 测最终 stage、写回 `stageSizeRef`、消费该 token；若期间 stage 尺寸相对快照变化，只用 `(new-old)/2` 对原 pan 一次补偿以保持视觉中心，然后清 restore token。
- **ResizeObserver：** 记录 `stageSizeRef`；只有 `viewModeRef.current==="edit"` 且无有效恢复事务时，才把半尺寸差一次加到 `camRef.current`。非编辑模式/恢复中不写 camera。退出时 layout effect 已把 stage 最终尺寸写入 ref，observer 随后算得 dx=dy=0；observer 若先于 layout effect 到达也只记录/返回。被 React 合并的同 tick enter/exit 若没有实际布局变化，下一次真实 editor resize 会识别待恢复尺寸等于原 viewport 并清掉已取消事务，不能永久屏蔽普通补偿。
- `commitCamera`/`commitViewMode` 不写 Dexie；模式、相机、快照均为会话内存状态，刷新会回到 Edit，项目业务数据只在原有 `save/update` 路径保存。Overview 允许在 Studio 直接拖卡片，沿用原编辑保存路径；Presentation `begin` 清掉命中 id，拖在卡片上也只是平移相机，键盘编辑/Delete 不执行，属性面板不重开。**此只读性是相机/输入模式约束，不是新增权限或加密。**
- K32 移除了旧 `pendingCameraRestore/postExitCamera/modeTransitionTimer`、70/330ms 延时恢复、rAF mode fit 与 CSS transition；不要再加定时器补偿 ResizeObserver。平滑模式动画暂缓，后续若做应是独立视觉层（不写权威 camera）。Studio 内第二行 direct switch 仅复用公共样式，未改共享组件 API。

### K32 回归边界

- 纯函数：`canvas-modes-regression.cjs`（通用 fit）与 `timeline-overview-regression.cjs`（renderer-equivalent free/fixed、不变量、矩阵与不可容纳 fallback）；均纳入 `npm test`。
- 真实 Edge：`timeline-overview-browser-smoke.cjs`（桌面+390×844 Timeline fit/导航/恢复/编辑 fixed 回归）与 `studio-modes-browser-smoke.cjs`（67 checks，Edit↔Overview/Presentation、直接切换、快速事务、退出后拖/缩、自动保存、面板/选择/工具、普通 resize、ResizeObserver、移动 390×844）。既有 `studio-smoke.cjs` 继续验证拖线/分组/Blueprint/媒体等。自动测试为桌面 Edge+CDP 移动模拟，不等同实体 Android/触屏惯性。
- 已知未解决与验证限制集中登记在 [KNOWN_ISSUES](KNOWN_ISSUES.md#k32-收尾登记--2026-12-27)。架构约束不能据此宣称移动栏视觉、全部纵向概览或模式动画已完成。

## Explore 探索空间（K36）

- **路由/装配：** [ExplorePage.tsx](../src/pages/ExplorePage.tsx) 经 `modules/registry.json` + `registry.ts` 注册到 `/explore`，沿用 AppShell。桌面侧栏加入“探索”；移动底部 primary 仍是原首页/记录/时间线/资料库+工作空间五项，探索从完整移动抽屉进入。
- **模型：** [explore.ts](../src/lib/explore.ts) 是纯函数：六视图枚举、去重关联 key、预览 add/remove、数量、搜索/排序、由现存真实数据 ID 构建初始主题。主题类型仅内存原型，不写入 types、Dexie、Worker、备份、同步或全局回收站。
- **状态所有权：** ExplorePage 模块级 Map 按当前栏目保存预览主题；SPA 内导航可保留，整页刷新重置。主题快照含名称、介绍、封面引用、直接成员 refs `{kind:event|asset|work|plan,id,collectionId?}`；不入项目或资料库原件。
- **真实只读源：** 当前 activeCollectionId 的事件；store.assets/assetUrls/assetRefs 的全局资料；store.importantEvents；用已有 Dexie `studio.v1.<collectionId>` liveQuery 读取的 Studio 作品（只取 id/name/mode/cards/style）。事件媒体复用 `resolveEventMedia`，计划复用 importantKindLabels/countdownFor。空数据不生成虚构记录；初始建议主题只在对应类别真实记录存在时出现，成员均引用这些现存 ID。
- **六视图读取映射：** 概览显示成员真实标题/图像/描述和统计；时间按成员 event.date 排序并打开原 EventDialog；相册合并成员事件封面/附件与直接 image/video 素材，按显式 assetId 去重（同一占位插画 URL 的不同记录不误合并），视频以只读预览；内容是成员 event 与直接文档/附件；计划显示成员重要事件（upcoming/ongoing/past）及未来/特殊事件（done 须原 completed 标记），不改完成状态；画布只列当前栏目直接关联 Studio work，打开 `/studio?board=<id>`。
- **写边界：** 创建/编辑/移除复用 useAppStore.openEditEvent 打开原记录编辑器；素材跳 `/library?asset=id`，作品跳 `/studio?board=id`。Explore 自身只改内存主题；没有原件删除、回收、导入、持久主题、迁移或同步代码。删除预览只移除内存主题/关联，界面明确说明原件不变。
- **样式/组件：** [explore.css](../src/pages/explore.css) 全部 `.explore-*` 作用域，复用 `.home-surface` 青绿/暖灰白语义变量、共享 Button/Dialog、Lucide、回退输入/焦点规则。未改 Home/Library/Timeline/Studio 业务或 CSS。移动复用底部导航、桌面/平板两列或三列封面网格；创建/选择为底部 sheet。
- **验证：** [explore-regression.cjs](../scripts/explore-regression.cjs) 入 npm test；[explore-browser-smoke.cjs](../scripts/explore-browser-smoke.cjs) 真实 Edge 桌面 1440×900、粗指针390×844/320×568/平板820×1180/横屏844×390，创立/搜索/排序/空态/六视图/预览选择取消去重/移出/编辑/删除/打开真实作品/无原件写入/五入口导航。详见 TESTING。

## K38 · Explore 本地持久化（第一阶段）

- **数据边界：** src/db.ts 从 v10 升到 v11，只新增 exploreThemes、exploreMemberships 及索引；旧表/旧记录不回填。src/types.ts 增加持久记录与最小墓碑类型；src/lib/exploreRecords.ts 为无依赖的纯规则（唯一关系键、确定性 SHA-256 ID、排序键、可读/墓碑识别）。不修改 D1/Worker、同步 allowlist、BackupPayload 或原件表结构。
- **写入口：** src/lib/exploreRepository.ts 负责 create/update/archive/unarchive/softDelete/restore/purge/add/remove 与只读 catalog。写方法在事务内检查当前 workspace 与真实原件归属/存在性，调用方不能传 accessScope；event/work 必须同空间，asset/plan 由适配层定为 global 且必须显式加入。add 按关系键幂等，重复 no-op，移除只写 removedAt，re-add 复用原 ID。purge 仅允许回收站主题，把两表行改脱敏墓碑。原始内容绝不因任何主题操作被写入或删除。
- **读取/接入：** src/features/explore/useExploreCatalog.ts 的 liveQuery 只在当前 workspace 查询两表；readExploreStudioWorks 实时读取当前空间各栏目的 studio settings。K36 页面不再有 exploreMemory/自动初始假主题；新增主题/已归档/回收站三个本地书架、编辑/归档/软删/恢复/永久清理、明确失效面板。切 workspace 由 key 重挂并清暂存；跨栏目的原事件/作品打开前切到其真实栏目。六视图、暂存选择与底部 sheet 布局保留。
- **安全/引用：** src/lib/assetUsage.ts 的 findExploreAssetUsage 只读检查保留主题的有效 asset 直接成员与封面。src/store.ts 的 deleteAsset 拒绝该素材，deleteEvent 的孤立清理跳过被保护资产；AssetLibraryPage 的用途/禁用提示同步显示探索主题引用。被删除事件/计划/作品保留关系并显示 invalid，不重建。主题无关的硬删除、作品回收、权限系统均未改。
- **验证入口：** scripts/explore-persistence-regression.cjs（纯规则/引用），scripts/explore-persistence-browser-smoke.cjs（临时 Edge profiles，含合成 v10 升级和完整桌面/移动流程）；旧 explore-browser-smoke.cjs 仅转发到新验收。详见 TESTING/KNOWN_ISSUES。

## K40 · 测试与交付工程层

- 正式代码仍在 src；回归与浏览器 harness 就地保留 scripts；固定媒体夹具集中 scripts/fixtures；报告与截图只写被 Git 忽略的 artifacts/。不引入 Vitest/Playwright/ESLint 依赖，不搬迁历史脚本，不修改业务运行路径。
- scripts/run-verified-check.cjs 是无依赖命令 runner：顺序子命令、完整 stdout/stderr、报告JSON、Git/Node/平台/耗时/计数/退出码。浏览器检查仅在5173空闲时启动并关闭自有 Vite（strictPort）及临时 Edge profile；已有本机 app server 可识别复用且不终止它。runner用于本地一致入口和CI，不替代各模块断言。
- .github/workflows/ci.yml：ubuntu verify读锁安装后类型/逻辑回归/上下文/构建；windows-latest浏览器Explore本地持久化回归；最后仅人工或main push生成候选artifact与SHA清单，无部署动作、无写权限。GitHub Pages/部署环境仍不存在，正式发布需另行确认。
- 错误分类/验收/报告统一规范见TESTING；KNOWN_ISSUES记录K38.1真实产品CSS回归被门禁排除的边界；远端Actions未触发，无云CI/CD通过声明。

## K44 · 自动回忆播放的单一时间源

src/lib/memoryPlayback.ts 是纯函数：以日期键（UTC公历验证，周范围周一至周日）构建帧，不读系统时钟、不改输入。MemoryPlaybackPlan frames有itemIds/startMs/endMs/photoCount/日期范围；locateMemoryPlayback把单一elapsedMs映射到frameIndex/offset/帧内进度/总进度/ended，超界clamp。ArtDesk只保留一个requestAnimationFrame时钟（elapsedRef同步实际状态，暂停/拖动/上下项/模式变更重置或暂停），进度条value、日期标签、主照片、周拼贴、标题、计数均由该时钟对应的frame派生；原setInterval序号轮播删除。ArtScene维持原艺术可视化；不改Store/DB/Repository数据合同。

## K45 · 展示模式自动回忆 · 2026-12-27

TimelineCanvas 展示栏打开 MemoryPlayer，底层画布保留挂载并在回忆期间暂停水平视口尺寸处理。playbackPlan 只读事件、重要事项、素材及关联，按 ID 去重并计算展示和空白过渡区间。复用 memoryPlayback 的周边界和按帧起止毫秒二分查找，ArtDesk 固定帧长合同不变。播放时间驱动相机与媒体序号，PlaybackStage 复用 coords、memoryProjection 和 adaptiveScale，用同一单调路径反解拖动位置。无数据迁移、持久化或同步变更。
