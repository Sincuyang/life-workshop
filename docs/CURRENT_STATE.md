# 当前交接 · 本地多会话开发已启用

## 2026-12-31 · K111 相册导入与时间线展示 · Android 0.4.3 已发布

- 5214 通过用户验收，已整合至 [5173 相册与时间线](http://127.0.0.1:5173/library?section=albums)。任务提交 `fd8c662`，集成提交 `08ddced` 与主区验收树一致。已推送 GitHub main，保留 5214 工作树。任务池 K111 已完成。
- 修改 `src/features/albums/AlbumDetail.tsx`，新增同目录 `AlbumImport.tsx`、`AlbumTimeline.tsx` 和 `scripts/album-import-browser-smoke.cjs`。未改数据库、同步或原件删除规则。发布提交 `a45670d` 更新 Android 版本号和应用内下载链接。
- 5173 使用隔离无头 Chrome 运行 `album-import-browser-smoke.cjs` 和 `memory-m3-browser-smoke.cjs --collections --collections-scale` 通过。覆盖六种视口、取消、部分失败、关联重试、旧记录与时间线定位。1,002 份合成输入新增 1,000 份原件，复用 2 份，未自动创建事件，42 页跨页排序通过。另测仅封面、旧 eventId 关联与隐藏目标通过。三张同尺寸截图与 5214 一致。
- `npm run test:types`、`npm run test:report`、`npm run build`（独立输出目录）通过，仍有大分块提示。同一主区源码在临时 5296 上运行 `memory-readiness.cjs --browser`，24 项逻辑和 14 项浏览器全部通过。证据在 `artifacts/k111-integrate-5173` 和 `artifacts/test-results/1798709993145-memory-readiness-X4R2hI`。
- [Android 0.4.3（6）](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.3) 对应 `a45670d`。[发布源码 CI](https://github.com/Sincuyang/life-workshop/actions/runs/52943098023) 通过。APK 6,134,640 字节，与 0.4.2 应用 ID 和 Debug 证书一致，v1/v2 签名和对齐通过。公开回下载与本地 APK 和校验文件逐一匹配。4 个历史 Release 的 27 个附件均保留。
- 包内 19 个网页文件与生产构建逐一比对一致。Chrome 使用提取的网页资源验证两张合成图导入、新建时间线记录、下载页和展示入口。证据在 `artifacts/release-043`。未运行长时压测或生产云同步，详见[真机待验事项](KNOWN_ISSUES.md)。

## 2026-12-31 · Android 0.4.2（5）已发布，真机验收 IN_PROGRESS

- 经授权将主区 `f375855` 与 GitHub 的 README 历史合并，发布源码与 [v0.4.2](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.2) 均指向 `4dd14b3`。发布改动限 Android 版本、应用内下载链接、README 和交接记录。未部署云服务。
- 发布工作树已通过 test:report、android:sync（含类型检查及生产构建）、Gradle testDebugUnitTest 与 assembleDebug。首次 Gradle 默认签名锁访问被拒，显式指定原调试密钥重跑通过。包名和证书与 0.4.1 一致，apksigner v1/v2、zipalign 通过。
- 包内 19 个 Web 文件与构建输出逐字节一致。独立无头 Chrome 通过提取页面的下载链接、多选导入、智能和跟随相册入口、展示工具栏及全屏入口检查。已从公开地址回下载 APK 和校验文件并核对摘要。3 个旧发布页的 25 个附件均保留。真机验证见 [问题队列](KNOWN_ISSUES.md)。

## 2026-12-31 · 资料库与相册增强 · 5282 已验收，已整合至 5173

- [导入整理](http://127.0.0.1:5173/library?section=import) · [相册与时间线](http://127.0.0.1:5173/library?section=albums) 。主区 integration/lifeworkshop 的 1e14dc0 加原 215 路径，按验收清单整合 38 路径。主区应用源码指纹与验收版一致，另存整合前重叠文件，未改 K68/K79 等共享任务。
- 代码范围（相对 src）：features/media/{ImportPanel,ImportGroups,BatchOrganize}.tsx、BatchOrganize.css，features/albums/Album{Panel,Detail,Editor,Picker,Pages,Rules}.tsx，pages/AssetLibraryPage.tsx，lib/memory/{schema,albumRepository,timelineRepository,archive,playbackShelf,batchOrganize,mediaRepository,import/queue}.ts，以及 backup.ts 中旧事件无栏目映射。未改 Dexie 版本、云协议、时间线界面。行为见 FEATURES、DATA_MODEL、CHANGELOG、KNOWN_ISSUES。
- 脚本范围（scripts/*.cjs）：media-batch、batch-organize、grouping-transaction、memory-album、memory-picker、restore 的 regression，memory-readiness、memory-m3-browser-smoke、library-collections-checks 和 memory-density-browser-smoke。后者按新版平板触控入口展开导航，保留原缩放与密度断言。
- 主区 5173 全新配置无头 Chrome，memory-m3-browser-smoke.cjs --collections --collections-scale。首次冷启页面等待超时，启动检查无页面异常，原断言复测通过。覆盖 320/390/820/844 宽度及桌面框选、多相册、智能和跟随、排除和恢复、双空间追加再导出。320×240 合成图 1,002 个输入，新增 1,000、复用 2，元数据表全读一次，42 页跨页排序通过。
- npm run test:report（npm test 16 组）、test:types、npm run build（另设输出目录）均通过。构建仍有大分块提示。memory-readiness.cjs --browser 使用同主区源码、独立 Vite 缓存及测试端口 5292，24 项逻辑、14 项无头 Chrome 回归全部通过。三端口 20 个应用文件逐一核对一致。
- 提交 `f375855` 以 1e14dc0 为父版本，按用户授权收录主区全部 243 个路径（134 个修改、109 个新增）。其中资料库和相册增强涉及 20 个应用文件、10 个测试文件及 8 份文档或状态，其余包含此前的移动交互、时间线、日历、提醒和测试等成果。保留其他工作树，隔离样本未迁入 5173。
- 证据见 artifacts/test-results/1798705131316-memory-readiness-ihBphz 和 collections-5173。下一步可在手机和平板用真实原图确认性能与权限，未执行 --soak、正式云同步或部署。回退前先复核清单与新改动，仅反向处理本轮差异，不重置主区。

## 2026-12-30 · Android 0.4.1（4）已发布，待真机验收

[下载 0.4.1](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.1-mobile-debug.apk)。在原标签下追加 APK 和校验文件，保留全部旧附件。时间线触控编辑和展示均采用单侧工具栏，取消仅特定尺寸启用的限制。修正应用内下载仍指向首版的问题。已查验签名、资源、匿名下载和 Chrome 模拟。仅 README 同步到 GitHub，未推送应用源码。

## 2026-12-30 · 旧版全屏 APK 发布记录

原 v0.4.0 Release 曾追加全屏版 APK 和校验文件，保留当时的 20 个附件。该版本的竖屏编辑和部分宽屏展示仍使用旧工具栏，已由 0.4.1 接替。

## 2026-12-30 · 单侧展示与全屏（本地）

手机竖屏展示把工具和纵向滑块放到右侧，点「导航」切页、定位或调节当前布局。竖屏编辑保留原工具栏。横屏编辑、展示和手机竖屏展示可点「全屏」，轻点空白、按返回或 Escape 恢复。已通过 Chrome 模拟，Android 系统栏待真机确认。

## 2026-12-30 · 记录与横屏时间线（本地）

记录页合并标题栏与切换区，日历按实际周数排版。手机短横屏的时间线编辑和展示共用右侧工具区，点「导航」展开页面切换及当前布局的定位工具。764 × 318 的 Chrome 模拟中，横轴编辑区从 624 × 218 扩大至 702 × 318。Android 本地包待真机验证，GitHub 仍为前一版。

## 2026-12-30 · Android 精简工具栏体验包

已按授权向 [v0.4.0](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0) 追加 [APK](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.0-compact-actions-debug.apk) 和[校验文件](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.0-compact-actions-debug.apk.sha256)，更新下载入口与说明，原 16 个附件均保留。此次 APK 取自本地主区 1e14dc0 加 199 个未提交路径的快照，标签和源码归档保持原样。未提交或推送源码。

两项公开下载均与本地哈希一致。已通过项目逻辑回归、类型检查、构建、Android 示例单测、签名与对齐检查，19 个 Web 资源逐项匹配。复用同版代码的 12 组 Chrome 验证。仍待 Android 真机验收。

## 2026-12-30 · 常用操作优先

已合入本地 integration/lifeworkshop，保留原有 194 路径上的工作。触控横轴编辑栏、展示栏各保留五项，素材箱默认三项。记录编辑先显示图文，分类展开附加操作。已纳入上方体验包。

隔离版通过 test:report、typecheck、build、288 项连线检查和 12 组串行无头 Chrome 回归，含触控矩阵 38/38。真机待验。

## 2026-12-30 · 界面切换动效

已合入本地 integration/lifeworkshop（1e14dc0），保留原有 190 路径。改动 AppShell、ui/dialog、TimelineCanvas、CardTemplateLibrary、JournalPage、MemoryLibraryPage、MaterialsPage，新增 useViewChange.ts、surfaceMotion.css、interface-motion-browser-smoke.cjs。未提交、未打包。

隔离版通过 npm run test:report、typecheck、build、node scripts/timeline-contracts.cjs（288）及 7 组串行无头 Chrome 测试，触控矩阵 38/38。证据见 ../lw-softswitch-1230/ 的 baseline-axis、motion、mobile、surface、drag、journal、ux、matrix、contracts、logic、types、build 日志。构建仍提示大分块。后续真机检查快速切换时的流畅度。

## 2026-12-30 · 横屏编辑和展示

已本地合入 integration/lifeworkshop（1e14dc0），未提交。原有 190 个修改和未跟踪路径均保留。涉及时间线 CardTemplateLibrary、TimelineCanvas、ShowcasePosition、toolbox.css、phoneLandscape.css 以及 timeline-surface、material-drag 两个浏览器脚本。触屏横屏右侧素材箱独立占列，展示滑块收细。

隔离版通过 npm run test:report、typecheck、build、node scripts/timeline-contracts.cjs（288）和 6 组串行无头 Chrome 回归（含触控矩阵 38/38）。证据在 ../lw-sideview-1230/ 的 before、direct-check、surface、drag、nav、density、matrix、mobile、contracts、logic、types、build 日志。构建有大分块提示。未打包，下一步真机检查安全区与小屏拖放。

## 2026-12-30 · 时间线导航、重要日期与素材箱

已合入本地主工作区。取消时间线顶部倒计时浮窗，保留首页安排。手机编辑和展示均保留导航，素材箱支持分档调节。隔离版通过 typecheck、build、test:report 和 7 组 Chrome 浏览器回归，其中时间线触控 38/38。证据见 ../lw-shelfnav-1230/ 的 surface-final、nav-final、matrix-final、drag-final、workflow-final、important、ux、logic-final、type-final、web-build 日志。未打包 APK，待真机体验。

## 2026-12-30 · 自动回忆沉浸播放

本地合入，待真机验收。回忆面板收放、临时画面适配与竖屏拼贴均限播放器。独立 Chrome 模拟 9 种尺寸。844 × 390 下单卡影像容器由 302 × 332 变为展开 452 × 339、收起 844 × 330。npm run typecheck、build、test:report 和 7 组浏览器回归通过。证据在 ../lw-recall-1230/ 的 before、style-fixed、show-fixed、ux-final、picker2、panels2、shelf-final、m5-control、m5-fixed、logic、type-final 和 web-build 日志。m5-original、m5-final 保留首次失败。未打包 APK、未发布。

## 2026-12-30 · 图标与排版

本地已合入，待视觉验收。对照与测试在 ../lw-icon-1230/，5323 为隔离预览。npm run typecheck、npm run build、npm run test:report 通过，浏览器证据见 after2、nav、journal、ux、reminders 日志。独立 Chrome 覆盖 320、375（模拟系统字体回退）、390、820、1160、1280、1440 宽及手机横屏。未验证安卓和苹果真机，未打包、未发布。工具提示的旧时间线卡片回弹不在本轮修改范围，保留原动效。

## 2026-12-30 · 重要事项与近期安排提醒

已合入本地主工作区，待真机验收。提醒按本机逐条开启，复用近期安排策略和已存时间，无库表、备份或同步协议变化。npm run typecheck、npm run build、npm run test:report、agenda-reminders-regression、独立 Chrome 提醒及权限模拟、重要事项七种视口、近期安排滑动、事件策略 9 项通过。Android 离线 compileDebugJavaWithJavac 和提取自最终排程类的 18 项纯 Java 检查通过。证据在 ../lw-reminder-1230/ 的 type-pass、web-build、logic、remind4、important-final、swipe-final、policy、gradle3 日志。未打包 APK，未发布。

## 2026-12-30 · 移动导航

已合入本地主工作区。底栏三项，时间线从底栏进展示、侧栏进编辑。npm run typecheck、npm run test:report 和独立 Chrome 导航、近期安排、短屏控件、Explore 两组、回忆选择器通过。证据见 ../lw-mobilenav-1229/ 下的 type、logic、nav2、agenda、ux、explore、polish、picker 日志。旧版 PowerShell 测试交 K108 协调，未打包、未测真机。

## 2026-12-29 · 日历快捷操作

「多选」「写今天」「写一条」移至岁数卡旁，按钮外观高 36px，点击范围高 44px。已合入本地主工作区。类型检查、日历与月份逻辑、独立 Chrome 日历、多选、岁数卡回归通过，日志在 ../lw-journaltools-1229/。无新增已知问题。按要求未打包 APK，未做真机验证。

## 2026-12-29 · 日历日期标识

记录日历左上角仅显示滚动年份，分隔线仅显示月份。有内容的日期半透明、无圆底，照片上用细描边。保留 360px 月高、日期选择和年月跳转。日历逻辑与记录月份、Chrome 连续月历、照片、批量删除以及生产构建均通过。

## 2026-12-29 · 记录日历批量删除

基于 157 个未提交路径隔离开发，按哈希带回日历、选择清单、系统返回与回归脚本共 6 个文件。支持跨月多选、整月选中、逐条排除及确认删除。仅传 event 键给既有资料库批量事务，不改数据库、同步或原件删除规则。完整逻辑、构建、记录月份专测及独立 Chrome 的日历多选、连续月历、照片草稿、原件生命周期回归通过。

## 2026-12-29 · 居中长轴与触控操作

以 1e14dc0 和 131 个已有未提交路径建立隔离副本。长轴、近期安排、素材拖放分树实现，主控负责时间线长按、按压反馈和联合验证。按基线哈希带回 26 个源码与 9 个脚本。保留历史自由位置、只读展示、资料库原件和既有存储及同步协议。未更改在途任务归属。

隔离版通过 npm run test:report、12 项专项脚本、npm run build 和 10 组独立无头 Chrome 测试。含横竖屏、按住与移动互斥、取消、确认删除、原件保留和工作台返回。浏览器模拟不代表安卓真机手感。

## 2026-12-29 · 大图库与长时间跨度

以 integration/lifeworkshop @ 1e14dc0 及原 124 个未提交路径为基线。隔离树 ../lw-scale-1229/main 完成开发，比对哈希后带回 11 个源码和 5 个测试文件。普通刷新复用未变的素材地址，竖向按视口挂载卡片内容，经典轴、底部轴和照片绳减少屏幕外投影和密集日期计算。同日聚合每页最多 40 条。保留原件、坐标规则、旧数据转换、数据库结构和同步协议。

通过 npm run test:report、npm run build（含类型检查，仍有主包体积警告）、12 个专项脚本和 6 组 Chrome 浏览器验证。含 5,000 份模拟照片、6,000 条压力记录和同日 2,000 条。性能数据及限制见 PERFORMANCE.md。未提交、推送或发布，Android 真机待验。

本地验收包 ../LifeWorkshop-APK/LifeWorkshop-0.4.0-gallery-scale-debug.apk 已核对原签名、应用 ID、对齐及 15 项前端资源，Android 示例单测 1 项通过。签名锁首次不可写，改用独立 Android 用户目录读取现有签名完成打包。最后一次绘图微调后复跑展示和滑行浏览器测试及构建均通过。

## 2026-12-29 · 展示模式滑行与触摸反馈

本地 integration/lifeworkshop @ 1e14dc0，保留原 120 个改动路径，增至 124 个（39 个未跟踪）。K55 已验收并带入主区，任务池仍显示进行中；本次使用 ../lw-glide-1229/ 独立基线、开发、测试树，未改历史树或租约。比对后只带回 memoryCamera.ts、MemoryTimeline.tsx、MemoryLane.tsx、memoryTimeline.css 及两份 memory-glide 测试。无源码提交、推送或新发布。

修复三种展示布局首帧停滑、点按刹停误开及无关通知重建相机。通过 npm run test:report（16 组）、test:types、npm run build（主包体积警告）、memory-glide-regression（13 项）、memory-glyph、memory-density（945 组）、timeline-contracts（288 组）、presentation-schemes、touch-performance。Run.ps1 串行 Chrome 通过 memory-glide、memory-density、presentation-mode。旧版手机模拟一次对照有 4/6 组横滑在抬手后 45–180 ms 无位移，新版 6/6 继续移动，多绳纵滑、打断及减少动态效果通过。模拟结果不代表真机体验。

本地 ../LifeWorkshop-APK/LifeWorkshop-0.4.0-showcase-glide-debug.apk 与上版签名一致，已校验对齐、包名及 15 个构建资源；Android 示例单测 1 项通过。待真机验收，GitHub 最新附件仍为下方日历照片版。

## 2026-12-29 · 记录日历与卡片照片

已按授权向 [GitHub v0.4.0](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0) 追加[日历照片 APK](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.0-journal-photos-debug.apk)及同名 .sha256，更新发布标题和下载说明，保留首版说明及原 14 个附件。匿名下载两份文件的 SHA-256 均与本地一致。此包也包含下述移动性能及横屏优化。未提交、推送源码或部署服务。

本地 integration/lifeworkshop @ 1e14dc0。原有 115 个未提交路径全部保留，回填后共 120 个路径（37 个未跟踪）。主控负责 JournalPage.tsx、store.ts、AndroidManifest.xml 和两份浏览器检查 journal-calendar、journal-photos。子任务分别交付 DayPeek.tsx、dayPeek.css 和 JournalPhotoPicker.tsx、journalPhotoPicker.css，另有只读事务与 Android 核查。按 9 个路径核对基线与回填内容，没有合并构建生成的 Gradle 差异。

日历长按改成同日拼贴与列表，单张完整显示，超量自动翻页。日历、卡片共用相册、拍照和资料库多选。新建普通保存沿用待确认，今天和过去可勾选已发生，编辑保留原状态。旧版单张自动轮播及按日期自动标已发生的说明仅作历史记录。已有照片按 ID 引用，混合保存失败整笔回滚。

验证通过 npm run test:report、test:types、隔离 npm run build、memory-import、calendar、journal-recorded-months、list-performance、event-policy 逻辑检查。按 Run.ps1 串行运行 Chrome 的 journal-calendar、memory-m3、journal-photos，模拟手机和平板横竖屏。Android 在独立 ASCII 路径离线 assembleDebug、testDebugUnitTest 通过（仅项目示例单测 1 项），签名与交互版相同，对齐与 15 个资源校验通过。本地 ../LifeWorkshop-APK/LifeWorkshop-0.4.0-journal-photos-debug.apk 待真机验证相机及取消返回。证据见 artifacts/test-results/journal-1229/。

## 2026-12-29 · 移动交互性能与横屏设置

本地源码候选已接入相机预览与提交分离、惯性平移、滚动及索引优化、短横屏参数面板。Chrome 模拟结果及限制见 [性能记录](PERFORMANCE.md)。未发布，Android 真机待验收。

## 2026-12-29 · 交互审查八项与短横屏优化

本地 integration/lifeworkshop，HEAD 1e14dc0。沿用已有 66 个未提交路径。主控与 3 个子 Agent 拆分导航和回忆、资料库和记录、搜索和探索、创作和素材箱，在 controls、library、find、studio 四个隔离工作树合并校验 36 个源码与样式文件、10 个回归脚本。未改同步协议、数据库、播放时钟或时间线相机。详情见[交互审查](INTERACTION_REVIEW.md)。

验证通过 TypeScript、实际工程 npm run test:report（16 组）、工作流及编排等 8 组独立逻辑测试。无头 Chrome 串行通过 ux-controls、important-dialog、timeline-touch-matrix（38 项）、ux-find、journal-calendar、memory-picker、showcase-playback、material-explorer 和 arrangement-toolbox。前期 Edge 隔离验证另覆盖原件保护、探索持久化、创作拖放及预览返回。测试曾暴露异步挂载竞态和旧导航断言，修正后已复核，见[问题与验证](KNOWN_ISSUES.md)。本机浏览器回归使用用户指定的 AgentBrowserTests/Run.ps1，串行、一次性配置。真实同步和安卓真机仍待验收。

本地验收包为 ../LifeWorkshop-APK/LifeWorkshop-0.4.0-interaction-review-debug.apk，旧包保留。构建版 Chrome 横屏与旋转检查、签名、对齐、15 个网页资源哈希核验通过。Android 工程仅一项示例单测。

按用户后续授权，已向 GitHub [v0.4.0](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0) 追加[交互优化验收 APK](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.0-interaction-review-debug.apk)和同名 .sha256。已核验两个远端文件的摘要及原有 12 个附件 ID。未提交、推送源码或部署服务。

## 2026-12-29 · 设置与手机横屏菜单

本地 integration/lifeworkshop，HEAD 1e14dc0。侧栏归并设置，手机时间线单一展示入口，编辑与完成切换。经典横竖轴及底部轴、单绳、多绳、自由画布按短横屏分列。见[交互审查与后续优化](INTERACTION_REVIEW.md)。未提交、未推送、未发布。

验证通过 npm test、TypeScript 与 Vite 构建、注册表、288 个连接线用例、Edge 38 项触控矩阵、导航及展示全流程。过程中发现 36px 的尺寸问题，已修复。截图和输入曾遇到 CDP 超时，独立复跑通过。隔离目录 ../lw-settings-1229-b 的 final.log 包含一次展示脚本超时，后续通过结果在 showcase-final.log，构建版返回模拟和触控尺寸在 production.log。

Android assembleDebug、testDebugUnitTest 通过，原生仅有示例单测。签名、对齐、15 个 Web 资源逐一比对通过。项目外 ../LifeWorkshop-APK/LifeWorkshop-0.4.0-settings-debug.apk 待手机实测。未执行公开发布或真实同步与整库恢复。

## 2026-12-29 · 手机定位与批量删除

本地 integration/lifeworkshop，基线 1e14dc0。在既有安卓和资料库改动上补充底部定位、时间轴工具分组、展示设置跳转和资料库多选删除。没有修改数据库格式、同步协议或签名配置。此前的未提交改动仍在，请按差异核对，勿整体覆盖。

最终隔离回归通过，包含 36 项触控用例、自动回忆、两次时间线导航复测。新增记录定位回归覆盖切换方向、跳日期、查找、回今天和再次定位。多选删除测试使用独立浏览器数据。安卓调试包仅保存在本地，未确认真机体验。

## 2026-12-29 · 记录编辑操作

日历与卡片共用底部「不保存」，有草稿时确认放弃。已保存的记录可在同一位置确认删除，复用现有删除流程，保留资料库原件。新草稿不提供删除。

## 2026-12-29 · 重要事项 AI 助手

首页「重要事项」和时间轴「重要事件」共用提示词与导入窗口。可粘贴 JSON、YAML 或单个 Markdown 代码块，也可读取本地文本文件。预览后按标题、起止日期、类型去重，在现有重要事件表内整批新增，未改库结构和云协议。

## 2026-12-29 · 全部栏目

手机导航、桌面侧栏和工作空间管理可打开当前工作空间的全部栏目。/timeline?columns=all 是临时汇总视图，保留真实栏目作为新建目标。展示和回忆按各自的可见性与筛选规则汇总，管理列表可按原栏目查看。

## 2026-12-29 · 展示位置

底部轴、单绳、多绳墙与时间轴自由画布展示新增位置滑块，联动现有相机，不改变缩放。多绳按活动行定位，严格模式按该行首末记录日期定位。经典轴沿用已有导航。

## 2026-12-29 · 自动回忆事件范围

展示模式的自动回忆新增「事件范围」。用户可临时播放当前空间全部栏目及全局事项，也可选所有空间、单一栏目、分类、状态或勾选记录。普通、未设置、待确认、未发生、已取消均可选，隐藏记录排除，未来计划默认关闭。保留原默认回忆规则，不写回事件。

## 2026-12-29 · 记录日历触摸预览

integration/lifeworkshop @ 1e14dc0 保留此前未提交工作。JournalCalendar 接入新增未跟踪的 DayPeek.tsx，更新 journal-calendar-browser-smoke.cjs。长按 420ms 查看当日记录及画布照片，松手收起。手机 390×844、平板 820×1180 与 1180×820 模拟触摸、月份索引、TS 构建、Android 调试构建与单测、签名及资源校验通过。仅生成本地 LifeWorkshop-0.4.0-calendar-peek-debug.apk，未提交或上传。真机待验收。

## 2026-12-29 · 手机删除记录与照片关联清理

integration/lifeworkshop @ 1e14dc0 保留上轮未提交修改。新增 RecordRemoval.tsx、memory/photoRemoval.ts，接入 EventDialog、EventInspector、AssetLibraryPage、store 与 memory/usage。同步 mobile-first 和 memory-lifecycle 回归。仅生成本地 LifeWorkshop-0.4.0-photo-cleanup-debug.apk，未提交、未推送、未上传。

类型、完整逻辑回归、独立 Edge 生命周期和手机界面检查、Android 构建及示例单测、签名和 15 项资源校验通过。测试使用临时数据，未操作用户记录。待真机核对长列表、底部安全区及多层确认。

## 2026-12-29 · Android 系统返回待真机验收

integration/lifeworkshop @ 1e14dc0 保留前两版未提交工作。MainActivity.java、App.tsx、新增未跟踪 src/lib/androidBack.ts 及 mobile-first-smoke.ps1 接入并验证系统返回。项目 test:report、Android 构建和示例单测、打包前端手机模拟 9 项通过。GitHub v0.4.0 追加 [系统返回测试包](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.0-android-back-debug.apk)，签名与匿名回读验证通过，未推送源码。待实体机测手势、按键及输入法。

## 2026-12-29 · 触控底栏四项

integration/lifeworkshop @ 1e14dc0，沿用上次未提交的状态栏修复。AppShell 去掉底栏重复的工作空间按钮，四个主入口等宽，左上角仍可打开抽屉。同步手机和两项 Explore 测试及交接，无新增未跟踪源码、提交或推送。手机模拟 8 项、Explore 持久化及视觉交互、模块注册、test:report、Android 同步构建和单元测试均通过。GitHub v0.4.0 追加 [四项底栏测试包](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.0-mobile-nav-debug.apk)，公开回读和签名已核对。真机请检查顶部菜单和四项触控。

## 2026-12-29 · Android 状态栏避让待真机验收

integration/lifeworkshop 基于 1e14dc0，仅 capacitor.config.ts 启用 Android 自动边距，另更新状态、交接与问题记录，未提交、未推送，无新增未跟踪源码。v0.4.0 追加 [状态栏测试 APK](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.0-statusbar-fix-debug.apk) 和校验文件，原附件保留。npm run test:report、android:sync、assembleDebug、testDebugUnitTest、签名及匿名回读校验通过。原生仅有示例测试，手机与平板仍待检查。

## 2026-12-28 · 5173 已完成本地提交

integration/lifeworkshop 已提交本轮开始时的全部 251 个路径。K102、K103、K105 已逐项正式合并并通过验收，任务状态已同步。代码提交 9ab928c 的 Git 文件树与验收快照完全一致。类型检查、npm test、构建和三项浏览器专项复验通过。未推送或部署，实机和真实云验证边界不变。后续记录含提交前的历史状态，勿重复应用旧补丁。

## 2026-12-28 · 5173 已整合余下七项（本地未提交）

K103 岁数卡、K105 重要事件编辑、K110 均匀排布已接入。K102 分类功能原已在主区，本次修正测试的模块定位。补入 K04、K08、K93 独立回归。用户确定岁数卡遵循日常时间轴规则并保留未标注旧记录。类型、常规回归、构建和记忆联合回归 37/37 通过。代码清单、独立与联合验证、限制及下一步见 [交接](HANDOFF.md)。

integration/lifeworkshop @ 4064b0f，整合前 241 个未提交路径，整合后 251 个（跟踪修改 90，未跟踪 161）。未改暂存区、数据库或云协议，未提交、推送或部署。正式 Git 合并队列不据此改为 completed。不得再把原分支整包覆盖主区。

## 2026-12-28 · 5173 近期安排与回忆归档云同步 v2 已完成本地整合

用户通过 5271 验收并授权补充上传回执校验。已核对 18 个增量路径及 237 个原有未提交路径。客户端每轮确认服务兼容性，校验策略字段、原件与记录上传结果，不回填历史事件。未修改数据库或备份格式，未提交、推送或部署。连接旧服务会停止本轮同步。旧设备已有的离线副本仍可能显示。详见 [交接](HANDOFF.md) 和 [验证边界](KNOWN_ISSUES.md)。

## 2026-12-28 · 近期安排与回忆归档已整合至 5173

STABLE 仅指本地验收范围。用户已通过 5251 验收。integration/lifeworkshop @ 4064b0f 本次整合了 50 个源码文件、24 个测试脚本、package.json 及 6 份文档。原有 213 个未提交路径没有冲突，沿用此前的 Dexie v12 和备份 v7。未提交、未推送、未部署。

首页查看全部安排或处理过期记录。时间线的全部事件可找回隐藏和未标注的旧记录。过期不自动确认为已发生。含策略字段的事件会触发旧端同步保护，详见 [边界](KNOWN_ISSUES.md) 和 [测试交接](HANDOFF.md)。下方是较早的整合记录。

## 2026-12-28 · 统一数字记忆 5239 → 5173 本地整合

STABLE 仅限本次已验收功能。用户通过 5239 联合版验收并确认备份前置，授权整合至 5173。M1–M6、K69、K99 选片与 K104 人物关系恢复已落入主区，源码指纹 fe8d7b70314fdf2c。下方早期隔离阶段描述保留作历史记录，近期安排与回忆归档设计、K110 试点未纳入。

- 按清单整合 86 项（56 新增），含 src/lib/memory、资料库与时间线、store、db、backup、同步、脚本与 MEMORY_M2–M6 等文档。主区原 144 条差异已保存源码副本，17 条重叠已核对。另仅增补本页、HANDOFF、CHANGELOG、KNOWN_ISSUES。integration/lifeworkshop @ 4064b0f，合计 213 条未提交路径（71 条跟踪修改、142 条未跟踪），暂存区未动，未提交或推送。
- 主区 npm run test:types、test:report（npm test）、test:build、test:fixture、test:browser:explore、test:browser:explore:polish 通过，构建有大包提示。5173 独立 Edge 配置验证选片、人物图谱、日历、原件保留。主区源码在 5246 运行 node scripts/memory-readiness.cjs --browser --scale，最终 37/37。30 分钟长播沿用同指纹 5239 的 74 项检查，未在主区重复。
- 详见 [交接](HANDOFF.md) 和 [验证限制](KNOWN_ISSUES.md)。不使用个人库做回归。下次先比对 HEAD、实际文件和共享任务状态，真实云端与真机仍需专项验收。

## 2026-12-28 · 协作规范与隔离候选交接

主控从 [AGENTS](../AGENTS.md) 按[总流程](AI_WORKFLOW.md)调度。新增 [MULTI_AGENT](MULTI_AGENT.md)、[WORKTREE](WORKTREE.md)、[TASK_BOARD](TASK_BOARD.md)，同步并行手册、测试、认领与接管技能、本页、交接与变更记录。仅规范和主控交接，未改业务、命令、数据库或任务池。规则是会话内执行约定，无后台调度器。只读演练见[交接](HANDOFF.md)。规范已过 context check、项目状态隔离回归与共享状态校验。仅文档变更，未重跑业务全套或远程 CI。

**本机快照，接手必须重查。** 集成根 `integration/lifeworkshop`，HEAD `5aef9b9a3d81b48fabb3aa9568f0969dc59973a3`。本轮开始时主区 72 个未提交路径含 6 份 MEMORY 文档。规范更新后共 81 个路径，原改动保留。共 28 个工作树含集成根。共享池 69 条，completed 27、in_progress 13、waiting_review 12、paused 9、pending_analysis 4、pending_claim 3、blocked 1。数量不代表同时运行人数。当前基准含用户未提交增量，禁止直接用 HEAD 或旧树覆盖。

### 优先核对的六项候选 · REVIEW / 工程 IN_PROGRESS

均在 `task/<ID>`、`.worktrees/<ID>`，同上基准。允许文件以各自 `task <ID>` 的 writeScope 为准，文件数含未跟踪项。前五项池状态为 in_progress，登记执行者 gpt。K70 释放后为 pending_claim，无当前持有人。均由主控负责验收协调，无新业务写入分配。下表是接手顺序，非 CLI 新增依赖或已批准合入。

| ID 与模块 | 保留现场 | 验证与下一步 |
| --- | --- | --- |
| K24 画布聚焦、折叠与语义缩放 | 7 文件，依赖 K23 | 独立回归和浏览器已测。前次截图超时后复跑通过。Studio.tsx 保留主区素材能力，先复核候选，K25 不自动解锁。 |
| K66 素材箱统一检索和使用 | 6 文件 | 独立及多端分发验证通过。与 K67 联验，MaterialsPage.tsx 入口由主控一次合并。 |
| K67 联合素材包 | 5 文件 | 预览、去重、恢复与选项映射测试通过。保留独立组件与联合入口差异。 |
| K68 内容关联图 | 7 文件 | 关联查询、多端和资料库联验已测。与 K70 同改 AssetLibraryPage.tsx，须串行保留当前空间图谱和全库保护。 |
| K69 扩展备份与同步 | 8 文件，公共协议保留给 K69 | 备份 v6、旧版读入和模拟 Worker 已测。真实云、多设备及掉电恢复未证实。先确认兼容与首传策略。 |
| K70 即 M1 原件保护和统一引用 | 8 文件，原件语义、store 由主控收口 | 已复现并验证最后解绑、批量删除、跨标签页、重启和零引用备份往返。原树有成果，勿按空闲新建。 |

上批 5212 仅为隔离联合候选，六项均未整合至主区，尚待人工验收。证据与限制见[交接](HANDOFF.md)。目前优先保留候选、核对接口与验收，等待相应授权。M2–M6 未启动，K25 → K26 → K27 遵守任务池前置及用户暂停决定。

### 其他现场与旧记录

- K51、K52、K54、K57、K61、K65 处于 paused。早期编排、图形和素材工作由后续版本接续。K55、K56、K58–K60、K62–K64 仍显示 in_progress，对照下方本机验收记录和主区实际增量，禁止重复开发或整树覆盖。K56 尤其要保留缩放栏避让修正。
- K46–K50、K53 为 completed 历史树，其中 K46、K47 有未提交文件。独立 `docs/p0-memory` 分支的 `.worktrees/P0-memory-docs` 保留 6 份原文，主区有评审增量。均不清理。
- 无对应本批执行树的旧记录仍从 tasks 核对。K11、K33–K36、K38、K40–K45 为 waiting_review，按真实交接查历史差异。K01、K09 待领取，兼容测试副本不能代替正式脚本修复。K04、K08、K39 暂停，K06 真机与发布环境阻塞，K20 仍为提案。无新增业务授权。

## K56 · 2026-12-28 · 已验收并整合，主区未提交

默认横向编辑时间线按日期聚合密集或偏离过远的卡片，缩放时调整分组，预留右下缩放栏空间。5173 与 5202 验收版的两份业务源码逐字节相同。类型、完整 npm test、构建、专项回归及本机 Edge 检查通过。

## K54、K55 · 2026-12-28 · 展示卡片与均匀排列

- 在 K58–K65 已整合的主工作区继续带入 8 份验收文件，K55 含 K54 的图形支持。底部轴、单绳、多绳墙可展示单个和多个图形，均匀排列优化照片可读性及留白。已验收、本地未提交。
- 主区类型检查、完整 npm test、构建、图形、945 组均匀布局、时间编排和 288 组连线回归通过。 5173 的 Edge 验证通过，覆盖底部轴、单绳、多绳墙、图形、自由画布切换、严格时间与均匀排列、逐事件与时间段回忆。

## K58–K65 · 2026-12-28 · 人生素材箱与工作流已验收，主工作区未提交

- 在 `integration/lifeworkshop` 的 `5aef9b9` 上带入 49 个已核对的源码和测试文件。含 K61 接续的时间编排素材箱及 K64/K65 备份映射。K55 和 K56 在后续批次分别整合。
- 5173 使用临时 Edge 配置验证工作流、AI 导入、编排拖放和多端布局。类型检查、完整逻辑回归和生产构建通过。详见[交接](HANDOFF.md)及[本机保存边界](KNOWN_ISSUES.md)。保留各任务工作树，未暂存、提交、推送或部署。

## K48、K49、K50 · 2026-12-27 · STABLE（本地并行开发与试点验收范围）

- 新入口为 integration/lifeworkshop，项目目录仍是 life-workshop。基线 9b31295 保存既有 K32–K47 成果，含此前明确不提交而本次重新获准本地建基线的改动，保留各自原验收记录。dev/deepseek、K46、K47 与新试点工作树保留。不要把历史工作树作为新任务入口。
- 阅读 [多会话操作规范](PARALLEL_DEVELOPMENT.md)。用户直接提需求。主控查重、拆分和独立审查，工作会话分别 board → plan → start，在各自工作树提交并 submit，集成人在原项目目录按顺序 integrate、回归、completed、sync。只读分析可共享目录。不要从旧任务树更新共享池。
- 实现涉及 AGENTS、AI_WORKFLOW、认领与审查 Skill、context、project-state、parallel、任务池与并发回归、开发服务器及浏览器脚本、npm 和 CI。K49、K50 同起点 9f4d8a9，分别交付 79d308c 和 e48fb76，独立合入 c24f1d3、fe9a390。K47 的后续交接保存在 1ef0785。工具最终验收提交 0b9fc61，验收前集成目录干净。此次工程改动没有修改业务源码或数据协议。
- 主目录 npm test、类型、context check、独立目录生产构建均通过。Edge 测试覆盖媒体、Explore 持久化和横竖屏、K44 与 K46 播放。详见 [测试记录](TESTING.md)。非实体设备，未推送、发布或运行远端 CI。既有包体提示仍在。
- K39 旧租约过期已暂停，保留现场。12 项历史待审未在本轮批量验收。新会话先看共享任务池、Git 和旧事件，特别复核未登记范围的历史任务。以下为原交接，不代表本次新增结论。

# 当前交接 · K47 任务租约回归已验收

## K47 · 2026-12-27 · completed / STABLE（用户验收范围）

- 用户已验收。既有集成提交 `9b31295` 包含租约测试修复。K47 只调整测试时间与边界断言，保留四进程竞争验证。K48 后续在 `0c2749b` 隔离测试数据，本次保留该改动。
- K47 修复时两轮完整 `npm test`、类型检查、构建和本地 Edge 持久化回归通过。此次同步在 `fe9a390` 上复跑任务池回归通过。证据见 [测试记录](TESTING.md)。未运行远程 CI。
- 本次仅同步 K47 状态和交接文档，未提交、未推送。其他任务以共享任务池为准。下方为历史记录。

# 当前交接 · K46 单绳与多绳自动回忆已整合（未提交）

## K46 · 2026-12-27 · completed / STABLE（用户验收范围）

- 用户已验收，要求本地整合且不提交、不推送。将 task/K46 相对 K43–K45 工作区的增量引入 dev/deepseek 主工作区，HEAD 仍为 a2581c0。单绳和多绳墙支持逐事件及日、周、月、季度、年聚合。未改数据库、同步、原方案或编辑相机。
- 5173 展示页隔离 Edge 验证通过，见 artifacts/visual/replay-1798377154340/browser-result.json。类型检查和独立输出目录构建通过，保留原 dist。自动回忆、时间轴 288 例及展示方案回归通过。实体手机与大规模实拍媒体性能未测。
- npm test 仍在既有 project-state-regression.cjs:31 固定租约断言失败，后续 9 项单独通过。详见 TESTING、KNOWN_ISSUES。下方为历史记录。

# 当前交接 · K45 展示模式自动回忆待验收（未提交）

## K45 · 2026-12-27 · waiting_review / IN_PROGRESS

- dev/deepseek a2581c0，保留既有未提交及未跟踪工作。新增 timeline/MemoryPlayer、PlaybackStage、PlaybackSettings、playbackPlan、memoryPlayer.css 和 scripts/showcase-playback-browser-smoke.cjs。增量调整 TimelineCanvas 入口、未跟踪的 K44 memoryPlayback.ts 与 memory-playback-regression.cjs。未改编辑坐标、存储协议、Studio。未提交、推送、部署。
- npm run test:types 与 test:build exit 0，报告 artifacts/test-results/2026-12-27T12-41-06-809Z-typecheck 和 2026-12-27T12-41-23-092Z-build，既有包体提示。memory-playback、timeline-contracts 288 例通过。npm test exit 1 于 project-state-regression.cjs:31 已知固定租约与实际时钟不一致，单独进程固定 01:05 UTC 验证该脚本通过，其余脚本独立通过。
- 隔离 Edge 新播放器脚本 exit 0，见 artifacts/visual/replay-1798375300734。验证六组合、日/月/季/年切换、去重、媒体、时钟、触控、键盘、逆序、结束及退出数据不变。修复背景导致的滚动、拖动末端偏差与播放中后台视口写入。截图后无动画帧问题已在测试中显式检查。旧 K44 浏览器通过；旧导航直接运行 store ready 超时，导航与展示用页面实际 store URL 并等重载就绪后同源复测通过，日志 artifacts/K45-*-loaded-module.log。
- 待人工及真机验收。打开 /timeline?mode=showcase → 自动回忆，先试逐事件和按周，再试拖动、继续和退出。未验真机视频、全屏及大批量性能。

## 前次交接 · DeepSeek · K44 自动回忆播放统一时钟待验收（未提交）
## K44 · 自动回忆播放统一时钟、同日多事件与按周拼贴 · 2026-12-27 · waiting_review / IN_PROGRESS

- **目标与边界：** 完成现有 ArtDesk「播放回忆」的进度条、日期、照片展示时钟联动，不改数据模型/Dexie/Repository/同步备份/时间轴事件编辑位置，不改其他模块，不新增依赖，不提交推送。
- **实际修改：** 新增 src/lib/memoryPlayback.ts（纯计划/定位/日期范围/格式化）；src/components/ArtDesk.tsx 以单一 elapsedMs + requestAnimationFrame 替换原 setInterval 序号轮播，进度/日期/照片/标题/计数均派生；src/components/artDesk.css 新进度条、单图、周拼贴及手机适配；package.json 新纯回归加入 npm test 并新增 test:memory-playback、test:browser:memory-playback。新增 scripts/memory-playback-regression.cjs、scripts/memory-playback-browser-smoke.cjs。文档同步。
- **行为：** 逐条模式每个事件/主照片3200ms为一帧，保持原顺序；同日A/B分别帧但日期锚点相同，不跨日；按周以周一至周日日历键分组，照片为该周全部有主图的条目，4张周拼贴和2张周墙实测，日期显示完整 Monday–Sunday；无日期/非法日期保留为独立未定帧不丢。连续进度范围 max=N×3200或周数×3200，可拖动到帧内任意毫秒；暂停冻结；继续保留偏移；上下项/节点定位以播放单元；结束停在最后一帧100%显示重新播放，不自动回绕，点击才回到首帧开始。
- **实际验证：** `npm run test:memory-playback` exit0（纯逻辑边界、跨年周、同日、无效/未定日期、不修改输入）；真实Edge隔离profile `node --experimental-websocket scripts/memory-playback-browser-smoke.cjs` exit0并复跑通过：单图连续progress、pause冻结550→550、resume、同日第二事件date2024-01-01/progress3200、自动跨日2024-01-02、seek11200定位1/7、seek6470 C、周1日期2024-01-01—01-07照片[a,b,c,d]满进度6400、周2…01-08—01-14照片[e,g]、上一周回值0、结束max19200/counter6/6、重播从0/1/6；手机390周拼贴所有图display block、range356宽无溢出；结束时源记录无diff、返回原编辑toolbar恢复、运行期0 error。证据artifacts/visual/memory-playback/{browser-result.json,week-collage-first.png,week-collage-second.png,ended-last-photo.png,mobile-single-photo.png,mobile-week-collage.png}。
- **其他验证：** K40 runner typecheck exit0（report2026-12-27T11-45-53-848Z）；build exit0（…11-46-06-042Z，仅既有chunk提示）；presentation-schemes-regression exit0；regression/restore、module-registry、assistant-import、timeline-navigation、calendar、canvas-modes、timeline-overview、explore、explore-persistence全部exit0。`npm test`整体exit1仅停在既有 project-state-regression.cjs:31 Missing expected exception（租约用例，现已在KNOWN_ISSUES；新memory回归在链首实际通过）。旧`presentation-mode-browser-smoke.cjs` exit1 Timeout store ready（其dynamic import('/src/store.ts')取到HMR后独立实例ready=false；本任务未改该旧脚本，新聚焦浏览器用实际资源模块已实测编辑toolbar/源事件，不把旧脚本失败写成通过）。日志在artifacts/memory-playback-*-console.txt。
- **遗留/限制：** 播放照片沿用现有ArtDesk事件主图/封面解析（一事件一个展示主图；附加图库多图不各自成为新帧），重要事项没有照片按文本参与；按周周一到周日，未定/无效日期独立帧。未验实体手机性能、系统休眠/切后台长时精度、所有历史艺术方案。上述不影响本轮明确场景自动化通过；K44待人工验收，原K33/K41.1/K43等未提交工作保留。


## K43 · 底部时间轴、单绳照片和多绳照片墙 · 2026-12-27

展示模式可切换三种布局、真实比例和等距。顶部临时切换后可在展示方案中保存，经典编辑保留。类型检查、构建（包体提示）、专项回归、隔离 Edge 六组合、拖动缩放、定位、照片详情、按行设置入口、默认刷新及事件不变检查通过。npm test 的任务时钟问题仍见 KNOWN_ISSUES。待真机和人工验收。

## K33 · 艺术轴展示方案整合 · 2026-12-27

已修复艺术轴草稿直接完成后回退，隔离 Edge 已验证直接应用、改动再应用、取消和移动窗口刷新。K33 艺术轴已接入组件与展示方案，保留旧版导入和完整沉浸播放。待人工验收，未提交。类型、构建、专项回归及隔离 Edge 通过。npm test 的任务租约用例在系统时钟下失败，见 KNOWN_ISSUES。

## 前次交接


## K41.1 · Explore 1024px 横屏响应式测试断言校准 · 2026-12-27 · waiting_review / IN_PROGRESS

- **范围：** 只修改测试脚本 `scripts/explore-polish-browser-smoke.cjs`；没有修改任何产品 CSS/ExplorePage/数据层/Repository/K40 Runner/CI/旧断言标准，也没有删除历史报告或测试步骤，未提交/推送/部署。产品实际两栏布局按原样保留。
- **先实测再校准：** 截图与独立CDP真实DOM（artifacts/test-results-k411-layout-measure.json）确认：768×1024与820×1180为单列，主/档案分别724/776px等宽、档案在主内容下19px、position static；1024×768 coarse/dark为两栏，内容总宽952、主列644px + gap26 + 档案282px sticky，两列scrollW等于clientW，rootScroll=docW=innerWidth=1024，无页面横向溢出；四个操作44×44/更大、位于视口内且elementFromPoint命中。两栏主列644≥600且超档案宽2倍，侧栏270–300范围，设计合理，不强迫产品改单列。
- **测试校准：** tablet循环从统一“列数=1/hero≥width-70”改为按视口声明detailCols（768=1，1024=2）。共同验证：root/doc/inner无横向溢出、主题暗色真、4操作≥44px且非重叠/在视口内/命中、6标签≥44px、layout display grid、实际列数、hero宽度等于布局内容宽。768/820：主/档案同宽、档案静态且在main下；1024：档案宽270–300、main≥600且≥2×档案、同top、20–32px间隙、两列内部无横溢出、sticky。新增结构化info `Tablet detail layout measurements`。
- **补齐320：** 发现原polish仅390/768/1024，按本轮必须验证320×568的要求新增 `small-320` 真实coarse/dark浏览器组（不改其他步骤）：浅/暗主按钮均48px、宽258且在视口内；暗色创建Sheet高528.23占320宽、bottom568、字段16px、底部两个按钮各48px且无横溢出；保存后暗色详情六tab44px、四操作44px/可达不重叠，rootScroll/docW=320。产生small-320三张新截图。此新增只是补必要视口覆盖，不降低旧断言。
- **最终验证（K40 runner未改，新报告）：** `browser-explore-polish` **exit0**，report `artifacts/test-results/2026-12-27T00-06-42-460Z-browser-explore-polish/report.json`，status passed/exit0/duration47290ms/counts1 passed；完整日志 `artifacts/visual/k38-1/logs/polish-2026-12-27T00-06-43-277Z-36596.jsonl`，161 events、0 errors，passed groups：light:media-assets、browser:desktop、browser:mobile、browser:small-320、browser:tablet-768-portrait、browser:tablet-1024-landscape。桌面媒体/失败占位/灯箱/暗色；390键盘Sheet/选择器/归档；320小屏暗色Sheet；768单列；1024暗色两栏全部通过。早期K41.1失败日志/报告仍保留，最终通过以最新为准。
- **必要检查：** runner typecheck exit0（2026-12-27T00-07-32-274Z）；explore exit0 counts2/2（…00-07-48-524Z）；build exit0（…00-07-49-988Z，仅既有大chunk提示）；git diff --check与context check exit0。原始K40失败报告/日志未删；success截图tablet-1024-landscape-detail.png/lobby.png及small-320三张生成。
- **收尾：** K42 / K41.1 waiting_review，engineeringState IN_PROGRESS，commits[]；K41 R1保持待验收，K40/K39与此前工作保留。K38.1-POLISH-B已校准待人工验收，无该问题遗留的技术阻塞；未宣称整体K38.1人工最终验收或远端CI/CD完成。


## K38.1-R1 · Explore 手机端触控尺寸回归修复 · 2026-12-27 · waiting_review / IN_PROGRESS

- **任务边界：** 只修 Explore 手机「创建主题」hero主按钮真实高度；仅修改 src/pages/explore.css 一行作用域规则+注释。未改 ExplorePage/Repository/模型/Dexie/生命周期/备份同步、全局Button、测试runner/断言/CI；未清理历史证据，未提交/推送。
- **根因 A类真实产品回归：** baseline `.explore-hero-actions [data-ui-button] { min-height:48px }` 被后来追加的粗指针通用 `.explore-page [data-ui-button], .explore-detail-actions [data-ui-button] { min-height:44px }` 同优先级后置覆盖。K40原失败 report `artifacts/test-results/2026-12-26T23-38-55-879Z-browser-explore-polish` 与 mobile-FAILURE截图/JSONL保留。
- **最小修复：** 在 pointer:coarse 媒体块内通用规则后增加 `.explore-page .explore-hero-actions [data-ui-button] { min-height:48px; }`（更高作用域优先级仅恢复此hero，不回升其他44px触控或共享全局样式）。文字保持flex center/line-height20/font15，宽度随现有布局。
- **新实测（artifacts/test-results-r1-touch-measure.json，独立临时profile不改测试）：** 390×844 浅/暗均高48、宽314；320×568均高48、宽258；820×1180均高48、宽125；三档min-height48、文本垂直中心偏移0、按钮在hero actions内、page overflow-x clip无横溢。`browser-explore-polish`新日志实测mobile createH=48，移动组完整通过（包括键盘后sheet、暗色、归档/恢复、长列表）；桌面完整组与tablet-768-portrait组通过；未动暗色/禁用/加载规则，polish已实际通过暗色编辑器/选择器及移动底部sheet操作。
- **必要验证（K40 runner不变，新报告追加，原报告保留）：** browser-explore-polish **exit1**（新report 2026-12-26T23-55-19-311Z...；原触控失败消失，新停最后tablet-1024-landscape）；browser-explore-persistence exit0约52.1s（desktop/mobile/small-320/tablet820/landscape844+合成v10）；typecheck exit0；explore exit0(counts2/2)；build exit0（仅既有大chunk警告）；git diff --check exit0。
- **尚未解决 B类测试断言（非本次可改）：** K40 polish脚本把768/1024两档都断言详情单列/档案下移。实际CSS @container(max-width:900)只使≤900一列；1024×768横屏coarse(无侧栏、宽1024)采用基础两栏主内容+282px主题档案，失败截图 tablet-1024-landscape-FAILURE-await-tablet-detail.png 显示布局完整、无裁切横溢，功能/尺寸正常。按TESTING应归B测试假设；本次明确禁止改断言/扩围改布局，故browser-explore-polish未通过、K38.1最终验收仍待后续获授权校准1024断言或产品设计再重跑。不将“手机修复通过”写成polish全绿。
- **状态：** K41 / K38.1-R1 waiting_review，commits[]，全部K32–K40/此前未提交工作保留；下一步人工验收主按钮修复并决定是否另授权处理B类断言。


## 最新文档：AI 开发工作流完整版（2026-12-27）

- [AI_WORKFLOW.md](AI_WORKFLOW.md) 已扩展为长期多模型协作规范（原文保留主旨，非另建重复文件）：接收任务字段/范围澄清；先读 AGENTS→CURRENT_STATE→相关模块文档/KNOWN_ISSUES/TESTING，Git状态核对；按需代码读取与扩围条件；允许/可能需要/禁止修改及公共保护清单；开发过程记录。
- 分层测试明确为 Level 1 局部（相关单元/适用组件/必要typecheck，UI需相关真实浏览器）、Level 2 关联（上下游/集成/浏览器/必要类型构建）、Level 3 完整回归（核心公共/全局/DB/时间轴引擎/路由/基础设施/发布或系统性问题）；影响决定级别，不按Token省必要测试，也不形式化全跑；失败A/B/C/D按TESTING，不虚构当前不存在的组件/E2E能力。
- Token效率：不重读未变文件、不重扫全仓、优先状态/结构化索引/Git Diff/已有报告/相关日志；控制分析/输出/测试成本；阶段写精简结论控制上下文。多Agent统一事实优先级、任务池认领/worktree/isolation/进度/接手检查/禁止重复开发和覆盖。
- 记录规范列CURRENT_STATE/CHANGELOG/KNOWN_ISSUES/FEATURES/DECISIONS及对应模块文档触发条件；第十节提供任务开始/开发过程/测试验证/任务交付四段模板及交接必填。AGENTS新增“AI开发流程强制引用”，明确AI_WORKFLOW是唯一流程、TESTING是测试执行/验收、CURRENT_STATE是事实摘要，不允许冲突自定规则。
- 本次仅修改 docs/AI_WORKFLOW.md、AGENTS.md 与 CURRENT_STATE.md；未改业务/测试脚本/数据/依赖/CI，未 commit/push。验证：`node scripts/context.cjs check` exit0、`git diff --check` exit0；文档规范不运行产品测试，未新增测试结果。

## K40 · LifeWorkshop 测试体系与 CI/CD 工程规范 · 2026-12-27 · waiting_review / IN_PROGRESS

- **范围：** 仅工程测试/文档/CI，不改正式业务或依赖。交付：docs/TESTING.md 十节规范并保留旧模块明细附录；AGENTS统一入口/失败分类/验收；scripts/run-verified-check.cjs 无依赖结构化报告；package test:types/context/report/explore/fixture/build/browser:explore/browser:explore:polish 别名；.github/workflows/ci.yml；ARCHITECTURE/FEATURES/KNOWN_ISSUES/DECISIONS D26/CHANGELOG/HANDOFF/project-state。先前K38.1第二阶段只改测试脚本/fixtures与K38.1产品代码/回归状态均保留。
- **审查事实：** 本地实际为 Windows、Node v20.19.0、npm 10.8.2、Edge；Playwright/Vitest/ESLint/gh/act 均未安装。现有测试是自写 Node CJS、旧 PowerShell 与 CDP，没有独立组件测试、完整 E2E、覆盖率或 lint。本次未改依赖锁或既有测试数据；Git remote 为公开的 Sincuyang/life-workshop，本地 HEAD a2581c0 dev/deepseek，远端 main 1d4c440，无 commit/push。公共 GitHub API 审查 has_pages=false、homepage=null、新增前 workflows total_count=0、environments=0，无现成部署。详见 TESTING§10。
- **实际本地验证：** 统一 runner 的完整报告在 artifacts/test-results：typecheck exit0；test（npm test 的 12 个逻辑/模拟脚本）exit0；context exit0；build exit0（仅既有大 chunk 提示）；explore exit0（counts 2/2）；media-fixture exit0；browser-explore-persistence exit0（约49.7s，本机已有 Vite 被复用且未关闭）；browser-explore-polish exit1（已知真实 A 类产品回归）。npm run test:explore 与 test:context 别名 exit0，node --check runner exit0，YAML 静态解析成功。GitHub Actions 远端因未 commit/push 且无 gh/act，npm ci、云端 runner、Edge、自启 Vite 与 delivery 均未实际观察，不写远端 CI 成功。
- **报告/环境事实：** runner写<time>-id/report.json(命令级counts total/passed/failed/skipped,gitCommit,dirty,type,command,duration,exitCode,acceptance)+stdout.log+stderr.log；浏览器JSONL已有阶段/原始异常/失败截图/exitCode。当前本地运行全部复用既有5173 PID31720，没有停止用户服务；runner空闲时自启动/终止Vite分支未本机动态验证，仅代码及CI目标。临时目录/历史产物未清理；K38.1遗留两lw-k381目录保留。
- **未解决/风险：** 1) K40当时发现K38.1手机hero按钮48→44真实A类CSS回归；该问题已由K41/K38.1-R1修复（见最新块），重跑polish余1024横屏B类断言不一致，完整polish仍未通过，CI仍不包含该诊断作阻塞门禁。2) 远端工作流、npm ci、Windows runner实际执行未验证；需用户明确commit/push后看首个run。3) CI只自动类型/逻辑/context/build+Explore持久浏览器，不覆盖所有既有cjs/ps1、无真实Worker/D1/Android/组件/E2E/coverage/lint/性能。4) CD仅生成手动下载候选artifact和SHA，没有Pages/host/credentials/deploy/release，不称已部署。5) 报告counts是命令步骤数不是断言数；unclassified需人工A-D。K40 waiting_review/IN_PROGRESS未提交；下一步人工验收工程规范及批准后续产品修复/提交推送。

## K38 · Explore 本地持久化 · 2026-12-27 · waiting_review / IN_PROGRESS（待人工验收）

- **范围/边界：** 用户授权第一阶段仅本地持久化。实现 Dexie v11 新表、Repository、K36接入、真实主题生命周期、多主题关系与引用保护。**未改 Cloudflare/Worker/D1/同步 allowlist/备份 v5/Studio数据/原件硬删除/权限系统。** 主题与关系只在本机 IndexedDB，刷新保留但不同步且不被v5备份导出；原件失联不恢复，只识别失效。界面、交互文档、状态均如是标注，不把K38称完整备份/多设备。
- **新增生产文件：** src/lib/exploreRecords.ts（无依赖规则/墓碑/排序/确定性关系ID）、src/lib/exploreRepository.ts（Dexie事务读写+归属校验+只读catalog/works）、src/features/explore/useExploreCatalog.ts（liveQuery投影）。修改 src/types.ts（Explore正式/墓碑类型）、src/db.ts（v11只加exploreThemes/exploreMemberships及索引，无回填）、src/lib/explore.ts（视图成员可选元数据、排序保留子类型，不再由页面作真相源）、src/pages/ExplorePage.tsx与src/pages/explore.css接入；必要引用保护改 src/lib/assetUsage.ts、src/store.ts（deleteAsset拒绝、deleteEvent孤立清理跳过）、src/pages/AssetLibraryPage.tsx（用途/删除禁用提示）；package.json纯回归入npm test。文档：DATA_MODEL/ARCHITECTURE/FEATURES/INTERACTION/DESIGN_SYSTEM/KNOWN_ISSUES/DECISIONS D25/CHANGELOG/HANDOFF/TESTING/CURRENT_STATE/project-state；K37顶部标明第一阶段已实施待验收。旧 scripts/explore-browser-smoke.cjs 转新浏览器验收入口，新增 pure/persistence-browser 脚本。
- **实现事实：** 大厅书架 主题/已归档/回收站。创建/必填校验/编辑/真实封面引用；归档独立盒按钮/取消归档；删除仅softDelete移回收站并保留archivedAt/active memberships；回收站详情只读恢复或永久删除；purge同事务把主题/成员变最小脱敏墓碑且不回原件。Restore保原ID/名称/未移出成员，已移除不复活。添加四类（事件、直接asset、全局plan、当前空间workspace的Studio work），确定性SHA256(themeId+type+context+targetId)关系ID、唯一索引、幂等添加/removedAt软移出/同ID重入。原件不复制。
- **归属/失效/保护：** theme.workspaceId必填不可原地改；Explore按activeWorkspaceId读取、切空间key重挂清UI暂存。event/work必须当前同空间（由collection→workspace求；work须columns存在且settings数组有id）；asset/plan为适配层全局资源，用户显式选择后才记accessScope global、sourceWorkspaceId不伪造；读取仍重新解析，global非授权。删除事件/计划/作品后关系保留但invalid，横幅和面板明确不计有效计数、不展示原题图、不重建、可只移出关联，其他有效成员/主题正常。findExploreAssetUsage把保留主题有效直接asset成员/封面纳入素材用途：deleteAsset拒绝，deleteEvent孤立清理跳过；移出最后关联/永久清理后才可按原逻辑删未用素材。工作空间删除保留主题行（所有者不存在则不可见不可操作）与该全局asset/blob；实际空间管理UI删除测试通过。
- **验证（本机真实结果）：** npm test exit0（所有旧回归及新 Explore persistence regression；explore浏览器脚本不在npm test）；npm run typecheck exit0；npm run build exit0（Vite产物 CSS173.69kB/gzip34.27kB，JS1,322.97kB/gzip412.44kB，仅既有大chunk提示）；git diff --check exit0。真实Edge node --experimental-websocket scripts/explore-persistence-browser-smoke.cjs exit0输出 EXPLORE_PERSISTENCE_BROWSER_PASSED：desktop全生命周期/隔离/purge/asset保护/多主题/失效+ mobile390 / small320 / tablet820 / landscape844 / synthetic v10 migration。v10合成旧库验证由旧Dexie建立真实旧schema+event/workspace/settings，升v11后Explore空、旧数据保持，主题关联旧evt_legacy及reload通过。人工查看 artifacts/visual/k38 关键截图（空大厅、创建详情、失效横幅/面板、回收站桌面手机、320四按钮、合成旧库）。CDP截图超时有限重试3次，属K09类测试工具间歇，未称根除。
- **未做/未验（待验收边界）：** 云同步/多设备冲突、D1/Worker、备份v6导入导出merge/replace不包含Explore、全局原件回收站、Studio迁移/恢复、权限系统均未实现/本批禁止。实体设备/真实软键盘、暗色独立截图未验证；工作空间删除后的主题无UI恢复途径是当前容器生命周期遗留。K38 waiting_review / IN_PROGRESS，commits[]，未提交未推送；原K32–K36及所有既有未提交工作保留。下一步人工验收本地范围，未授权不进入同步或备份阶段。

## K36 · Explore 探索空间 · 2026-12-27 · waiting_review / IN_PROGRESS（待人工验收）

- **范围：** 在保留 K32-K35 及全部既有未提交改动上新增 Explore。大厅青绿 Creative 真实封面主题卡、名称/介绍/数量；主题搜索（含成员真实标题）、最近整理/名称/内容最多排序；创建必填校验、介绍、真实影像封面选择、编辑、确认移除仅预览；有内容主题/无结果/全空态。详情概览/时间/相册/内容/计划/画布；移动390/320原底部五入口不变（探索从工作空间抽屉），创建/编辑/选择为底部sheet，六tab手机3×2全部可见；平板2列、桌面3列宽首卡。截图人工查看 artifacts/visual/k36 关键桌面/手机/平板/相册/预览选择/空态。
- **真实数据只读：** src/lib/explore.ts 只用当前栏目 events、全局 assets/assetUrls/assetRefs、store.importantEvents、Dexie studio.v1当前栏目作品。初始建议主题仅引用实际存在ID（有图事件/即将计划/视觉素材等），空来源不造记录。事件详情通过原 openEditEvent/EventDialog；素材定位原 /library?asset；画布跳 /studio?board 且实测打开临时新建真实Studio作品；计划只读到日期阶段，不改完成。相册合并显式assetId，不同事件同示意mock不误去重；视频只读。
- **明确非持久化：** 新主题、改名/描述/封面、成员加入/移出、删除都只在 ExplorePage 模块内存（按栏目）；SPA内跳离再回保留，整页刷新重置初始建议。不写 IndexedDB/D1/备份/同步，不复制图片/原件，不调用栏目删除，不提供原件删除或回收站；没有新依赖/表/schema。D24/ARCHITECTURE/INTERACTION/KNOWN_ISSUES 已记录；不得称正式主题持久化或整个Explore已STABLE。
- **实际文件：** 新增 src/lib/explore.ts、src/pages/ExplorePage.tsx、src/pages/explore.css、scripts/explore-regression.cjs、scripts/explore-browser-smoke.cjs；修改 src/modules/registry.json、src/modules/registry.ts（/explore注册；移动五项primary不变，仅mobileOrder顺移并在抽屉加入探索）、scripts/module-registry-regression.cjs（14模块）、package.json（新纯回归入npm test）。同步 docs/ARCHITECTURE.md、DESIGN_SYSTEM.md、INTERACTION.md、FEATURES.md、TESTING.md、KNOWN_ISSUES.md、DECISIONS.md(D24)、CHANGELOG.md、HANDOFF.md、CURRENT_STATE.md、project-state.json。没有修改 Home/Library/Timeline/Studio业务代码或它们的CSS；它们既有工作树改动/成果原样保留。
- **验证：** npm test exit0（含新 Explore regression与14模块registry）；npm run typecheck exit0；npm run build exit0（1856模块，CSS169.04kB/gzip33.59kB，JS1,304.06kB/gzip408.16kB，仅既有大chunk提示）；真实Edge node --experimental-websocket scripts/explore-browser-smoke.cjs exit0输出 EXPLORE_BROWSER_CHECK_PASSED。桌面验证主题4真实建议/3图1计划、封面/搜索无结果清空/内容量排序、创建报错保存、六视图计数与真实内容、暂存取消不生效/确认3项、已加入禁用/无重复、移出计划后原表不变、编辑、取消删除保留、确认仅删主题；Studio临时作品加入并打开 /studio?board验证；删除全部仅预览达空态，刷新恢复建议；原 events/assets/refs/importantEvents/contentRelations/studio works 序列化前后原始对照无变化（除为测试在独立profile用原Studio正常保存1作品）。mobile390 coarse验证五项底栏+抽屉、单列、详情/相册、3×2六tab高44、创建/选择sheet完整在视口；320单列、820/844两列、无页面级hscroll/控件可达；旧首页/时间线/Studio/资料库/探索共享外壳跳转通过。一次新脚本Page.captureScreenshot CDP 30s timeout，无产品改动重跑全通过，按K36-V2/K09登记，不称根除。
- **未解决/验收限制：** 主题与关系明确为临时预览不是持久化；真实软键盘、实体手机/平板、暗色截图、真实上传asset动态相册/资料库跳转、上千内容性能未充分验证；CDP截图偶发超时沿用K09类测试可靠性。K36 waiting_review（in_progress，未提交未推送），不自动改其他模块/不进入持久化，待用户验收。

## K32 最终状态 · 2026-12-27 · completed / STABLE（仅已验收范围；工作树未提交）

- **最终审阅与收口：** 用户已完成 K32 最终审阅并原则上通过本次交付，明确指示任务池 `waiting_review → waiting_merge → completed`，将已验收范围标记为 `STABLE`。K32 最终 `status:"completed"`、`engineeringState:"STABLE"`；`acceptedStableScopes` 仅为 **K32-A Timeline Overview 坐标与恢复**、**K32-B Studio 模式相机恢复与 ResizeObserver 事务**。其他功能/模块不因此自动 STABLE；KNOWN_ISSUES 的 U1–U5/V1–V2、K31-OBS/K09 及原 K01/K04/K06/K08/K09 保持开放。整个 K32 工作树仍未提交、未推送，HEAD 仍 a2581c07fb8ad7c1c96c0e39417fec9d407786ec；本轮收口没有修改业务代码、样式或测试逻辑。
- **未提交完成的真实依据：** 标准完成需要真实提交，但本次用户明确“不执行 git commit/push”且要求 completed。任务 `commits:[]`，不伪造/借用 SHA；记录 `completionEvidence:{kind:"user-approved-uncommitted-delivery",approvedBy:"user",noCommitRequested:true,...}`。为让该经用户批准的例外可被结构化状态验证，仅对 scripts/project-state.cjs 做了窄状态校验调整（completed 仍须真实 commits，或必须有具名 user 批准依据）；AGENTS.md 已写入例外及后续一旦提交应补真实证据的规则。这是状态工具修正，不是业务/样式/测试逻辑修改。
- **本次状态收口验证：** `node --check scripts/project-state.cjs` exit0；`node scripts/project-state-regression.cjs` exit0；`npm test` exit0（状态工具变更未破坏原回归）；`node scripts/context.cjs check` exit0（25 files、local links、schema markers、project-state OK）；`git diff --check` exit0。对照 waiting_review 备份：其他任务 0 个发生变化、features/modules/decisions 内容均未变，只有 K32 状态及批准例外元数据/事件变更；没有改业务代码、样式、测试逻辑，没有 commit/push。
- **实际收尾文件：** 更新 docs/ARCHITECTURE.md、docs/DESIGN_SYSTEM.md、docs/INTERACTION.md、docs/CURRENT_STATE.md、docs/CHANGELOG.md、docs/HANDOFF.md（§34）、docs/KNOWN_ISSUES.md（K32收尾登记）、docs/TESTING.md、docs/FEATURES.md、docs/DECISIONS.md（D23）、docs/project-state.json。AGENTS.md 为前序已写入的长期验收规范，本轮保留。没有新增正式提交、没有新增临时数据文件或日志。
- **K32 代码范围（均仍未提交）：** 修改 src/pages/Studio.tsx（单一 commitCamera/viewMode权威 ref、modeTransactionRef、layout-effect恢复、RO仅普通Edit补偿、移除延时/rAF/transition，新增Studio内直接模式切换条）；修改 src/features/timeline/TimelineCanvas.tsx、MobileTimelineControls.tsx（Overview临时free-scale/纯fit/恢复/移动入口）；修改 src/index.css、src/pages/studio.css（K32共享模式条与Studio非编辑chrome）；新增 src/lib/canvasModes.ts、src/components/CanvasModeBar.tsx、src/features/timeline/timelineOverview.ts；修改 package.json（新纯回归入npm test）；新增 scripts/canvas-modes-regression.cjs、scripts/timeline-overview-regression.cjs、scripts/timeline-overview-browser-smoke.cjs、scripts/studio-modes-browser-smoke.cjs。旧未通过 WIP overview-modes-browser-smoke 已从工作区删除并由两份专项脚本替代，原件仍在 pre-stage-b 快照。上述未提交组合不包含 K30/K31 重做；其提交/测试仍保留。
- **文档内容：** ARCHITECTURE 明确 CanvasMode/Modules、Timeline free/fixed屏幕公式/δ不变量/全部可见卡+轴fit、Studio本地cam及屏界、唯一writer/快照/token/layout/RO；DESIGN_SYSTEM 记录Edit/Overview/Presentation视觉区别、共享条结构/44px触控/HUD/inset、Studio临时第二行与遗留、组件/响应式/验收；INTERACTION 记录入口、拖缩、只读、互切、退出/刷新/数据规则；D23记录两根因、选择与拒绝方案；KNOWN_ISSUES登记U1–U5/V1–V2。
- **最终复跑（2026-12-27，本收尾轮）：** `npm test` exit0（全部回归，含 Canvas modes/Timeline overview）；`npm run typecheck` exit0；`npm run build` exit0（CSS index-CKZC0HoT.css119.34kB/gzip24.54kB，JS index-BuhzwdUx.js1,247.47kB/gzip391.06kB，仅既有>500kB提示）；真实 Edge `node --experimental-websocket scripts/timeline-overview-browser-smoke.cjs` exit0 输出 TIMELINE_OVERVIEW_STAGE_A_BROWSER_PASSED；`node --experimental-websocket scripts/studio-modes-browser-smoke.cjs` exit0 输出 STUDIO_MODES_STAGE_B_BROWSER_PASSED:67 checks；`git diff --check` exit0；`node scripts/context.cjs check` exit0。此前同一代码已另行通过既有 `studio-smoke.cjs` 宽回归（分组/剪贴板/连线/箭头/刷新/媒体/触控/Blueprint）；旧 timeline-navigation smoke 在阶段A曾一次日期交接失败、原样重跑过，根因未确认，不写成全绿/不关闭K09。最终额外复核旧成果：K30 `presentation-mode-browser-smoke.cjs` 通过输出 PRESENTATION_MODE_BROWSER_CHECK_PASSED；K31 `journal-calendar-browser-smoke.cjs` 连续两次 exit1，日志先 INITIAL 后在最终移动触控 `CDP timeout Input.dispatchTouchEvent`，源码未改且纯 calendar 回归通过，登记 K31-OBS/K09，本收尾不修复、不宣称旧浏览器最终全绿。
- **已知遗留（不得遗漏）：** K32-U1 移动共享模式栏右侧按钮裁剪，Studio第二行切换条视觉未整合（触控尺寸/横滚可用但观感遗留）；K32-U2/K09 旧 Timeline navigation browser smoke 间歇失败；K32-U3 Studio模式切换动画已移除、暂不实现；K32-U4 Timeline纵向Overview不自动fit；K32-U5默认Studio种子卡原布局重叠，fit不自动避让；K32-V1仅桌面Edge+390×844 CDP模拟、无实体机；K32-V2非编辑持续 resize退出补偿实现有覆盖但缺专项浏览器证据、模式中刷新未专项验证；K31-OBS最终补充K31浏览器两次touch CDP timeout、根因未确认（K31源码未改）。既有K01/K04/K06/K08/K09等不关闭。没有把纯函数/编译通过冒充完整视觉验收；没有为消除这些遗留扩改代码。
- **保护/下一步：** K32完整快照在 artifacts/context/k32-pre-stage-a-snapshot、k32-pre-stage-b-snapshot（含patch/tar/SHA256）；它们是忽略目录恢复证据，不是Git交付物。用户已通过最终审阅；K32 任务 completed，只有已验收范围 STABLE。未提交、未推送，不将 completed/STABLE 写成已有交付提交或发布；U1–U5/V1–V2 等仍开放，处理它们必须另立授权范围。

## K32 阶段 B 实现与验收记录 · Studio 相机恢复（2026-12-27，用户已审阅认可）

- **开始前保护：** artifacts/context/k32-pre-stage-b-snapshot/ 保存 Stage A 后完整 tracked patch、tracked working tar.gz、untracked tar.gz、SHA256、status 与 HEAD a2581c0。核对确认阶段 A 的 TimelineCanvas.tsx、timelineOverview.ts、mobile controls、CanvasModeBar、index.css、timeline-overview 两脚本哈希未变；本阶段生产改动只在 src/pages/Studio.tsx（新增浏览器脚本 scripts/studio-modes-browser-smoke.cjs）。
- **单一 camera 权威：** Studio 的 camRef 由唯一 commitCamera(nextOrUpdater) 同步写入，React cam state 仅镜像；所有 pan/pinch/wheel/zoom/fit/添加卡片自动机位、普通 resize 补偿和退出恢复都改走该入口。无其他 setCamState/camRef 写入。viewMode 同理由 commitViewMode 同步更新 ref+state，事件闭包读权威 ref，避免旧 state。
- **确定性的模式事务：** modeTransactionRef 单调 token；每次进入、直接 Overview↔Presentation、退出均递增并使旧 fit/restore 失效。modeSnapshot 保存原 camera、stage viewport、panel/ids/multi/tool/ai；首次进入 Edit 外模式建立，跨非编辑模式切换保持，最终退出才取走。fitModeCanvas 校验 token，在 `useLayoutEffect([viewMode])` 中按最终 DOM/stage 一次计算并 commitCamera；没有 rAF/timer 驱动 camera。退出在事件内同步恢复 UI/camera，layout effect 记录最终 stage 尺寸，如期间窗口变化只按 snapshot 与新 stage 差值补偿一次。
- **ResizeObserver：** 只记录 stage 尺寸；仅 `viewModeRef.current==="edit"` 且没有当前 token 的 modeRestoreRef 时把半尺寸差一次性加给权威 camera。退出恢复事务由 layout effect 消费，observer 因已记录最终尺寸而得到 dx=dy=0；若 React 合并同 tick enter/exit 未触发 layout，下一次真实普通 resize 会根据 snapshot viewport 识别为已取消事务并正常处理，不永久吞掉 resize。Entering/非编辑 resize 不写 camera。
- **已移除：** pendingCameraRestore、postExitCamera、modeTransitionTimer、animateModeCamera/cancelModeCameraAnimation、modeTransition state、70ms/330ms setTimeout、CSS transform 320ms transition 与旧 rAF mode fit。Studio 仅余既有创建 board 的 requestAnimationFrame(()=>fit(...)) 与下载 URL 30s revoke setTimeout，均不参与模式恢复/camera 补偿。
- **直接切换 UI：** 在 Studio.tsx 内为两个非编辑模式加最小 `data-studio-mode-switch` 全览/演示切换按钮（复用共享 canvas-mode-bar 样式，无 CSS 修改），以便真实操作验证 Overview↔Presentation；不扩大 K30 的 Timeline showcase。
- **改动文件：** src/pages/Studio.tsx；新增 scripts/studio-modes-browser-smoke.cjs（旧未通过 WIP scripts/overview-modes-browser-smoke.cjs 已由两份分工明确的 Timeline/Studio 新回归替代并从工作区删除；完整原文件留在快照）。本阶段未改 Timeline 任何文件或 K30/K31 成果。
- **验证结果：** `npm test` exit0（全部原回归 + Canvas modes + Timeline overview）；`npm run typecheck` exit0；`npm run build` exit0（1849 modules，JS1,247.47kB/gzip391.06kB，CSS119.34kB/gzip24.54kB，仅既有大 chunk warning）；`git diff --check` exit0；`context.cjs check` exit0。真实 Edge `node --experimental-websocket scripts/studio-modes-browser-smoke.cjs` exit0：67 checks，覆盖 Edit→Overview→Edit、Edit→Presentation→Edit、直接 Overview↔Presentation、同任务快速连续进出/切换、退出后立即拖动及连续两次 wheel zoom、撤销/重做后 Dexie 自动保存、面板/选择/活动手绘工具恢复、普通编辑 resize 1280×800/1160×780/390×844 中心补偿、各退出后 ResizeObserver 保持、业务数据raw对照、Presentation只读拖动/Delete不变数据、390×844 触控模式栏与全览/演示恢复。真实 Edge Stage A timeline regression 在 B 后重跑 exit0。既有 `node --experimental-websocket scripts/studio-smoke.cjs` exit0：分组/剪贴板/连线/箭头与刷新/图片/合成WebM/触控缩放/Blueprint复制等全通过（证明保留其他 Studio 功能）。截图 artifacts/visual/studio-stage-b-overview.png、presentation.png、restored-edit.png、mobile-overview.png、mobile-edit.png 已实际查看。
- **阶段 B 收尾记录：** 上述为阶段 B 当时实现/证据；用户已审阅认可阶段 A/B。最终审阅后任务已 completed，已验收范围 STABLE，剩余风险与最新验证见顶部最终状态块；工作树仍未提交未推送。

## K32 阶段 A 实现与验收记录（2026-12-27，用户已审阅认可）

- **长期规范：** [AGENTS.md](../AGENTS.md) 已增补“以实际验收为完成标准”：明确功能场景验收、UI/动画/缩放/拖拽/布局/状态必须真实浏览器验证、修改即测且先定位根因、禁止补丁堆叠；新增工程状态 STABLE/IN_PROGRESS/BLOCKED/BROKEN（与任务池工作流状态分开）；要求每次结束更新 CURRENT_STATE，新 Agent 必读 AGENTS+CURRENT_STATE 并核对实际代码而非历史推断。
- **开始前保护：** HEAD a2581c07fb8ad7c1c96c0e39417fec9d407786ec；原 K32 全部未提交内容已保护在 artifacts/context/k32-pre-stage-a-snapshot/（tracked patch、path-preserving tar.gz、未跟踪文件归档、SHA256SUMS、status、HEAD）。未回滚已完成 K30/K31。
- **阶段 A 已完成（未提交）：** 新增 src/features/timeline/timelineOverview.ts：将 fixedCardZoom 屏幕常数偏移与 free-scale S(z)=clamp(1.15z,.36,.82) 分开建模，统一输出相对 pan extents，以二分求最大可读 fit zoom、安全 inset 居中；固定内容在 z=.08 仍不可容纳时返回 limiting=readability 并居中，不生成几千像素 panic pan。TimelineCanvas Overview 改为临时 free-scale（不改写/不持久化用户 fixedCardZoom 偏好）、纯模型 fit、布局 effect 后一次 setCamera；Overview 期间不重投影/不持久化 camera/不写 event x/y，隐藏 horizontal footer 避免 fit 自身改变 viewport；退出恢复原 camera、panel、selection、quick-create 与 viewport，ResizeObserver 在 overview 中只记录尺寸。normal edit fixedZoom 的 reproject/persist/拖动/调整仍有效。
- **阶段 A 实际修改：** AGENTS.md；新增 src/features/timeline/timelineOverview.ts、scripts/timeline-overview-regression.cjs、scripts/timeline-overview-browser-smoke.cjs；修改 src/features/timeline/TimelineCanvas.tsx、package.json（仅加入新纯回归）；任务状态 docs/project-state.json。K32 之前未提交的 Studio.tsx/studio.css/CanvasModeBar/canvasModes/MobileTimelineControls/index.css/旧 overview smoke 仍在工作区，不应误认为阶段 A 修改或已完成；阶段 B 未实施。
- **阶段 A 验证（全部通过）：** npm test exit0（含 new Timeline overview regression）；npm run typecheck exit0；npm run build exit0（1849 modules，JS 1,246.58kB/gzip390.72kB，CSS119.34kB/gzip24.54kB）。真实 Edge scripts/timeline-overview-browser-smoke.cjs exit0 输出 TIMELINE_OVERVIEW_STAGE_A_BROWSER_PASSED：1440×900+390×844，fixed偏好true原始数据在Overview实际按free-scale渲染，store camera与纯fit一致、实际DOM卡片/全轴在安全区，zoom/pan/refit无事件/偏好改写，退出camera/panel/设置恢复且随后normal edit wheel仍执行fixed reproject保持screen宽。截图 artifacts/visual/timeline-overview-stage-a-desktop.png、-mobile.png、-restored-edit.png。既有 timeline-navigation-browser-smoke 在本阶段首次运行日期交接触发一次断言（2026-12-28→2027-01-18，exit1），原样重跑通过；属该旧冒烟既有间歇性，不据此关闭问题，也不作为阶段A新增回归。
- **Git/下一步：** 分支 dev/deepseek，HEAD仍a2581c0，未提交未推送；临时 Vite 已停。K32 任务池已认领/in_progress。阶段 A 只作为 STABLE candidate，整个 K32 仍 IN_PROGRESS/BROKEN旧未提交Studio路径仍待阶段B。等待确认阶段A验收后只进入 B：Studio单一权威camera写入、事务令牌、移除70/330ms延时补偿，不改K30/K31；B完成并全套回归后才允许标记STABLE和提交。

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


## K33 · 艺术轴方案复用 · 2026-12-27

K33 第一阶段已验证，任务池 pending_claim（后续阶段待认领）。dev/deepseek 基于 a2581c0，叠加已有 K32 工作树。艺术轴跨场景播放已通过 Edge 桌面主路径，完整统一方案体系待开发。详见 HANDOFF 末尾。


## K34 · 首页 · 2026-12-27

K34 首页局部视觉与快捷记录已在工作树实现，等待人工评审。类型检查、构建、首页回归和隔离 Edge 通过。实体移动设备仍待验证。

## K35 · 资料库 · 2026-12-27

K35 资料库 UI 已在工作树实现，待人工评审。未新增表、持久主题或全局回收站。

## K53 · 云同步省请求模式（本地集成 dba2b6d）

默认前台联网每 30 分钟最多启动一轮自动同步，恢复网络、切回页面与重载沿用本机冷却。云同步中心可选仅手动。429、每日额度错误会推迟自动重试。手动同步仍可用，实际请求数随分页与媒体变化。
独立审查通过。任务树 npm test、typecheck、build 通过，集成后 node scripts/cloud-schedule-regression.cjs、node scripts/regression.cjs 和 npm run build 通过。未访问生产 Worker，未更新已安装客户端或发布。回退参考 9caa689。
