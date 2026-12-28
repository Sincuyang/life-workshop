# M4 · 拍摄日分组与记忆时间线

2026-12-28 · IN_PROGRESS，M3 已验收，M4 等待人工体验。K76–K79 为独立 task/Kxx 工作树，HEAD 5aef9b9。16 个代码与测试文件及本交接均未提交，未同步主区或部署。

## 体验与接手

1. [导入整理](http://127.0.0.1:5205/library?section=import) 选两天的照片及无日期素材。按拍摄日预览，试合并、拆分、移动及撤销。无可靠日期留在待整理。确认前不生成事件。
2. [记忆时间线](http://127.0.0.1:5205/timeline?memory=1) 可新建时间线，选择新事件所属栏目，或把照片关联到已有事件。已有事件加入当前线须明确勾选。移出最后一个成员后本线仍为空，事件、拍摄日及原件不动。
3. [相册与时间线](http://127.0.0.1:5205/library?section=albums) 绑定相册后再次选片。相册不自动加事件。试切换横纵、严格与均匀排列，拖动、缩放、展开密集日期、筛选并返回原栏目编辑。原 /timeline 编辑器保留。
4. [5221 独立联验](http://127.0.0.1:5221/timeline) 比 5205 多 K81 纵向新增按钮避让及 K85 删除提示。两端口数据隔离。5205 沿用 M3 浏览器来源，建议临时配置体验，避免动到个人资料。

## 改动及依赖

- K76 在 memoryGrouping、MemoryGroupingPanel 生成可调整建议，按保存的当地日排序。K77 在 storyProjection、StoryAxis 做独立相机、分层聚合和可见窗口。K78 在 groupingRepository 重新核对原件、栏目、相册成员、事件与版本后，一次写入事件、引用和时间线成员。拒绝冲突或过密批次，避免半写入或二次确认重复创建。
- K79 的 MemoryLineWorkspace 与 storyScope 组合成员、视图、分类、人物、日期、关键词和方案，接入 TimelinePanel、ImportPanel、MemoryLibraryPage、TimelinePage。方案复用内容显隐、筛选和轴色。未重写专业编辑器、数据库、同步或播放。
- 服务目录为 K79 的 `artifacts/m4`。先复制已验收 K75 的 `artifacts/m3`，核对 K79 的 `artifacts/m4-baseline.json` 中 4 个原文件摘要，再按 jobs 顺序叠加 K76–K79 所列文件。单个任务树不含全部未提交依赖。重启在服务目录执行 `npm.cmd run dev -- --host 127.0.0.1 --port 5205 --strictPort`。5221 对应 `artifacts/m4-touch`。后续集成应比对文件增量，保留其他会话现场。

## 回归与限制

- 5205 候选 `npm.cmd run typecheck`、`npm.cmd run build`、`npm.cmd test`、`node scripts/context.cjs check` 通过。构建仍提示大分块。另跑 `node scripts/<名称>-regression.cjs` 的 memory-grouping、story-projection、grouping-transaction、story-scope 通过，含三时区、132 组几何、过密回滚和重试。原连线契约 288 例通过。
- 设置 LW_TEST_PORT=5205，用 `node --experimental-websocket scripts/<名称>-browser-smoke.cjs` 验证 memory-m3、memory-m4，均通过。合成数据，Edge 视口 1280×850、820×1040、390×844、844×390、320×680，含双指、改期、跨午夜、共享事件、筛选及重载。严格投影最大观测偏差低于 0.017 CSS 像素。早期短屏缩放夹具未考虑端点限制，已分别断言边界和内部锚点。方案隐藏文字和日期曾遗漏，已补齐并回归。
- 证据见 K79 的 `artifacts/m4-*-accepted-candidate.log`、`memory-*-m4-candidate.log` 及专项日志。5221 类型、构建通过，K04 触控矩阵 36/36，K85 删除后原件 ID 与摘要不变。两项修复独立待验，5205 旧纵轴仍可能遮挡新增按钮。
- 未测实体机、大库长时运行及生产云。沿用 M3 的本地 v7 保护和旧 Worker 限制。仓储仍按工作空间读入，投影可见窗口不能替代大库分页。后续先验收本批，公共文档和主区等授权后再统一更新。

## 并行核查

K01 的两份 PowerShell 测试在 5205 新建合成配置中通过 78 项完整流程和 13 项缩放检查，证据为 K01 的 `artifacts/k01-smoke8-1798413049942/verified-scripts.json`。复用旧配置直接改为 390px 的一次分段诊断没有命中可点击卡片，旧相机状态需单独复核。

K04、K81、K85 的 5221 候选已独立验证。K82 展开聚合卡后导航与全览通过。K08 本机媒体容量 10 项通过，未连云端。K09 创作空间两套流程通过，历史截图超时与树拖动问题未稳定复现，仍开放。自动审批拒绝清理可能含测试证据且超出授权的 10 个 K09 临时目录，K82 也有临时配置占用提示，均保留。上述脚本和两项修复均未并入 5205。
