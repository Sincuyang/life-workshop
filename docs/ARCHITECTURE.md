# 运行结构与变更影响

相对路径从 Git 根开始。表关系看 [数据模型](DATA_MODEL.md)，路由清单看 [功能清单](FEATURES.md)。依赖版本以 package-lock.json 为准。

## 运行链

- Vite 8、React 18、TypeScript、React Router 7。`src/main.tsx` 初始化 PWA 支持，StrictMode 和 BrowserRouter 包住 App。`src/App.tsx` 等待 Zustand 初始化、展示错误、切主题并挂 CloudSyncRuntime。AppShell 管导航、工作空间与共用弹窗。副作用注意重复挂载与清理。
- `src/store.ts` 是多数操作入口。初始化和 refreshFromDb 从 Dexie 读表，按 Blob 重建 URL 并释放旧 URL。拖动中的内存更新与结束时落库分开。直接写库要检查消费者使用 store 快照还是 liveQuery，不能只看当前页变化。
- `src/modules/registry.json` + `src/modules/registry.ts` 是完整版的唯一模块组合根：集中模块 id、路由、标题/副标题、图标与导航顺序/可见位置；`App.tsx` 生成路由，`AppShell.tsx` 生成桌面导航、手机底部主导航与手机抽屉菜单，页面组件只在 registry.ts 静态导入。当前仍是完整版单包，未做多变体或运行时隐藏；新增页面/改标题/改导航只改注册表，公共行为用 `npm test` 的 `module-registry-regression` 验证。store/domain 解耦是后续高风险阶段（D16）。
- AI 助手增量链：`Assistant.tsx` 只负责选中节点动作/提示词/预览；`assistant.ts` 的 `selectedContext` 给局部上下文、`draftFromData(...scopeRootId)` 强制变更归属，`placeNewNodes` 只摆新增节点并保留旧坐标，返回 `{board,changes,repairs,stats}`；`Studio.tsx` 的 `applyAssistant` 经既有 `update/save` 写当前 Project 与 undo 历史。撤销/重做只是两层内存 Project 快照，不改变 Board/Card schema；旧 `draft/extract` 保留。聚焦、折叠、语义缩放、智能布局、进度与大型性能仍是 K24–K27 未实现。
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
