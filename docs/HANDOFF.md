# 模型交接摘要 · 2026-12-26

## 2026-12-31 · K111 已整合到 5173 并发布 0.4.3

K111 已完成，`fd8c662` 经 `08ddced` 合入，保留 `.worktrees/K111` 和 5214，无需再次应用。GitHub main 已包含 [Android 0.4.3](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.3) 的发布源码 `a45670d`。安装前先备份，独立预览包数据不会自动合并。下一步在真机检查系统图库多选、权限、后台返回及 HEIC，详见[当前状态](CURRENT_STATE.md)。

## 2026-12-31 · 统一素材库与相册增强

5282 已通过人工验收，38 个路径按清单整合到主区 5173，与其余主区改动一并推送至 GitHub main。已发布 [Android 0.4.2](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.2)（5，调试签名），旧版本已保留。待真机验收。先读 [当前状态](CURRENT_STATE.md)。整合前重叠文件备份与清单位于 ../lw-collections-1231/5173-snapshot。5282 隔离工作树保留。复测时请用全新测试配置，记忆联合回归需要独立端口与同一份源码，勿使用个人数据库。专项命令见 [记忆测试](MEMORY_TESTING.md)。

## 2026-12-30 · 0.4.1 右侧工具栏与下载纠正

隔离验证及 12 个文件的整合清单在 ../lw-package-verify-1230-0453/changes041.json。保留主区原有 208 个路径的改动。npm test、构建、288 项连线、40 项触控用例、全屏、导航和记录页回归通过。初次隔离构建的 Capacitor 路径及默认签名不适用，均未发布。使用配置的 Android 用户目录中与旧版证书指纹匹配的签名重新构建。Android 示例单测通过，不能替代真机测试。

正式附件 LifeWorkshop-0.4.1-mobile-debug.apk 共 6,119,357 字节，SHA-256 为 5bbc95f4b52e281a2cc219473aa5a9732a2f81836a241d59784845d9d79da2c0。21 个包内资源与打包输入一致。见 release.log 和 release-*.png。公开回下载和校验文件均返回 200，原 20 个附件保留。线上 [bead83a](https://github.com/Sincuyang/life-workshop/commit/bead83a9e1efc198254c4d944830cb0cfb4896ce) 仅更新 README。

## 2026-12-30 · 全屏版下载入口

复核确认最新 APK 与已发布的全屏版相同，沿用原附件。更新 v0.4.0 的标题、说明和 GitHub 首页下载入口。远端 main 的 [e1d25de](https://github.com/Sincuyang/life-workshop/commit/e1d25de91e02d02ed96bb24e658cb93be2071be0) 仅修改 README.md。本地已同步文档内容，未合并分支。匿名回读两处首个下载链接与校验链接一致，均返回 200，哈希与本地文件一致。20 个附件的编号、文件名、大小及摘要均未变。核验记录见 ../lw-release-readme-1230-0435。

## 2026-12-30 · 全屏版补充发布

按用户确认将 LifeWorkshop-0.4.0-fullscreen-debug.apk 和同名校验文件追加到原 GitHub Release。安装包 6,118,761 字节，SHA-256 为 287fc82f640ce6392cf54d9bdd230739fc6aa139d19be5bb73b4047cb1e12923。公开下载返回 200，校验一致。前后清单见 ../lw-focusui-1230 的 before-public-release.json 和 after-public-release.json。未改标签、历史附件及发布正文，未提交或推送。

## 2026-12-30 · 右侧工具与全屏

基线 1e14dc0 叠加 204 个未提交路径。隔离验证见 ../lw-focusui-1230 的 focus6、nav6、trace2、actions6、matrix1、surface1、density2、edge1、logic 与 android-final 日志。类型、构建、纯逻辑、288 项连接线、38 项触控矩阵及 Android 单测通过。../LifeWorkshop-APK/LifeWorkshop-0.4.0-fullscreen-debug.apk 仅供本地验收，未上传、提交或推送。

## 2026-12-30 · 手机单侧工具栏

基线 1e14dc0 叠加 199 个未提交路径，隔离联验目录为 ../lw-edgeui-1230。类型、构建、npm 全套纯逻辑、288 项连接线检查及 Android 单测通过。Chrome 触控矩阵 38/38，结果见 edge2、surface2、cal2、matrix5、nav1、actions1、panels、drag、motion 日志。安装包为 ../LifeWorkshop-APK/LifeWorkshop-0.4.0-edge-timeline-debug.apk，签名与 compact-actions 一致，19 个网页资源校验通过。未提交、推送或上传。

## 2026-12-30 · GitHub Android 体验包

新版 LifeWorkshop-0.4.0-compact-actions-debug.apk 共 6,111,621 字节，SHA-256 为 bd6fb26caa83d3441bc8ea3f95861daec4484a764c29f0dc17da0ab5af8e9b54。见 ../LifeWorkshop-APK/。构建、测试和匿名下载证据见 ../lw-apk-compact-1230-0204/。Git 任务历史回归需从原仓库运行。Gradle 在独立英文路径下使用隔离的 Android 用户目录，只读指定与上版相同的调试签名。保留首次失败证据。后续优先核验真机覆盖安装、提醒权限与触控。

## 2026-12-30 · 常用操作优先

预览 5330。对照及复测见 ../lw-lessui-1230/ 下 before、test2、motion、matrix、panels、presentation3、surface2、drag2、calendar、photos、nav、readable、arrangement、contracts、logic、types、build-final 日志。触控端测试先打开对应「更多」，方案重载需等待新文档就绪。保留前轮失败日志。变更文件及哈希见该目录 verified-merge.json。

## 2026-12-30 · 界面过渡

界面与动效脚本已本地集成。后续扩展用稳定的视图标识触发，不绑定相机或输入值，不用 React key 重建页面。验收建议连续切换记录与时间线，再横屏拉出素材箱，开启系统减少动态效果后复查。

## 2026-12-30 · 横屏分栏与展示位置条

横屏素材箱宽度和画布留位共用 CSS 变量，拖动期间保持列宽。触屏编辑切换经典展示再返回时恢复面板，避免遗留点选监听。验收先试平板打开素材箱拖图到日期，再切换展示滑动和点日期。主区及隔离版已核对，未提交或发包。

## 2026-12-30 · 时间线与素材箱

本地集成前逐项核对原有 186 个未提交路径，按清单合入 8 个界面文件、3 个测试脚本。旧设置 rail 或两项同时开启时显示日期标记，单独沿轴卡片及隐藏继续生效，无数据迁移。K04、K92 已暂停，保留工作树并核对原修改。后续真机检查横屏导航、素材箱尺寸和拖放落点。

## 2026-12-30 · 自动回忆播放界面

本地集成版已联验，预览 5325。手机重点验收自动收放、单卡看全、转屏和退出。旧的 K84、K89 已随 M5 集成，本次复核过期任务后登记暂停，原工作树、测试证据不动。保留所有未提交改动。未打包、未发布。

## 2026-12-29 · 年份和月份字号

5317 的 /journal 为隔离预览。../lw-year-1229/ 保留基线、联验树和 journal2、multi2、photos、build-final 日志。仅带回 JournalCalendar.tsx、calendarDates.css 和 journal-calendar-browser-smoke.cjs。完整年月保留在标题无障碍名称中，回归分别校验可见年份、月分隔和跨年同步。

## 2026-12-29 · 日历多选

5316 的 /journal 为隔离验收入口。../lw-calbatch-1229/ 内的 base、main、check 分别用于带增量的基线、实现与联验、独立测试脚本。回退只对比 verified-merge.json 中 6 个文件的本轮差异。逻辑报告见 main/artifacts/test-results/2026-12-29T15-25-09-653Z-test/report.json，Chrome 日志为 calendar-final、journal-final、photos-final 和 lifecycle 各 .log。保留 batch2.log 的初次系统返回失败证据。复测按本机 Run.ps1 串行运行，使用独立测试库。

## 2026-12-29 · 长轴与触控交接

隔离预览 5312，入口 /studio?arrange=1、/timeline 和首页。../lw-gesture-1229/ 下 base 是带原增量的基线，main 为联验树，axis、agenda、tray 分工独立。verified-merge.json 记录本轮带回文件的原始、测试和落地哈希。回退时只反向应用本轮差异，先核实后续改动。未提交、推送或发布。

最终逻辑报告在 main/artifacts/test-results/2026-12-29T15-16-36-033Z-test/report.json。浏览器日志见同级工作目录的 axisFinal、arrboxFinal、agenda1、tray1、hold3、memhold、journal、workflows、density、studio 各 .log。复测按本机 Run.ps1 单个运行，编排测试可设 LW_COMBINED_GLYPHS=1。旧脚本固定的 Edge 字样不代表实际浏览器。

## 2026-12-29 · 大图库交接

保留 ../lw-scale-1229/ 的 base、main、classic、media 独立树及日志。5302 为本次 main 的本地验收服务，非正式个人数据。复验用隔离 Vite 端口和本机 AgentBrowserTests/Run.ps1，逐个运行 large-gallery、presentation-mode、memory-lifecycle、memory-m3、memory-glide、timeline-density 的 browser-smoke 脚本。大图库脚本只用于独立测试库。large-classic-regression.cjs 可传旧版工作树目录比对投影。

下一步真机重点看冷启动、快速跨年跳转、照片替换后打开的详情、密集日期缩放和多次切换布局后的内存。不要清理用户素材来复测。

## 2026-12-29 · 展示滑行候选

本地 showcase-glide-debug APK 供手机、平板验收。优先试快速甩动后按卡片刹停、再点打开、改为捏合、横竖换向、靠边停住。若整行已放得下，横向无剩余空间时自然停止。证据在 ../lw-glide-1229/ 的 before-observe.log、after4.log、verified-merge.json 和 apk-verified.log。退回时只比对本次增量，不能覆盖已有相机改动。

## 2026-12-29 · 日历与卡片验收候选

journal-photos-debug APK 和 .sha256 已追加至 [GitHub v0.4.0](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0)，公开下载校验通过。先在真机测试点日期拍照、取消返回、相册与资料库混选、普通保存与勾选已发生，再确认平板横屏长按多图显示。保留 ../lw-journal-1229/ 隔离现场。若需回退，只对照 base 和 verified-merge.json 中的 9 个路径逐段核实。

## 2026-12-29 · 移动性能候选

按 [复测说明](PERFORMANCE.md) 使用独立 Chrome 串行复测。优先在手机和平板验证双指转单指、快速连续定位、惯性打断、日历长按与甩动、横屏方案的首尾参数。保留原有工作区和隔离证据，未更新正式 APK。

## 2026-12-29 · 交互审查后续本地 APK

- 入口 main.tsx 在 index.css 后加载 compactLandscape.css 和 pages 下的 libraryLandscape、findLandscape、studioLandscape。时间线内部继续用 phoneLandscape.css。独立工作树仍保留，主工作区已纳入本轮结果，不要从早期副本整目录回拷。比对清单在项目外 ../lw-ux-1229-2/guard-final.json。
- 见[交互审查](INTERACTION_REVIEW.md)与[验证记录](CURRENT_STATE.md)。短横屏先试日历、资料库多选、探索和搜索返回、创作拖放、事件取消、回忆选内容与退出，再转竖屏。真机重点检查刘海、手势条、软键盘与返回键。
- 验收包 LifeWorkshop-0.4.0-interaction-review-debug.apk，版本号 0.4.0（3），沿用原调试签名。构建时单次注入 VITE_LW_ACCEPTANCE=true，安装页显示「本地验收版」。同一文件及校验文件已按授权追加至 GitHub v0.4.0，附件 ID 964502601、964502803。原公开包与应用内的旧下载地址不变，请使用[新版直链](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.0-interaction-review-debug.apk)。现有构建体积及 Android 工具链警告保留，不在本轮调整。

## 2026-12-29 · 统一设置与横屏工具

沿用本地改动。入口由 modules/registry、SettingsPage 和 AppShell 管理，子页继续使用 /backup、/sync、/download。TimelineCanvas、MobileTimelineControls 负责交互与展示历史，phoneLandscape.css 只处理时间线内的手机横屏，timelinePosition.css 管理竖屏七项工具，timelineNavigator.css 按触控条件设置尺寸。工作台和艺术轴草稿预览仍各自独立。

复核脚本为 module-registry-regression、timeline-touch-matrix-browser-smoke、presentation-mode-browser-smoke、timeline-navigation-browser-smoke。下载、备份的旧 PowerShell 入口断言同步更新，未在个人数据上执行恢复。安装包位于项目外 LifeWorkshop-APK 目录，未提交或发布。下一步用手机检查 320 高度横屏、全屏返回、开孔与系统导航区，尤其注意工具栏和底部进度条的触控边界。

## 2026-12-29 · 触控定位和资料库多选

主控接续未提交改动。TimelinePosition、TimelineCanvas、VerticalTimeline、MobileTimelineControls 负责经典轴导航及工具面板。偏离轴线过远的卡片只临时居中，可回到轴线。PresentationDialog、MemoryTimeline、ShowcasePosition 和回忆设置复用已有命令。资料库从 AssetLibraryPage、LibraryBatchDelete 到 store.deleteLibrarySelection，复核逻辑在 photoRemoval 和 usage。正式数据库结构和云端未动。

已验证 npm run test:report、TypeScript 构建、288 项连线、隔离浏览器的导航与展示方案，以及 memory-lifecycle-browser-smoke 的批量删除、撤销确认、并发正文保护和失败回滚。APK 在项目同级 LifeWorkshop-APK/LifeWorkshop-0.4.0-quick-tools-debug.apk，签名和上一版一致，15 个内置网页文件通过哈希核对。Android 原生单测只有一项示例。

下一步用手机和平板检查旋转、输入日期、系统返回与多选删除。复验前运行 node scripts/context.cjs check。没有提交、推送或上传 APK。

## 2026-12-29 · 日历与卡片编辑

JournalPage 复用 RecordRemoval 的 DeleteRecordButton，删除处理中禁用保存和离开。journal-calendar-browser-smoke 通过放弃新建与修改、取消删除、同日多条仅删当前记录、两张照片原件及文件仍在、四种触控尺寸按钮可达、长按预览和原有编辑回归。

## 2026-12-29 · 重要事项导入

ImportantAssistant、ImportantEventsDialog、lib/importantImport、importantEvents 和 store.importImportantEvents 复用现有记录字段。npm test:report 通过。important-dialog-browser-smoke 初次未处理替换确认而超时，补齐取消与确认分支后，七种屏幕尺寸、JSON 代码块、YAML 文件、无效输入拒绝、重复跳过、模拟写入失败回滚重试、草稿保留及刷新后编辑通过。提示词仅含手输需求、当天日期、字段及示例。

## 2026-12-29 · 全部栏目

AppShell、WorkspaceManagerDialog、TimelinePage、TimelineCanvas、EventVisibility、MemoryPlayer 接入汇总。npm test:report、Android 构建与单测通过。memory-picker-browser-smoke 初次跨布局比对遇到编辑聚合，改为同展示布局核验后通过，覆盖跨空间排除、隐藏项、默认回忆选中、切回单栏、浏览不改写记录及默认栏目。仅本地 LifeWorkshop-0.4.0-all-columns-debug.apk。

## 2026-12-29 · 展示位置滑块

ShowcasePosition 由 MemoryTimeline 和只读自由画布使用。npm test:report、memory-density-browser-smoke、Android 构建及单测通过。本地 LifeWorkshop-0.4.0-showcase-slider-debug.apk 已核对签名与内置资源。

## 2026-12-29 · 自选事件播放

EventRange、MemoryPlayer、MemoryPicker、PlaybackSettings、sessionSource 和局部样式已联调。npm test:report、memory-picker-browser-smoke（含播放途中隐藏和恢复默认）、showcase-playback-browser-smoke、Android assembleDebug 和 testDebugUnitTest 通过。仅本地包 ../LifeWorkshop-APK/LifeWorkshop-0.4.0-event-range-debug.apk，已核验签名和内置资源，未上传。

## 2026-12-29 · 日期长按

沿用 JournalPage 的 days、images 和 studioPhotos。DayPeek 只读取已过滤的日期数据，不改变当前日期或草稿。Edge 首次派发触摸超时，重新聚焦测试页后完整日历脚本通过。真机重点复查系统长按菜单和松手后的点击抑制。

## 2026-12-29 · 仅本地的照片清理版

删除记录沿用 deleteEvent 并保留原件。照片由 reviewPhotoRemoval 生成待确认清单，deleteReviewedPhoto 在同一写事务重查，移除选定事件、解除其余引用、补封面，再经过 removeUnusedOriginal。清单变化或原件删除被拒时回滚。未修改数据库与云协议。保留新增的两个未跟踪源文件及原有 Android 返回实现。Edge 测试在独立副本启动；跨页重开与打包界面不刷新路径均已检查。

## 2026-12-29 · Android 系统返回

附件 963505154 包含前两版修复。MainActivity 经 OnBackPressedDispatcher 发送可取消的 lifeworkshop:back，页面优先处理弹层和局部控件，再按 BrowserRouter 历史回退，非首页无历史时替换到首页。未消费则移到后台。浏览器测试模拟事件，无真实按键验证。整合时注意纳入新增 src/lib/androidBack.ts。

## 2026-12-29 · 触控底栏

最新测试附件 963474528 包含状态栏避让与四项导航，旧附件保留。手机脚本先模拟视口再导航，避免启动刷新销毁测试上下文。两项 Explore 脚本在 Node 20 下用 --experimental-websocket 接入独立 Edge 测试页。延续状态栏真机待验收事项。

## 2026-12-29 · Android 状态栏修复测试包

GitHub v0.4.0 资产 963437121 对应 1e14dc0 加本地 capacitor.config.ts 修正，非原标签源码重建。签名与上一测试包相同，17 项 Web 资源一致。隔离构建先遇签名锁拒绝访问，改用临时 Android 用户目录只读复用原调试证书。测试类路径编码不匹配和离线依赖缺失在使用本机 GBK 编码、补齐依赖后解决。未更改正式签名或测试。下一步见 KNOWN_ISSUES 的真机检查。

## 2026-12-28 · 正式合并与本地提交

- d2fc54d 保存 245 个非队列路径。分类、岁数卡、重要事件编辑分别以 73276e2、438a4fc、35bac9a 双亲合并。9ab928c 再纳入岁数卡日常可见性与测试模块定位适配。代码树 7080b8a334dd4c0760f2af9542642b0714512856 与本次提交前全量验收内容一致。
- 各任务在独立工作树逐项运行对应 Edge 用例，合并后再次运行三项。主区 npm run test:types、test:report、test:build 通过。先前 37/37 联合回归对应同一份业务代码。6 个既有文件末尾空行按原件保留。此次只同步三个队列任务，不代表其他开发中任务已验收。原工作树和证据均保留，未推送，未部署 Cloudflare。

## 2026-12-28 · 七项本地整合交接

- K102 df0801a 的两个文件在本轮前已存在。分类脚本在 5173 首跑因 Vite 带时间戳的 store 与测试导入的实例不同而超时，改用实际模块地址后原断言全部通过。业务页未改。
- K103 424691f 的 AgeBook.tsx 和 age-book-browser-smoke.cjs 追加日常可见性过滤与反例，K105 4e23266 的 ImportantEventsDialog.tsx 和 important-dialog-browser-smoke.cjs 原增量接入。5173 临时 Edge 配置核对闰日、零岁、跨年、隐藏和旧记录、长列表返回及重要事件草稿切换、七档尺寸和重开。
- K110 接入 MemorySettings.tsx、memoryPhotoReadability.css、photo-readability-browser.cjs。来自 5235 组合版的三文件与工作树一致。验证三档预设、四个视口、手调、保存重开及严格模式隔离。memory-density-regression 945 组、occurrence-playback-regression 通过。
- 新增 K04 timeline-touch-matrix-browser-smoke.cjs（36/36）、K08 theme-media-capacity-regression.cjs（10/10，含超限请求拦截与 v7 恢复）、K93 relationship-network-regression.cjs。K93 独立示例修复重复键。首次在主区运行浏览器检查时中断，单独设置 Vite 缓存和关闭示例热更新后复跑通过，未替换主区关系图。5234 仅用于内存示例，未访问私人数据。
- npm run test:types、test:report、test:build、test:fixture 均通过。5275 是隔离的合成数据端口，已逐文件核对 5173 实际提供的四个业务文件。记忆回归证据见 artifacts/test-results/1798445758258-memory-readiness-s47GEg/report.json。未跑真实手机、真实云或长时 soak。
- 交付与回退依据在同级目录 LifeWorkshop-EventSync-1798442898450/remaining-5173-1798445300761/。final-code.json 和 docs-delta.json 列出改动，before/ 存原文件，logs/ 保留失败与通过记录。正式合并需单独获得提交授权并核对主区适配差异，尤其是 K102 的测试和 K103 的事件可见性。先对照哈希，再决定如何处理已在主区的改动，不要直接重放补丁。

## 2026-12-28 · 5271 事件同步 v2 验收后整合至 5173

- 基于 integration/lifeworkshop 4064b0f 核对 237 个未提交路径和暂存区，按哈希合入 18 个路径。原候选 5271 保留验收时内容。主区另含经授权的上传回执校验，不要再整体套用候选。
- 原候选会把上传中途旧服务返回的 200 说明误判为成功。原件和批次分别复现，重试会漏传。现按 Worker 实际回执校验，异常时不确认本轮进度。模拟服务曾逐批重置游标，已修复模拟并复测，未放宽断言。
- 5173 用临时 Edge 核对 /sync 连接至本机模拟 Worker，1366、820、390 三档布局通过。主区运行 test:types、test:report、test:build、test:fixture 和 Worker 回归通过。涉及写入的记忆系统脚本要求隔离端口。用与主区比对一致的源码在 5273 验证，双端 8/8 见 artifacts/test-results/1798444578228-event-sync/report.json，包括 PUT、POST 途中回退、恢复重传、旧版拒绝、日常视图及手动连接。
- 运行 node scripts/memory-readiness.cjs --browser --scale 的结果和 37 项模拟冲突见 artifacts/test-results/1798444570622-memory-readiness-nI1aVe/report.json。未跑长时 soak、实体双机或真实云端。
- 同级目录 LifeWorkshop-EventSync-1798442898450/accepted-5173-1798444066549/ 保存原件快照 before/、验收增量 delta.json、追加校验 receipts.json、最终变更 final.json 和测试日志。回退须逐文件比对，保留后续修改。未提交、推送或部署。真实云启用前须另行确认，先备份、停用共享存储的旧服务并升级设备。

## 2026-12-28 · 5251 验收通过，近期安排与回忆归档已整合至 5173

- 仅合入核对过的增量，保留其他未提交工作、原暂存区和候选副本。主区与候选的源码、测试和 package.json 逐文件一致。主区 5173 和候选 5251 使用各自的本地库，未搬运用户数据。无需再次套用候选补丁。
- 5173 独立 Edge 配置核验了事件管理、日历、Studio、回忆选片、移动端 8 项及 Explore 两组检查。5251 与 5173 在 1366、820、390 三档宽度的首页入口、面板尺寸、页签和默认选项一致。主区 test:types、test:build、test:report、test:fixture、时间轴连接和记录年月均通过。
- 记忆及安排写入测试要求非 5173 端口。早期 5264/5265 在 Vite 源码预检或首屏加载超时。重新从主区复制并校验 269 个源码、公共资源和配置文件，临时端口 5266 提供相同版本，测试命令仍从主区执行，未放宽断言或超时。9 组安排用例、播放退出 4 项和 memory-readiness --browser --scale 全部 37 项通过，见 artifacts/test-results/1798442418670-memory-readiness-dFQmYl/report.json 和 artifacts/test-results/1798442435907-event-policy/report.json。
- 本地整合证据保存在同级目录 LifeWorkshop-Agenda-1798439479566/accepted-5173-1798441998065/，含 delta.json、before/ 和 logs/。若需回退，仅对照当时的前后哈希逐项核查，禁止用旧快照整体覆盖后续开发。真机、真实云和完整 30 分钟长播未在本轮验证。无 Git 提交授权，未强行更新任务池为 completed。

## 2026-12-28 · 5239 人工验收通过，已在主区 5173 验证

统一数字记忆以主区未提交文件为当前交付。保留 5205、5239 及其他工作树，禁止按旧任务池状态重新覆盖。核对路径为 `.worktrees/K100/artifacts/accepted-5239-1798438361355/`，含 manifest.json、applied.txt、before/ 和主区测试日志。before/ 仅为工程文件副本，不含个人库。主区最终报告在 `artifacts/test-results/1798439040769-memory-readiness-ros3Y6/report.json`。与 5239 同源，首轮预检超时及热刷新干扰日志均保留。专项套件需使用非 5173 独立端口和项目外临时浏览器目录。

首次在原浏览器打开 5173 时可能将本地 Dexie 从 v11 升至 v12。用户已确认备份前置，未代用户读写真实库或合并两个端口的数据。勿对 v12 强行降级。v7 备份与云端能力不同。后续涉及新模型先复核原件、关联、同步保护及跨端限制。当前未获 Git 提交授权，勿将任务池状态强制标记 completed。

## 2026-12-28 · 主控调度接手与只读演练

先读[当前状态](CURRENT_STATE.md)和[看板](TASK_BOARD.md)。本次仅维护协作规则。没有新增任务 ID、认领、续租、释放、合入、同步镜像或运行后台服务。主控保留其他会话全部现场。项目规则未提交，旧树可能读到历史版本。

**上批证据。** 本机 `.worktrees/K67/artifacts/M1-joint-review-1798404103683.json` 指向 5212 隔离候选、六项任务、检查和文件哈希。六组专项、类型、npm test、构建、context check 已在该候选运行。旧界面脚本使用兼容副本，独立和联合分别 78/78，不能视为正式旧脚本已修。云端仅模拟。此次核对清单与证据哈希，未重新测试业务。缺少本机产物时先补齐证据，不能假设服务仍在线。

**只读演练。** 假设收到“在资料库按引用来源筛选”。这是 L2 界面需求，若改变原件删除或共享模型则按 L4。先查 `lookup 原件` 与 `task K70`，确认已存在的查询和保护，不重复造服务。下列命令在集成根执行过，文件名仅是预检输入。

```powershell
node scripts/context.cjs plan "资料库引用详情按来源筛选的独立测试用例" --files scripts/asset-usage-filter-regression.cjs
node scripts/context.cjs plan "资料库引用详情按来源筛选的界面接入" --files src/pages/AssetLibraryPage.tsx
node scripts/context.cjs plan "资料库引用详情来源字段与原件保护兼容" --shared --depends K70 --files src/store.ts src/lib/memory/usage.ts
```

| 分类 | 真实预检与假设分工 |
| --- | --- |
| A | 独立用例无文件冲突。集成根有未交付改动，三个 plan 都阻止新托管写任务。此时可由测试角色设计零引用、多个来源与查询失败用例，另一角色只读查调用方。 |
| B | 界面命中 K68，需核对旧 K38。另查 tasks 和 Git 才能发现已释放的 K70 同页差异。先定筛选只影响显示，删除保护读取全库。页面由主控指定唯一写入者，等基线与占用解除后接线。 |
| C | 公共路径命中 K69，且显式依赖 K70 未完成，另有 K38 历史提示。优先复用查询接口。确需修改时待依赖、协议所有权和授权满足再预检，不用 ack 绕过活动占用。 |

三次预检还列出 K33、K34、K35、K43、K45 缺少范围声明，接手要核对历史。假设执行时先做独立用例，再在隔离候选核对关联图和资料库，最后验证筛选不影响删除、重新加载和备份。触及原件生命周期则跑完整必要回归。此次演练没有创建筛选功能或实际派发这些写任务。

**本轮检查与断点。** 已运行 `node scripts/context.cjs check`、`node scripts/project-state-regression.cjs` 和共享状态 validateState，记录于规范维护范围。下一位先运行 `node scripts/context.cjs tasks`、`node scripts/context.cjs board` 和 `git worktree list --porcelain`，查 K70、K68、K69 的实际差异及交接，再决定可执行的已授权工作。工作树或模型切换时按[恢复规则](WORKTREE.md)重新核对。禁止把候选当主线，也不能由租约推断人工验收。

## 2026-12-28 · K56 验收并整合至 5173（本地未提交）

- 使用 K56 工作树内 artifacts/integration/density-preview-1798396769334 的验收版。原任务工作树组件与浏览器脚本不含最后的避让修正，保留现场，勿覆盖主区。
- 5173 的 Vite 热更新会给 store 模块附加时间戳。原测试注入了不同实例，主区脚本改用页面已加载的地址，等待就绪并核实 16 条测试记录已聚合，保留全部原断言。
- 主区通过 240 组相机和视区用例、同日千条、288 组连线、945 组展示排版、图形与编排回归。Edge 五组布局截图在 artifacts/visual/timeline-density-1798398220448。交互补测脚本在 artifacts/integration/accepted-K56-1798398071720/check-focus.cjs。首次模拟触控发生 CDP 超时，开启焦点模拟后，单独触控与整段交互均通过，已验证编辑取消、展开恢复、拖动、滚轮、双指及刷新后原始日期与坐标。

## 2026-12-28 · K54、K55 集成

- 主区使用之前联合验收的 K55 八文件，已包含 K54。勿再用早期 K54 文件覆盖排版。未提交，保留 K58–K65 及现有开发树。
- 5173 使用临时 Edge 配置。memory-density-browser-smoke、启用 LW_COMBINED_GLYPHS=1 的 arrangement-browser-smoke、showcase-playback-browser-smoke 均通过。编排初跑出现 CDP 超时，换用独立测试目录后原脚本重跑通过。

## 2026-12-28 · K58–K65 已整合到主工作区，待授权提交

- K58 素材结构包、K59 工作流填写、K60 共享素材选择与引用概览、K61 页面接入及时间编排、K62 本机模板、K63 AI 助手、K64/K65 合并恢复映射须配套保留。已按验收范围逐文件比对，未执行生成提交的合并命令。工作树仍有各自的未提交原件，不要将预览目录或整棵工作树覆盖回来。
- 主目录运行 `node scripts/run-verified-check.cjs typecheck`、`node scripts/run-verified-check.cjs test`（完整 `npm test`）、`npm run build -- --outDir artifacts/integration/accepted-workflows-1798393880467/build` 均退出 0。专项覆盖结构包、模板版本、17 种工作流、助手、编排、时间线契约和恢复。Vite 有大包提示。
- 5173 上使用 `node --experimental-websocket scripts/material-workflow-browser-smoke.cjs`，另跑 `assistant-browser-smoke.cjs`、`arrangement-toolbox-browser-smoke.cjs` 和 `arrangement-browser-smoke.cjs`，均退出 0。证据位于主目录 `artifacts/visual/` 下的 `workflows-1798393976812`、`toolbox-1798394017508`、`arrangement-1798394038864`。工作流桌面与手机截图和 5205 验收版逐字节一致，未验证实体设备。
- 下次先核对 `git status -sb -uall` 和共享任务池。主目录 `artifacts/integration/accepted-workflows-1798393880467/manifest.json` 记录本次 49 个路径与指纹。当前无新提交号，不将任务标记为已提交合并。

> **最新发行（2026-12-26）：v0.4.0 Android APK** — 发行页 <https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0>，release id `498517248`；tag 指向 `0879454c9da859143cbc81e54cda688d44cf3124`。APK 资产 `life-workshop-android-v0.4.0-debug.apk`，5,580,375 字节，SHA-256 `56fb948f050da93fbbff0ac2565ade4b4931165c53c0526ec94b65d23c44ba66`，versionCode 3/versionName 0.4.0，minSdk 23/target 35，Android Debug 签名 v1/v2 已通过 apksigner。APK 由最新 `dev/deepseek` 源码实际 Gradle 构建并刷新 `dist/`；未做真机安装或旧版覆盖升级验证。下文第 1–22 节中“未发布/未构建 Android/dist 未刷新”等描述是当时历史状态，以本条最新发行记录为准。

> **自主协作（2026-12-26）：** 新需求先运行 `node scripts/context.cjs status`，用 `lookup`/`task`/`feature` 查现有状态再定位代码；认领/释放用 `claim`/`release`，详细协议见 [AGENTS](../AGENTS.md)，机器可读事实源为 [docs/project-state.json](project-state.json)，记录见第 24 节。

> **v2 共享任务池（2026-12-26 升级，见第 25 节）：** D13 的单进行中 JSON 认领已由 D14 替代。运行状态在 Git common dir 的 `lifeworkshop/state.json`，原子锁串行；`worktree <ID> <model>` 推荐认领并创建独立 `.worktrees/<ID>`，`heartbeat`/`progress`/`message`/`events` 支持中断接管，`transition` 处理审查/合并；`intake` 录入和拆分自然语言需求。新增 Skills：lw-takeover、lw-claim、lw-review-merge。MCP/自动调度/可视化暂缓（D15）。

本文件面向下一次接手，记录项目事实、证据与待办，不依赖任何模型的聊天历史。当前可操作摘要见 [CURRENT_STATE](CURRENT_STATE.md)，问题编号见 [KNOWN_ISSUES](KNOWN_ISSUES.md)，长期取舍见 [DECISIONS](DECISIONS.md)。

> **2026-12-26 后续进展：** K11 客户端防护已实现，仍待真实 Worker/设备端到端复验；K02、K05、K07、K12、K13、K14 已修复并经隔离/真实浏览器验证，K15–K19 按标准模式合并修复并通过纯逻辑与类型检查。K10 测试入口防护已修复、K09 已增强等待与诊断但未关闭（第 21 节）；K03 缓存清理范围已修复并加 VM 回归（第 22 节）。分别见第 13–22 节，其余状态见最新测试与问题表。

**用户阶段约束（2026-12-26）：** 当前优先功能完整、业务逻辑正确、数据与系统稳定。界面只需整洁可操作，不投入视觉美化；遵循现有架构/文档，业务逻辑、数据模型、状态和 UI 解耦，尽可能复用现有实现，不硬编码、不新增框架/依赖/复杂架构、不擅改核心交互或删除既有功能。核心架构或复杂交互的取舍要记录备选并等待确认；高级 UI、复杂交互与架构审查留给后续更强模型。每个任务完成都需回写实际完成内容、文件、数据结构变化、测试、未决问题、技术债与需高级模型优化项。

**开发效率约束：** 按风险选择快速（低风险局部检查）、标准（相关模块测试＋必要类型检查）、严格（数据/备份/同步/迁移/核心架构的完整回归与受影响集成）。优先读本文件/CURRENT_STATE/相关文档，不每次重扫全项目，不重跑不受影响的检查，不每改一点全套构建/浏览器，低风险相关小修可合并。高风险必要验证不得省略。具体分级已写入 [AGENTS](../AGENTS.md)。

## 1. 角色与 Git 基线

- **当前负责开发的模型：DeepSeek（临时接管）。** 上一个开发模型是 GPT；用户说明 GPT 因使用额度耗尽而被强制中断。
- **当前分支：`dev/deepseek`**，跟踪 `origin/dev/deepseek`。DeepSeek 后续开发只在本分支提交，不直接写 `main`，不强推。
- **已验证的交接快照：`1d4c440b4284a1a6eef627881b9d5adf9bff633a`**，父提交为 GPT 最后的已提交基线 `4d259b82987a776dfce105d677db8b875baa4010`。快照同时已快进推送到 `origin/main`，并作为 `origin/dev/deepseek` 的起点。
- 本文件及接手基线文档在 `1d4c440` 之后提交，接管汇报时的文档提交是 `a43be4d1abfdd416d14e2b38e0d04f7950f22ef5`，其后的提交包括交接编号更新与 K11 修复。精确 HEAD 用 `git log -1 --format='%H %s' dev/deepseek` 核对。交接时 `main` 仍停在快照，没有带上 DeepSeek 后续提交。
- 远端是已经存在的 `https://github.com/Sincuyang/life-workshop.git`，不是新建仓库。通过本机已有 Git 凭据调用 GitHub API 核实：登录账号 `Sincuyang`，仓库 `private=false / visibility=public`，权限为 admin / maintain / push / triage / pull。因已有远程且用户未要求改变可见性，DeepSeek 没有把公开仓库改为私有，也没有新建平行仓库；推送前已做敏感信息审计。
- 本轮 `.gitignore` 以外没有改动 GPT 的代码、资源或需求；没有回滚、删除或重写 GPT 的提交。快照前工作树为 34 个已跟踪修改加 37 个未跟踪文件；DeepSeek 补全 `.gitignore` 后保存为单个交接提交。

## 2. 上一模型遗留的任务与中断判断

可以从工作树、mtime、文档和测试确认的事实：

1. 提交 `4d259b8` 之后，GPT 未提交任何 Git 检查点。残留内容包括应用图标/PWA 壳更新、协作文档与七项仓库技能、主题画布的扩写、人生树与其他创作空间、时间轴艺术视图，以及扩充后的逻辑与浏览器检查。完整文件分类见第 5 节。
2. `docs/CURRENT_STATE.md` 最后修改于 20:31，之后到 21:05 仍有 `src/pages/Studio.tsx`、`src/components/ArtDesk.tsx`、`ArtScene.tsx`、`scripts/creative-checks.cjs` 等改动。旧状态页只完整描述了截至 20:29 左右的主题画布验证，**没有覆盖中断前最后一批创作空间/时间轴艺术改动**；`CHANGELOG` 也未记录这批追加，`TESTING` 未写扩展检查入口。此漂移已由本次交接文档修正。
3. 快照前 `.git/index.lock` 是 20:36:12 创建的 0 字节文件；检查时无 Git 进程在运行，其它索引读取正常。DeepSeek 把它移到 `.git/index.lock.interrupted-20261226-203612.bak` 保留证据后，暂存、提交、推送均正常。无法从锁本身确定 GPT 当时执行的具体 Git 命令。
4. **未知项：** GPT 的最后完整任务卡、剩余验收清单、它认为哪些改动已经完成，以及额度耗尽时是否还有未落盘内容，均无法从仓库确认。本文件只写可复查的事实，不把旧状态页的“已通过”当成完整验收。
5. 旧状态页给出的下一步是“优先用隔离数据验证 K02 与 K08，修复另定范围”。这不是新的用户指令；本轮阶段目标仍是业务正确性、完整性、稳定性和回归优先。

## 3. 已完成的功能（有实现且本轮有验证的部分）

- **主题画布：** `/studio` 的 12 类主题、时间轴/自定义轴/自由画布、预设与空白、日期轴与无日期轴的顺序、图层/多选/组合/复制粘贴/连线/手绘、图片裁剪/旋转/透明度/锁定/背景、短 WebM 元数据与刷新恢复，以及放回人生时间线后从横轴和竖轴返回原作品。DeepSeek 复跑标准 `studio-smoke` 通过。
- **人生树与其他创作空间：** 提供 14 类树模板（逻辑回归核对各模板几何，UI 实际新建并验证首个模板）；枝干点击、手动/自动塑形切换、拖入记录引用、编辑原事件后的引用更新、只移除展示引用而不删除事件；足迹地图、人生相册、记忆星空、人生旅途、关系网络、目标成长树、情感时间线、年度回顾可进入编辑画布；时间轴艺术视图可切主题、保存两套方案、增加颜色节点、拖控制点、播放/暂停及刷新恢复。扩展 `spaces` 检查第二次运行通过，但首次运行出现 K09，不能宣称稳定通过。
- **前序已提交能力：** 时间线、日历记录、洞察、素材/模板/内容库、备份/恢复界面、Cloudflare 同步、PWA/下载中心等已有历史实现。本轮我们的自动检查覆盖了它们相关的部分逻辑与路由，不等于所有 UI、真实云端或实体设备回归通过。
- 本轮没有编译或类型错误：`npm run typecheck` 与隔离 `npm run build` 均返回 0。
- **脚本覆盖边界：** “有验证”是代表路径，不是功能矩阵完整通过。标准 `studio-smoke` 只数 12 个主题入口并实际创建/检查其中代表场景；14 个树模板的几何由逻辑回归覆盖，但 UI 只实际新建首个模板；多种字段插入、普通手绘、解组/对齐/吸附顺序、视频真实播放、人物/图库/作品引用、全部艺术色彩/材质分支及筛选成员未直接 UI 验证。详见 [FEATURES](FEATURES.md) 与 [TESTING](TESTING.md) 的实现/验证分层。

## 4. 未完成、未验证与边界

- GPT 的最后一批改动没有独立可追溯的小提交，DeepSeek 只能保存为一个模型交接快照，无法在历史中还原 GPT 每一步意图。后续修复不要假设快照内每个新功能都已由用户验收。
- 接管时的 K01–K08 中 **K02 已由 DeepSeek 修复并关闭**；其余未关闭。接管时新增 K09（浏览器回归间歇失败，根因未知）、K10（直接运行 `creative-checks.cjs` 会空跑返回 0），以及静态审查记录的 K11–K19；后续 K11 已实现客户端修复与回归但待真实 Worker/设备复验，仍不关闭；K12、K13 已修复并关闭（第 15、16 节）。详见 [KNOWN_ISSUES](KNOWN_ISSUES.md)。
- 未执行 Android Gradle/APK 构建、安装/升级/离线启动、真机触控、软件键盘与安全区验证，未操作真实用户库、真实媒体或生产同步端点，未部署 Worker/PWA/APK，也未做亮暗截图的自动像素差分。
- 已存在的 `dist/` 是工件而非源码，且时间早于最后一批源码修改；DeepSeek 的验证构建写到忽略目录 `artifacts/context/deepseek-baseline`，没有刷新 `dist/`。不能把当前 `dist/` 当作已验证发布。
- 接管检查时已有开发服务监听 `127.0.0.1:5173`（Node PID 24284，创建于 19:57:56，命令为项目 `node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort`），早于本次 DeepSeek 接管会话，具体启动者未知。最初复用且未终止；K11 验证出现多次浏览器抖动后，DeepSeek 在核对命令行与端口归属后停止旧 PID，并启动新的隔离测试用 Vite 进程（检查时 PID 28012）。这是测试基础设施进程，不是用户数据；后续接手仍需重新核对实际 PID/归属并自行清理。浏览器检查各自使用独立临时 Edge 配置并自行关闭；原 GPT 截图证据已复制到忽略目录中的 `*-gpt-handoff` 副本后再写新运行结果。

## 5. 修改过的文件及原因

### DeepSeek 的接管/文档改动（位于快照之后）

| 文件 | 原因 |
|---|---|
| `.gitignore`（快照中） | 原规则只覆盖依赖/构建/工件等。补充 `.env*`、`.dev.vars*`、`.npmrc`、密钥/证书/keystore、`.wrangler/`、IDE/系统与日志缓存，以及含私人内容可能的 `*.lifeworkshop.json`、`backups/`、`exports/`；保留 `.env.example`/`.dev.vars.example`。用 `git check-ignore --no-index` 验证了应忽略与应保留的样例，没有写入真实密钥或私人数据。 |
| `AGENTS.md` | 把 [HANDOFF](HANDOFF.md) 加入接手必读和 handoff 索引。 |
| `scripts/context.cjs` | 把 `docs/HANDOFF.md` 纳入文档链接/结构检查。 |
| `docs/HANDOFF.md` | 新增本文件。 |
| `docs/CURRENT_STATE.md` | 用本次实际基线、测试与下一步替换 GPT 的过时快照。 |
| `docs/CHANGELOG.md` | 追加检查点、验证与文档变更；保留旧记录并标明已由快照收存。 |
| `docs/KNOWN_ISSUES.md` | 保留 K01–K08 原文并补充 K08 对 K11 的交叉引用，追加 K09–K19；区分运行时观察、代码确认与待实测。 |
| `docs/TESTING.md` | 补充 `studio-smoke.cjs spaces` 的正确入口、独立检查模块的注意点与 K09 重跑要求。 |

### GPT 工作树遗留、原样收存在 `1d4c440` 的文件（72 = 34 个既有修改 + 37 个新增 + DeepSeek 的 `.gitignore`）

以下是可核对的分组，不代表 GPT 的任务自述；精确状态可运行 `git diff --name-status 4d259b8..1d4c440`。

- **应用图标、PWA 壳与 Android 启动资源（23）：** `android/app/src/main/res/mipmap-*/ic_launcher{,_foreground,_round}.png` 共 15 张，`public/pwa/icon-64.png`、`maskable.png` 新增，`icon-192.png`、`icon-512.png`、`index.html`、`public/manifest.webmanifest`、`public/service-worker.js`、`src/components/AppShell.tsx` 修改。差异是图标与 manifest purpose 更新、壳缓存名和预缓存清单更新、界面品牌图替换；未改原生业务代码。
- **协作规则与文档（20）：** `.agents/skills/lw-{bugfix,handoff,regression,responsive,timeline,ui,workflow}/SKILL.md` 新增；`AGENTS.md`、`README.md` 新增；`docs/{ARCHITECTURE,CHANGELOG,CURRENT_STATE,DATA_MODEL,DECISIONS,DESIGN_SYSTEM,FEATURES,INTERACTION,KNOWN_ISSUES,PRODUCT,TESTING}.md` 新增。主题画布与创作空间行为的旧版描述保留在这些专题中，实际状态以本文件和 [KNOWN_ISSUES](KNOWN_ISSUES.md) 为准。
- **脚本与测试（5）：** `scripts/context.cjs`、`scripts/creative-checks.cjs`、`scripts/studio-smoke.cjs`、`scripts/timeline-contracts.cjs` 新增；`scripts/regression.cjs` 修改，增加主题画布、人生树、时间轴艺术的纯逻辑断言。
- **主题画布及集成（13）：** `src/pages/Studio.tsx`、`TopicCreator.tsx`、`StudioTools.tsx`、`topic.css`、`src/components/StudioLine.tsx`、`src/lib/studio.ts`、`src/lib/assistant.ts`、`src/types.ts`、`src/store.ts`、`src/features/timeline/TimelineCanvas.tsx`、`src/pages/StudioBox.tsx`、`JournalPage.tsx`、`TimelinePage.tsx`。用于主题创建、编辑工具、媒体与蓝图、事件摘要/回跳及相关入口接线。
- **人生树、其他创作空间与时间轴艺术（10）：** `src/lib/lifeTree.ts`、`src/lib/axisArt.ts`、`src/pages/CreativeSpaces.tsx`、`LifeTree.tsx`、`spaces.css`、`src/components/ArtDesk.tsx`、`ArtScene.tsx`、`artDesk.css`、`src/features/timeline/TravelBoard.tsx`、`MobileTimelineControls.tsx` 新增或修改，提供树形布局/引用、空间入口、艺术视图与移动端入口。

## 6. 实际测试结果

环境：Windows，Node `v20.19.0`，npm `10.8.2`，Vite `8.4.6`，TypeScript `5.9.3`。`npm ls --depth=0` 返回 0，无缺失依赖。已在 `dev/deepseek` 干净基线 `1d4c440` 上运行（文档改动后会再次运行结构与回归检查）：

| 命令 | 结果 | 证据/范围 |
|---|---|---|
| `npm test` | 退出 0 | 日期往返、相机/命中/六档缩放、首页、日历、素材、区间聚合、身份/关系、目录与模板、蓝图往返、画布/媒体/复制/非法输入、人生树几何、艺术路径/调色、助手隐私/日期、照片比例、今天时间跨度与同步冲突均输出通过。同步为模拟，不访问生产。 |
| `node scripts/timeline-contracts.cjs` | 退出 0 | `288 SVG connector cases passed`（屏幕坐标、跨度、闰日、边缘接触、线宽）。 |
| `npm run typecheck` | 退出 0 | `tsc -b --pretty false`，无类型错误。 |
| `npm run build -- --outDir artifacts/context/deepseek-baseline` | 退出 0，有体积警告 | Vite 转换 1831 模块；主 JS `1,153.64 kB`（gzip `361.69 kB`），CSS `108.44 kB`（gzip `22.91 kB`）。只提示 chunk >500 kB，未改分包。构建输出在忽略目录。 |
| `node scripts/context.cjs check` | 退出 0 | 最终 `21 files, local links, 7 skills, 14 named routes and schema markers OK`；此时已把 HANDOFF 纳入检查。 |
| `node scripts/context.cjs audit` | 退出 0 | `files: 196, lines: 22321, src: 120, staticReach: 120, review: [], possibleStaleHooks: ['data-tick']`；静态提示需结合 K01，有限扫描不证明语义。 |
| `node --experimental-websocket scripts/studio-smoke.cjs` | 退出 0 | 隔离合成 Edge 配置，连接已有的本地 dev server。标准阶段全部通过：日期预设/纵轴回跳、横轴回跳、自定义轴顺序/隐藏刻度、自由画布/分组/剪贴板/连线/手绘箭头/刷新、图片上传/裁剪/旋转/背景/透明度/锁定、合成 WebM、触控双指缩放、多宽度布局、自由预设与蓝图另存。 |
| `node --experimental-websocket scripts/studio-smoke.cjs spaces` | 第一次退出 1；第二次退出 0 | 第一次在艺术视图保存后等待 `Page.captureScreenshot` 超过 75 秒；页面 DOM 仍有 13 主题、两套方案与保存状态，未报告 JS 运行时异常。第二次完整输出 `Creative checks passed`，覆盖树枝生长/引用更新/非破坏移除、其他空间进入、两套艺术方案、控制点、播放、刷新和 390 宽布局。不能据此认定稳定，追踪 K09。第一次失败工件保存在 `artifacts/visual/studio-spaces-deepseek-failed-run1`，第二次日志在 `artifacts/context/creative-smoke-run2.log`（均在忽略目录）。 |
| `node scripts/creative-checks.cjs` | 退出 0 但没有执行断言 | 该文件只 `module.exports=async(...)=>...`；直接运行不会验证任何东西。必须走上面的 `studio-smoke.cjs spaces` 入口，追踪 K10。 |

未运行：Android/Gradle 构建与真机/PWA 离线升级、生产同步/Worker 部署、真实备份导入或恢复、旧 PowerShell UI 脚本。旧脚本存在 K01 的定位器/线宽假设漂移，历史结果不能直接当当前回归证据。视觉证据仍是脚本截图与人工抽查，不是自动像素门禁。K11–K19 是接管时对 `1d4c440` 的只读静态复核，未新造运行时用例；它们不是脚本失败产生的日志，也不应被记成已复现或已修复。

## 7. 已知缺陷与风险

完整复现/验收条件见 [KNOWN_ISSUES](KNOWN_ISSUES.md)。接手时状态：

- **高风险：**
  - K11：接管时静态确认一个栏目的全部作品是一条 `studio.v1.*` settings 行，可超过 Worker 5,000,000 字符硬限并阻断整库同步。DeepSeek 已实现客户端写入防护、同步前拒绝与自动回归（第 13 节）；仍待真实 Worker/设备端到端复验，**状态为已缓解未关闭**。
  - K02：接管时 merge 只写三个活动设置，主题作品（含 `axis.art.v1.*`）、人物/档案/市场设置不迁移，复制事件的 `studioId` 保留且悬空。DeepSeek 已实现 merge 设置复制、引用/市场安装重映射和回归，并在真实隔离浏览器 IndexedDB 验证且实际打开恢复画布（第 14 节）；**已修复**，剩余 Blob 文件导入/连续 merge 为补充覆盖。
- **中/中低：** K05（StudioBox 副本仅取部分字段，有 `coverAssetId` 的图可能副本不带媒体）仍待修。K12、K13、K15–K19、K07 已修复，见第 15–17、19 节。
- **既有测试漂移/测试可靠性，代码或运行确认：** K01（旧 UI 脚本依赖旧选择器/线宽）、K03（Service Worker activate 清理所有其它 cache 名）、K09（一次 `spaces` CDP 截图超时，第二次通过，根因未知）、K10（独立测试模块直接运行空跑返回 0）。
- **待双端/实测或需求确认：** K14 已修复并用同一 IndexedDB 外部更新模拟验证（第 18 节，仍非真双设备）；K04（窄屏与触控判定差异）、K06（发布/真机/同步环境未验）。

除 K02 已修复外，其余问题未关闭；K11 只是完成了有证据的客户端缓解/回归，快照保存不等于发布级验收。

## 8. 技术债务

- 主题画布、媒体嵌入、人生树和艺术视图集中在较大的页面/组件中，逻辑与大量 JSX 耦合；目前先保行为，不擅自拆架构。
- 主入口 bundle 超过 Vite 的 500 kB 警告线，没有代码分割策略；构建成功但不能说明运行性能。
- 浏览器检查依赖固定 `http://127.0.0.1:5173`、本机 Edge 路径、Node 20 `--experimental-websocket` 与手工 CDP；没有跨引擎/CI/自动像素基线，部分脚本可能等待过久（K09）。`creative-checks.cjs:79` 以固定 3600 ms 等 3200 ms 轮播，只有 400 ms 余量，可能在计时器节流或负载下抖动，未证实为产品缺陷。
- `creative-checks.cjs` 只是被 `studio-smoke.cjs spaces` `require` 的模块，未防直接运行假通过（K10）；`context.cjs check` 是结构/链接/标记检查，不验证业务正确性。
- 旧 PowerShell 回归与新 CDP 脚本混存，存在选择器漂移（K01）；不能把旧失败截图直接视为当前缺陷或把旧通过当回归。
- `dist/` 与原生同步产物没有随最后改动重建；版本/发布链未验证。`src/backup.ts` 写 `appVersion: "0.2.0"`，`package.json` 写 `0.1.0`；未核对业务含义，不据版本字符串推断已发布版本。

## 9. 尚未确定的设计决策

- K02：已由 D07 选定并实现“栏目内画布/方案 ID 保留、跨记录 ID/引用重映射、市场安装追加副本、生日当前优先、设备偏好不导入”；内存回归与真实隔离浏览器画布渲染已通过，含 Blob 的整份导出文件导入与连续 merge 仍属补充测试。
  - K12 已按 PinBoard 单入口交互修复；K13 已按 D09 采用统一派生扫描而非写入 `assetRefs`，删除校验与图库 UI 同步。两者关闭，详见第 15、16 节。
- K05/K07：事件/栏目复制的完整性与删除后的保留策略未确定；需先决定隐私、媒体体积及引用语义，再修。
- K08：画布视频嵌入上限、蓝图 24 MB 上限与旧客户端缺字段时的降级策略是否接受，尚无完整跨版本结论；不擅自改数据协议。
- D06 已决定 K11 采用“客户端前置校验 + 旧超限数据仅允许缩小 + 同步前拒绝”，不迁移媒体存储架构；D07 已决定 K02 的追加恢复副本/引用/安装语义，代价与边界见 [DECISIONS](DECISIONS.md)。K05/K07/K08 等待决问题仍在。D01–D07 之外，复杂 UI 重构、时间轴交互重设计、移动端体验体系与架构大改由用户留给 GPT，DeepSeek 本阶段不自行扩展范围。

## 10. 建议下一位接手者的顺序

1. 读 [AGENTS](../AGENTS.md)、本文件和 [CURRENT_STATE](CURRENT_STATE.md)，确认 `git rev-parse --show-toplevel`、`git status --short --branch`、`git log -1`；不要清理用户数据或无视已有工作树改动。
2. K02/K07/K12/K13/K14 已修复并关闭；K11（第 13 节，D06）仍待真实部署/设备阶段复验，勿把修复扩成未经授权的媒体架构或备份协议迁移。下一优先是 K05 的副本完整边界。
3. K16–K19 已按低风险批量修复、与 K15 同批验证提交（第 17 节）；K09/K10 测试可靠性按需穿插。K12/K13 已分别见第 15、16 节。
4. 处理或隔离 K09/K10 测试可靠性，再相信浏览器通过结果；K01 的旧脚本先复现选择器漂移再单独修正脚本，不能删断言换绿。K08 的兼容/大媒体容量和 K04 跨端触控需要更重环境，按风险排序。
5. 保留 `main` 的交接快照；不 force push，不重置公共历史，不提交密钥、环境变量、私人照片或真实备份。

## 11. 交给 GPT 恢复后重点审查/优化

- 主题画布/人生树/时间轴艺术的复杂交互、视觉层级、可访问性与移动端体验：`Studio.tsx`、`StudioTools.tsx`、`ArtDesk.tsx`、`ArtScene.tsx`、`CreativeSpaces.tsx`、`LifeTree.tsx`。这些是用户明确后置给 GPT 的复杂 UI/时间轴/移动端范围，DeepSeek 只做正确性与稳定性最小改动。
- K11/K02/K05/K07/K12/K13/K14 的长期数据保留、复制、删除、同步与媒体存储语义，以及是否需要重构设置组织；不要以局部测试通过替代数据兼容决定。
- bundle 分包、页面拆分与测试基础设施架构；须在行为回归保护下另行做。
- 对 GPT 自己在 20:31 后继续新增/修改但尚未独立验收的部分做代码级自审：尤其人生树、其它空间、时间轴艺术与扩展 `spaces` 脚本。

## 12. 快速核对命令

```powershell
Set-Location -LiteralPath '<仓库根>\life-workshop'
git status --short --branch
git log -5 --oneline --decorate
npm test
npm run typecheck
node scripts/timeline-contracts.cjs
node scripts/context.cjs check
node scripts/context.cjs audit
node --experimental-websocket scripts/studio-smoke.cjs
node --experimental-websocket scripts/studio-smoke.cjs spaces
```

第二个浏览器命令需要已有的 dev server；先确认端口和进程归属，不要盲杀或连接真实用户浏览器配置。

## 13. 后续开发任务：K11 大画布同步上限防护 · 2026-12-26

- **负责模型/角色：** DeepSeek，临时接管；任务来自用户阶段目标中的系统稳定性与数据正确性，依据 [KNOWN_ISSUES](KNOWN_ISSUES.md) K11、[DECISIONS](DECISIONS.md) D06。未改 Worker 协议、Dexie schema、备份版本或内嵌媒体方式，未发布。
- **失败先复现：** `scripts/regression.cjs` 的 mock Worker 按真实硬限拒绝大于 5,000,000 字符的 payload 后，旧 `runSync` 抛出 `Error: invalid_changes`。这说明合法的大画布不仅本次失败，而且基线不前进、后续自动重试继续卡住。
- **实现（独立提交，文件与原因）：**
  - `src/sync/payload.ts`（新增）：唯一客户端稳定序列化与 `SYNC_RECORD_CHAR_LIMIT=5_000_000`，并提供 `syncRecordLength`、`checkSyncRecordSave`。`cloudflare.ts` 复用同一序列化，避免客户端检查与实际上传字符串偏差。
  - `src/sync/cloudflare.ts`：`runSync` 在拉取/上传之前筛选超限本机变更，列出最多三条 `collection:id` 并抛明确错误，不上传、不推进基线；把原内部 stableStringify 移入共享模块。
  - `src/pages/Studio.tsx`：保存前用真实 `{key:"studio.v1.<id>",value:projects}` 行校验。正常数据增长到上限外时显示“未保存”并保持上次已保存状态；加载旧超限数据时提示，只允许比上次已保存字符数更小的保存（这样可先删除/压缩部分媒体逐步恢复，且不能撤销回超限态）；相关更新/插入/粘贴/撤销/附件入口检查失败结果，避免选择未保存的节点。
  - `scripts/regression.cjs`：新增边界 5,000,000 允许、+1 拒绝、旧超限仅严格变小允许，以及 mock Worker 接收 settings studio 行时的失败复现/预检断言；同步测试 db mock 增加 settings 表。
  - `scripts/studio-smoke.cjs`：标准模式末尾在隔离临时浏览器库中新建空白主题、插入文本，把标题输入为 5,000,000 个 `x`，断言出现“未保存”提示、输入框恢复“上限哨兵”、IndexedDB 该 settings 行长度未改变，输出 `Studio payload limit guard passed`。
  - `docs/{KNOWN_ISSUES,TESTING,DATA_MODEL,INTERACTION,FEATURES,DECISIONS,CURRENT_STATE,CHANGELOG,HANDOFF}.md`：记录状态、合同、交互、取舍、交接与本轮实测。
- **验证结果：** 修复前 `npm test` 如预期失败于 `invalid_changes`；修复后 `npm test` 退出 0（包含 36890 日期往返等原断言与新增上限断言），`npm run typecheck` 退出 0；`npm run build -- --outDir artifacts/context/k11-build` 退出 0，1832 模块，主 JS 1,155.00 kB（gzip 362.25 kB），CSS 108.44 kB（gzip 22.91 kB），仍有 >500 kB 警告。最终结构检查 `21 files, local links, 7 skills, 14 named routes and schema markers OK`；`audit` 为 `files:197, lines:22439, src:121, staticReach:121, review:[]`、仅 `possibleStaleHooks:['data-tick']`。
- **浏览器实测（隔离合成数据）：** 标准 `studio-smoke` 第一次在新代码后失败于合成 WebM `readyState>=1` 超时，第二次退出 0，输出包括 `Studio payload limit guard passed` 与 `Studio smoke passed`。`spaces` 复验过程中先后出现截图超时、人生树拖动断言失败，另一次诊断重跑完整通过 `Creative checks passed`。这些失败属 K09 的新证据，已保留日志/截图，未修改产品逻辑迁就失败；旧 Vite 进程在核对归属后停止，新启动的测试 Vite 进程为检查时 PID 28012，后续需清理或重新确认。
- **未验证/遗留：** 未连接真实 Worker、未部署新前端、未在真机/多字节大媒体近上限压测；旧超限数据在真实浏览器逐次缩小的 UI 路径只有纯逻辑边界覆盖，尚未专门跑浏览器端到端。其他 settings 写入者尚未逐个加相同保存前防护，但其超限会在同步预检被明确拒绝，不会盲传 400。K11 保持高优先级但状态为已缓解、待端到端复验；随后开展的 K02 修复与验证见第 14 节。

## 14. 后续开发任务：K02 追加恢复保留关联数据 · 2026-12-26

- **负责模型/角色：** DeepSeek，临时接管；任务来自用户阶段目标的数据正确性与备份恢复，依据 [KNOWN_ISSUES](KNOWN_ISSUES.md) K02 与 [DECISIONS](DECISIONS.md) D07。只做 merge 关联数据保留与引用重映射，不改备份格式、Dexie schema、导出/校验、Worker 或发布。
- **失败先复现：** 新增 `scripts/restore-regression.cjs`，在内存表替身上调用真实 `restoreBackup`，并纳入 `npm test`。把修复前 `backup.ts` 放进忽略目录 `artifacts/context/pre-k02-baseline` 后运行同一回归退出 1：`AssertionError: merge 必须把人物设置复制到新栏目键`。旧 merge 只把三个活动设置写入，新栏目没有画布/艺术/人物/档案/安装历史，事件/卡片还留有旧引用。
- **实现（独立提交，文件与原因）：**
  - `src/lib/mergeSettings.ts`（新增纯逻辑）：构造 merge 的设置副本。先为恢复人物生成新 ID；按新栏目键复制 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*`。卡片 `source`（事件/人物/素材）与 `fileIds` 映射到恢复出的新 ID，跨作品 `board` 引用保留（画布 ID 只在该栏目内使用）；无目标引用移除而不误连当前库同 ID 数据。艺术方案 `photo`、`node.asset` 映射新素材，`overrides` 键由旧事件/重要事件映射到新 ID、override 内素材同步映射，无法匹配的 override 丢弃。`life.market.v1` 保留既有收藏/安装，追加备份收藏去重、安装副本使用新安装与图标 ID，分类/模板/图标引用指向恢复副本，stamp 对齐恢复时间。`lifeBirthday` 仅目标缺失时采用；主题/相机等设备偏好不导入；仅处理有对应新栏目的键，孤儿设置忽略。
  - `src/backup.ts`：为重要事件先建立新旧 ID 映射；merge 事务内读取当前市场和生日、调用 `buildMergedSettings`，把副本设置随三个活动设置一起 `bulkPut`；在写事件前按合并人物映射更新 `personId`，`studioId` 仅保留在恢复作品 ID 集合内；其他已有 merge ID 映射保持原实现。replace 原分支和返回统计不改。
  - `scripts/restore-regression.cjs`（新）：内存表提供 restoreBackup 所需的表/get/bulkPut/clear/transaction，注入确定性 createId。覆盖 merge 与 replace、现有工作空间/栏目/画布/人物/档案/配置保留，新设置键与旧键不残留，画布卡片跨记录映射、事件字段、艺术方案、市场安装/收藏、生日两种优先级、孤儿设置不落库。
  - `scripts/restore-browser-smoke.cjs`（新）：复用 Node 回归导出的合成备份，在全新临时 Edge profile 的真实 IndexedDB 中执行 merge，核对栏目/事件/画布/艺术方案/市场副本；随后实际导航到 `/studio?board=board-old`，断言恢复画布渲染 6 张卡、引用标题正确且无运行时异常。该补充验证与测试导出修改作为后续独立提交，不改变修复逻辑。
  - `package.json`：`npm test` 顺序运行 `scripts/regression.cjs` 与 `scripts/restore-regression.cjs`；不改依赖或锁文件。
  - 文档：`KNOWN_ISSUES` K02 修复记录/状态、`DECISIONS` D07、`DATA_MODEL` 的 merge 合同、`INTERACTION` 的追加恢复行为、`FEATURES`、`TESTING`、`CURRENT_STATE`、`CHANGELOG` 与本文件。
- **验证结果：** `npm test` 退出 0（原 16 条逻辑通过信息 + `Backup merge settings, reference remapping and replace regression passed`），`npm run typecheck` 退出 0；`npm run build -- --outDir artifacts/context/k02-build` 退出 0，1833 模块，主 JS 1,158.62 kB（gzip 363.53 kB），CSS 108.44 kB（gzip 22.91 kB），仅 >500 kB 警告。最终 `context check` 为 `21 files, local links, 7 skills, 14 named routes and schema markers OK`；`audit` 为 `files:200, lines:23009, src:122, staticReach:122, review:[]`、仅 `possibleStaleHooks:['data-tick']`。
- **验证补充与遗留：** 真实隔离浏览器验证已通过（起始 1 栏目/6 事件，merge 后 2 栏目/7 事件；恢复 2 幅画布，事件 `studioId` 与卡片引用正确，艺术照片/override、人物/市场副本正确；页面渲染 6 张卡且无异常）。但素材夹具只有元数据，无真实 Blob；没有从备份页点击导入含实际媒体文件的导出包，也未连续两次 merge、巨大备份、Dexie 事务回滚/配额失败。没有操作真实用户库。K02 的已证缺陷已修复并关闭，这些剩余项是补充测试范围；修复方案/代价按 D07，不把画布 ID 改成全局新 ID 再增加不必要的内部引用重写。下一优先 K12/K13。

## 15. 后续开发任务：K12 主题画布摘要入口唯一性 · 2026-12-26

- **目标与约束：** DeepSeek 依据用户“业务逻辑/数据/状态/UI 解耦”的要求和 K12，沿用 PinBoard 原本的单入口交互，不改 UI 设计、不新增依赖。原问题是复制带 `studioId` 的摘要产生第二入口，`StudioTools` 的 `find` 只认一条导致另一条无法管理。
- **变更文件：** 新增纯逻辑 `src/lib/studioLinks.ts`：`buildDuplicateEvent` 从复制源移除 `studioId`，保留原标题/正文/封面/时间等；`findStudioSummaryConflict` 只在同栏目同画板寻找**其它**事件。`src/store.ts` 引用两函数：`duplicateEvent` 用纯函数生成独立副本；`linkStudioEvent` 事务内存在第二入口时抛 `STUDIO_SUMMARY_CONFLICT_MESSAGE`，解除操作仍允许。新增浏览器验证 `scripts/studio-links-smoke.cjs`（临时 Edge profile，需本地 5173），`scripts/regression.cjs` 增纯逻辑断言；更新 `KNOWN_ISSUES`、`CURRENT_STATE`、`TESTING`、`CHANGELOG` 等。无数据结构、表、备份或同步协议变化；`studioId` 仍为事件可选字段。
- **测试结果：** `npm test` 退出 0，新增输出 `Studio summary links: duplicate is independent and conflicts are scoped to one collection and board`；`npm run typecheck` 退出 0。`node --experimental-websocket scripts/studio-links-smoke.cjs` 退出 0，输出最终 `STUDIO_LINKS_BROWSER_CHECK_PASSED`：原摘要仍指向画板；副本对象与原库均无 `studioId`；给另一事件直接关联同画板得到“这幅作品已有人生时间线入口，请先解除现有入口。”且仍无关联；解除原入口后另一事件可关联，最终仅一条。构建/context 最终数字见 CURRENT_STATE。
- **未决/技术债：** 未改变 PinBoard 的 `find` 呈现方式；旧数据若已存在重复入口，仍需用户从 PinBoard 逐一解除第一条后管理下一条（新增入口已被 store 拦截），没有自动数据清理迁移（避免擅动用户数据）。没有实体设备/视觉回归，因为本任务未改 JSX/CSS；后续高级模型若将单入口升级为多入口管理，属于核心交互决策，需先确认并同时改 store/UI/契约。

## 16. 后续开发任务：K13 统一素材引用保护 · 2026-12-26

- **目标/模式：** DeepSeek 依据用户阶段约束及“减少重复工程开销”的要求，按**标准偏严格**执行：涉及删除数据，保留 `npm test`、类型检查和受影响真实浏览器的定向验证；未改构建配置或其它页面，不重复构建和整套 `studio-smoke`/`restore-browser-smoke`。目标是让画布/附件/时间轴设计对素材的引用与图库删除保护一致，不改视觉系统或增加新依赖。
- **变更文件：** 新增纯规则 `src/lib/assetUsage.ts`（`findSettingsAssetUsage`）：扫描 `studio.v1.*` 卡片的素材 `source`、`fileIds` 以及 `axis.art.v1.*` 的 `photo`/`node.asset`/`overrides[].asset`，返回按素材去重的引用位置与类型；忽略事件引用、嵌入 data URL、无关/损坏设置。`src/store.ts` 的 `deleteAsset` 在覆盖 assets/blobs/settings 的事务内重扫 settings，有引用返回 false 且不删除；`deleteEvent` 清理孤立素材时同时排除 settings 引用，防止删事件误删画布素材。`src/pages/AssetLibraryPage.tsx` 复用现有 `liveQuery` 订阅 settings，使用同一规则显示引用位置、修正“仅未使用”筛选和数量，并在任何事件或创作引用存在时禁用既有删除按钮；只复用现有语义 className，无 CSS 重设计。
- **测试：** `scripts/regression.cjs` 新增画布卡片、附件、艺术背景/节点/override 的扫描、去重与忽略项断言，输出 `Settings asset usage covers canvas references, attachments and timeline art with deduplication`；`scripts/studio-links-smoke.cjs` 在 K12 之后追加真实 store/Dexie/页面检查，输出 `ASSET_USAGE_RESULT`/`ASSET_USAGE_UI` 与 `ASSET_USAGE_BROWSER_CHECK_PASSED`。结果：被画布/附件/艺术引用的素材 `deleteAsset` 返回 false 且 asset/blob 仍在；无引用素材及 Blob 可以删除；删除同时有事件引用和 settings 引用的事件时，共享素材保留、仅事件引用的孤立素材删除；图库页显示引用位置并禁用按钮、文案“仍有引用，无法删除”。`npm test` 与 `npm run typecheck` 通过；沿用前次构建依赖未变，不重复全量 build/smoke。最终 context check/audit 见 CURRENT_STATE。
- **数据/合同/技术债：** 未改 Dexie schema、表、备份或同步协议，历史引用无需迁移。D09 记录选择：settings 引用仍由派生扫描而非伪造事件 `assetRefs`；代价是删除/设置变更时扫描 settings，现规模可接受，未来如设置巨大再单独评估索引迁移。新增的浏览器脚本仍按项目既有模式使用独立临时 Edge profile 与本机 5173，不是跨引擎/CI 门禁；旧 UI 样式不变。K13 关闭，下一风险优先 K14；K16–K19 可合并小修，K11 端到端/K02 补充覆盖仍待。

## 17. 后续开发任务：K15–K19 Studio 低风险批量修复 · 2026-12-26

- **模式与范围：** 依据用户“减少重复操作、低风险相关小任务可合并”的规则，按标准模式一并处理 Studio 的五个局部问题；只跑 `npm test` 与 `npm run typecheck`，不重复全量构建/整套浏览器回归，因为改动未触及构建配置、存储 schema、备份或同步运行时。未新增依赖，未改视觉体系。
- **K15：** `src/lib/studio.ts` 新增 `PIN_DATE_MIN/MAX`、`pinDateValue`；`StudioTools.tsx` 的 PinBoard 默认日期夹在 2000-01-01 与 2100-12-31 间，日期 input 复用同一常量。回归覆盖 1990、2150、正常日期。
- **K16：** `src/lib/lifeTree.ts` 的 `parentsFor` 过滤 `isNode`，装饰元素不能再作树上级；回归断言贴纸不入候选、原节点/双生树计数保持。加载 `lifeTree` 的回归注入真实 `studio` 依赖。
- **K17：** `src/lib/axisArt.ts` 新增 `usesDynamicNodeColors(palette)`，`ArtScene.tsx` 与 `ArtDesk.tsx` 共用；动态色彩时全局节点颜色输入禁用并说明选择“当前事件”可单独指定，避免写 `node.fill` 却无效。回归覆盖 palette 0–11 分界；未做视觉截图/浏览器验证。
- **K18：** `src/lib/studio.ts` 的 `duplicateSelection` 对带 `branch.manual` 的卡同步平移 manual 坐标且不改原卡；回归断言副本坐标随 delta、原坐标不变、branch 其它字段保留。
- **K19：** `src/lib/lifeTree.ts` 新增纯 `movesTreeNode(cards,moving,tree)`；`Studio.tsx` 拖动预览只为节点写 manual，结束拖动只在该函数为真时切自由塑形。回归覆盖拖装饰物 false、拖节点 true、非树 false；未做真实拖拽浏览器回归，按标准模式用纯规则+类型检查覆盖。
- **文件与结果：** 修改 `src/lib/studio.ts`、`src/lib/lifeTree.ts`、`src/lib/axisArt.ts`、`src/components/ArtScene.tsx`、`src/components/ArtDesk.tsx`、`src/pages/Studio.tsx`、`src/pages/StudioTools.tsx`、`scripts/regression.cjs`；更新 `KNOWN_ISSUES`、`CURRENT_STATE`、`CHANGELOG`、本文件。`npm test` 退出 0、`npm run typecheck` 退出 0；最终 context check/audit 见 CURRENT_STATE。K15–K19 关闭；与 `npm test` 现有 K02/K12/K13/K11 断言共同回归通过。无新增数据结构或迁移，无新增技术债；真实复杂拖动/触控和动态配色视觉留给后续高级模型。

## 18. 后续开发任务：K14 Studio 外部更新刷新与保存冲突防护 · 2026-12-26（严格模式）

- **问题与范围：** K14 为 Studio 只读取一次 settings、同步拉取更新后仍用旧内存数组整体保存，可能覆盖其它设备内容。修改限定于 `src/pages/Studio.tsx`、新增真实浏览器测试 `scripts/studio-sync-smoke.cjs` 与文档；遵循现有 Dexie/Zustand 架构，不改同步协议、Worker、schema、依赖、视觉。
- **实现：** 导入 Dexie `liveQuery` 订阅当前 `studio.v1.*`，等当前 `pending` 保存链稳定且无更新写入时重读；与实际保存快照 `savedRaw` 不同的外部值会替换 `projects/savedProjects/savedChars/savedRaw`、清空旧 undo/选择/面板并提示重新确认。`save` 通过 `pending` 串行，读写事务内比较实际存储序列化值与保存前快照，不一致则内部冲突，不写覆盖、重新载入最新行并提示“本次改动未保存”。自身写入回声以快照去重；保留 K11 上限检查与 K13 引用逻辑。
- **验证：** 新增定向严格检查 `node --experimental-websocket scripts/studio-sync-smoke.cjs`：真实临时 Edge/IndexedDB 中打开画布，外部直接写入改名“远端更新画布”并新增 `remote-card`，等编辑器自动显示并提示，再经受控输入保存“本机继续编辑”；最终数据库保留本地名称且两张卡 `local-card`/`remote-card` 都在，输出 `STUDIO_SYNC_REFRESH_CHECK_PASSED`。完整 `npm test` 退出 0；`npm run typecheck` 退出 0；隔离 `npm run build -- --outDir artifacts/context/k14-build` 退出 0（1835 模块，主 JS 1,163.37 kB / gzip 365.16 kB，CSS 108.46 kB，仅 >500 kB 提示）；受影响的标准 `studio-smoke` 退出 0（包含保存上限断言）。未连接真实 Worker/真双设备；外部直接写同一 IndexedDB 与 CloudSync apply 后 `initialize` 的落库效果等价，仍非端到端生产验收。文档回写 K14/K09、DATA_MODEL、INTERACTION、FEATURES、TESTING、CURRENT_STATE、CHANGELOG；无 schema/备份/同步协议变化。K14 关闭，K11 真 Worker/设备、K04/K06 仍保留。

## 19. 后续开发任务：K07 删除栏目/工作空间清理归属设置 · 2026-12-26

- **策略/约束（D11）：** 删除栏目/工作空间是删除其业务内容，应同步清理 `studio.v1.<id>`、`axis.art.v1.<id>`、`people:<id>`、`profile:<id>`，但保留其它栏目、全局模板/分类/市场/偏好与图库素材；不新增自动清理素材策略，避免误删共享素材。遵循用户当前阶段数据可靠、最小改动、无新架构依赖，按标准偏严格：完整 `npm test`、类型检查与受影响的真实浏览器数据脚本；不需重跑构建、Studio 全交互或备份浏览器。
- **文件：** 新增纯 `src/lib/collectionSettings.ts` 返回四类键；`src/store.ts` 的 `deleteWorkspace` 在事务内批量删除被删工作空间所有栏目键，`deleteCollection` 删除该栏目键；两个事务均包含 `db.settings`。`scripts/regression.cjs` 新增键集合断言；`scripts/studio-links-smoke.cjs` 末尾追加真实 IndexedDB 删除场景，输出 `COLLECTION_DELETE_BROWSER_CHECK_PASSED`：删除后四类设置/事件/容器消失，原栏目 `studio.v1.*` 保留，工作空间删除同样清理剩余栏目键。文档同步 K07、D11、DATA_MODEL、INTERACTION、FEATURES、TESTING、CURRENT_STATE、CHANGELOG、本文件。
- **测试：** `npm test` 退出 0（新增输出 `Collection deletion removes only its four scoped settings keys`）；`npm run typecheck` 退出 0；`node --experimental-websocket scripts/studio-links-smoke.cjs` 退出 0，K12/K13 既有断言仍全部通过并新增 K07 输出。最终 context check/audit 见 CURRENT_STATE。未修改 schema/备份/同步/依赖；素材库中只被已删除 settings 引用的素材可能成为未使用项，按 D11 保留由用户管理，这是已记录策略而非残留 bug。K07 关闭；下一优先 K05，K04/K06/K09/K10/K11 端到端仍保留。

## 20. 后续开发任务：K05 素材箱事件独立副本快照补全 · 2026-12-26

- **边界（D12）：** “独立副本”是画布可持久承载的内容快照：标题、图标、完整正文、日期、`specialConfig.fields`、图库图片封面（内嵌 data URL）；不复制事件 ID、`source`/`studioId`、标签、分类、心情、模板绑定或视频等不支持的内容；跟随原记录应使用“引用原记录”。这是快照与绑定分离，不改架构/协议/依赖，不新增图片存储方案。
- **实现：** 新增纯 `src/lib/eventSnapshot.ts`（`eventSnapshotCard`）。`src/pages/StudioBox.tsx` 在 snapshot 模式用 effect 读取当前栏目带 image 图库封面事件的 Blob，经已有 `readMedia`（1440px WebP）序列化为 data URL，按 eventId 缓存；封面加载中对应条目禁用并显示“封面加载中”，避免用户快速点拖得到漏图副本；不可解码/非图片仍保留文字快照。使用 store 的 `assets`/`events`，未改 store 数据模型。
- **测试：** `scripts/regression.cjs` 新增纯逻辑断言（标题、图标、正文、日期、结构化字段、内嵌或 data URL 封面，不产生 source/标签）；`npm test` 与 `npm run typecheck` 通过。真实隔离浏览器 `studio-links-smoke.cjs` 追加 `EVENT_SNAPSHOT_BROWSER_CHECK_PASSED`：用 Canvas 生成 PNG 并创建真实带图库封面事件，在 UI 打开素材箱、切“事件”的独立副本、等封面加载、点击加入画布；输出 `SNAPSHOT_RESULT` 证实落库卡片 `hasSource:false`、`photo:"data:image/webp;base64,..."`、`note:"完整正文"`、`fields` 正确且页面显示。K12/K13/K07 既有断言继续通过。
- **未测/技术债：** 未测不可解码/极大图/大量事件封面批量加载、真实旧库封面兼容、低端移动端内存/耗时；封面压缩是有损 WebP，原图仍留在图库。未改 schema/备份/同步核心，按标准模式不重复构建/整套 Studio 回归；最终 context check/audit 见 CURRENT_STATE。K05 关闭；K04/K06/K09/K10/K11 端到端仍保留。

## 21. 后续开发任务：K10 测试入口防护与 K09 间歇性诊断增强 · 2026-12-26

- **范围/模式：** 仅测试脚本 `scripts/creative-checks.cjs`、`scripts/studio-smoke.cjs` 与文档；不改产品/数据/构建。按标准偏快速：直接调用验证 + 实际 `spaces` 检查 + docs/diff；无需 typecheck/build/完整 K05 等无关浏览器。
- **K10（关闭）：** `creative-checks.cjs` 末尾添加 `require.main === module` 守卫，直接运行 `node scripts/creative-checks.cjs` 打印“应通过 studio-smoke spaces 运行”的提示并 `process.exitCode=2`。已验证 direct exit=2；作为模块被 `studio-smoke.cjs spaces` require 时执行不受影响。
- **K09（增强不关闭）：** 将播放回忆 `sleep(3600)` 换为现有 `until` 轮询 `.art-controls` 文本到 `2 /` 再暂停；`studio-smoke.cjs` 的拖动 `press` 仅在带 delta 时增加按下 25ms、移动间 20ms 让帧；截图 `shot` 捕获失败并附带截图名与耗时。只改等待/诊断，不改变断言条件或产品行为。
- **验证与风险：** 直接运行退出 2；`node --experimental-websocket scripts/studio-smoke.cjs spaces` 修改后首次运行退出 0，输出完整 `Creative checks passed`。K09 历史多阶段间歇失败根因仍未证，一次通过不代表关闭，不能加无条件重试/删断言；继续保留失败取证，后续如复发读取新截图错误名称/耗时并结合 `studio-smoke` 阶段日志。K10 关闭、K09 开放；K04/K06/K11 端到端仍待。

## 22. 后续开发任务：K03 Service Worker 缓存清理范围 · 2026-12-26

- **实现：** `public/service-worker.js` 新增 `CACHE_PREFIX="life-workshop-"`，activate 的 `keys.filter` 同时要求 `key.startsWith(CACHE_PREFIX)` 且 `key!==CACHE_NAME`，避免误删同源其它应用缓存；与 `src/main.tsx` 原生清理范围对齐。缓存名、预缓存列表、导航/静态 fetch 策略、同步协议和依赖均未改。
- **验证：** `scripts/regression.cjs` 末尾新增 `testServiceWorkerCacheScope`，用 Node `vm` 在可观察的 fake `self/caches` 中执行真实 service-worker 源码触发 activate；模拟当前本应用缓存、旧本应用缓存和无关同源缓存，断言只删旧本应用缓存，输出 `Service worker only removes obsolete life-workshop caches and preserves same-origin other apps`。完整 `npm test` 退出 0；未修改 TS/构建依赖，不重复 typecheck/build/浏览器（缓存同源多应用升级和发布包仍属 K06 环境验证）。文档更新 K03/KNOWN_ISSUES、CHANGELOG、CURRENT_STATE、本文件；K03 关闭。
- **剩余：** K04 跨端触控/尺寸需真实设备或专用界面矩阵；K06 需发布/真机/离线升级环境；K11 需真实 Worker/设备；K09 根因未知；K01 旧 PowerShell UI 脚本的定位器/线宽漂移仍待按目标场景复现后单独修脚本。这些不应被声称为已验证或已修复。

## 23. Android APK 正式发行记录：v0.4.0 · 2026-12-26

- **用户指令：** 将项目最新版本制作成 APK 并发行到用户 GitHub。用户明确授权此次发布；仍不将开发变更直接推 `main`。在 `dev/deepseek` 提升 `android/app/build.gradle` 到 versionCode 3/versionName 0.4.0，更新 `src/pages/DownloadPage.tsx` Android 入口为非草稿正式 release v0.4.0 资产；代码提交 `0879454c9da859143cbc81e54cda688d44cf3124`，附注标签 `v0.4.0` 推送。
- **实际构建：** `npm run android:debug`（内含 Vite build → `cap sync android` → Gradle `assembleDebug`）退出 0，耗时约 1m53s。Vite 1837 模块，输出主 JS `1,164.42 kB`/gzip `365.52 kB`，CSS 108.46 kB；警告仅 >500kB/上游 Gradle 弃用提示。默认 debug 构建已用 Android Debug 证书签名（无 release keystore 于仓库），实际发行文件名包含 `debug.apk`，Release notes 明示个人信息用途/不用于商店，不伪称生产签名版。
- **产物：** `android/app/build/outputs/apk/debug/app-debug.apk` → 复制为忽略目录 `dist/android/life-workshop-android-v0.4.0-debug.apk`，5,580,375 字节（约 5.32 MiB）。`aapt2 dump badging`：package `com.sincuyang.lifeworkshop`, versionCode `3`, versionName `0.4.0`, minSdk `23`, targetSdk `35`, compileSdk `35`, label 人生工坊。`apksigner verify`：v1/v2 true，Debug signer cert SHA-256 `38685473…6ad2ba`。解包确认 `assets/public/assets/index-C95nzUvM.js` 与 `index-LtcdMFjh.css` 并检索到 v0.4.0 APK 下载 URL。SHA-256 `56fb948f050da93fbbff0ac2565ade4b4931165c53c0526ec94b65d23c44ba66`。
- **GitHub 发布：** 经已存凭据调用 API，创建并最终核对 release id `498517248`、tag `v0.4.0`、name `Life Workshop v0.4.0 - 稳定性与数据安全更新`、draft=false、prerelease=false；notes 987 字符，路径 `artifacts/release-notes-v0.4.0.md`。上传资产 `life-workshop-android-v0.4.0-debug.apk`（state uploaded，size 5,580,375，API digest sha256 与本地一致）与 `life-workshop-android-v0.4.0-debug.apk.sha256`（105 字节，state uploaded）。`/releases/latest` 已核对为 v0.4.0；GitHub 地址 <https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0>。
- **验证范围/未验：** `npm test` 在版本/下载入口修改后退出 0；构建、签名、包名/版本、内嵌 Web 资源与远端资产摘要已核。ADB 无连接设备，未做真机安装、v0.3.0 覆盖升级或离线启动；尝试下载旧 v0.3.0 资产对比签名因网络失败，未证实证书与旧包相同。Release notes 已提醒签名不一致先备份后卸载重装。未创建新的 Web 离线 zip 或更新 `main` 源码 ZIP；这些非本次用户要求的 APK 交付项，主分支仍交接快照。K06 真机/旧版升级/发布后缓存复验仍开放。

## 24. 自主项目管理与多模型协作机制 · 2026-12-26

- **复用而非重复：** 保留 `FEATURES.md`/`ARCHITECTURE.md`/`KNOWN_ISSUES.md`/`DECISIONS.md`/`CURRENT_STATE.md`/`HANDOFF.md`/`CHANGELOG.md` 和现有 `scripts/context.cjs`，仅增加一个机器可读索引 `docs/project-state.json` 与实现库 `scripts/project-state.cjs`。没有另起任务表、管理站点、数据库、RAG/MCP/多代理框架或依赖。
- **状态源内容：** schema 1，含 10 项功能地图（4 implemented / 5 partial / 1 unimplemented；另有 `defective` 允许状态未用）、12 个代码/工具模块及入口/职责/依赖/文档、K01–K19 的 status/model/risk/dependsOn/acceptance/files/真实 commits、D01–D13 决策索引、当前任务/阻塞/下一步、v0.4.0 最新发行。说明/证据/历史链接原专题文档，不复制长文。
- **工具：** `node scripts/context.cjs status|tasks [status/model]|task <ID>|features|feature <ID>|lookup <关键词...>|claim <ID> <model> [branch]|release <ID> [model]`。`claimTask` 是纯函数，拒绝未知/已完成/进行中/模型不匹配，并限制同一状态文件只一个进行中任务；释放恢复 `open` 或 `waiting_model`。`claim/release` CLI 仅写 JSON 并在写入前再次校验。这是轻量协作约定而非分布式锁；并行需独立 worktree/branch、互斥路径/任务，由集成人合并状态，未配置自动调度时 `waiting_model` 不表示已联系模型。
- **AGENTS 整合：** 新增自主需求处理协议、先查重后认领、角色分工、防重复/并行边界、按需上下文、最小验证；保留快速/标准/严格模式和原安全约束。GPT 优先架构/复杂交互/UI/疑难，DeepSeek 优先常规功能/测试/批量修改/文档/普通 Bug；无法合理推断之外不向用户索要内部路径/函数。面向用户的进展只需说明已实现、正在做、未完成、主要问题、下一步与待决策。
- **验证：** `context check` 已通过（同时读取 JSON，校验 10 功能/12 模块/19 任务/13 决策索引、真实文件和 Git 提交、AGENTS 索引）；手工 `status`、`lookup backup`、`task K11` 输出正确。新增 `scripts/project-state-regression.cjs` 并纳入 `npm test`：真实状态校验、关键词跨功能/模块/任务查询、claim 纯函数不改原对象、重复进行中拒绝、错误模型拒绝、完成态拒绝、release 恢复原状态与模型限制、坏依赖/坏模块/不存在提交被校验发现、临时 JSON 副本 CLI claim/release 落盘验证均通过；输出 `Project-state validation, lookup, duplicate-claim guard, model routing, release and temp-file claim CLI passed`。未改业务源码/数据/发布资产，未重复业务构建/浏览器检查。最终 context audit 数字见 CURRENT_STATE。
- **已知限制/下一步：** 认领不提供跨 worktree 强一致分布式锁，冲突仍靠集成人；状态索引需在任务收尾由 Agent 手动更新并由 check 发现漂移；功能状态为当前证据结论，partial/unverified 不等同完全交付。用户下一步只需用自然语言提需求/体验问题，或从 K01/K09 等建议任务给方向；核心架构/复杂 UI/媒体存储方案仍需用户或 GPT 决策。剩余问题仍见 K01/K04/K06/K08/K09/K11 与 D13/测试文档。

## 25. 跨会话、跨模型与并行开发协作体系 v2 · 2026-12-26

- **共享任务池（D14）：** `scripts/project-state.cjs` 将运行状态放 Git common dir `.git/lifeworkshop/state.json`，同一仓库的 linked worktrees/会话共享；写操作以原子 `mkdir` 锁串行 + 临时文件 rename，残留锁超 30s 可恢复；docs/project-state.json 是提交镜像，`sync` 刷新。任务状态：pending_analysis、pending_claim、in_progress、blocked、waiting_review、waiting_merge、completed、paused；K11 → waiting_review，K04/K08 → paused 等 GPT，K06 blocked。认领带默认 4h 租约（`LW_LOCK_TTL_MS`），`heartbeat` 续租，`progress` 记录说明+gitHead（可带提交）；租约过期另一 Agent 可 claim 接管并保留进度/事件；不允许抢未过期锁。检查依赖 completed、推荐模型及进行中任务 files 重叠；不同文件任务可并行。
- **并行/合并/通信：** `worktree <ID> <model>` 认领后真正 `git worktree add -b task/<ID> .worktrees/<ID> HEAD`（.gitignore），失败会释放认领；claim/release/heartbeat/progress/message 均走共享原子写。`message <ID> <type> <from> <内容>` 与 `events [ID]` 提供 interface.changed、conflict.warning、dependency.completed、task.handoff、review.requested 等轻量事件，claim/progress/transition 自动事件并可带 commit。`transition` 状态机：in_progress → waiting_review → waiting_merge → completed，完成需真实提交；reassign/--override 支持动态分工但记录原因。
- **自然语言与 Skills：** `intake "<原文>"` 预览已有功能/任务关联、疑似重复、分号拆分、risk/complexity/推荐模型/验收草案；`--add` 写成 pending_analysis（疑似重复默认拒绝，--force 才允许），不改已完成/未提交工作。新增 lw-takeover、lw-claim、lw-review-merge；复用 lw-workflow/lw-handoff。AGENTS 支持“继续开发当前项目/从任务池选适合你的/接管未完成/检查提建议/新需求入池”。D15 评估暂不引入统一 MCP/RAG/多智能体服务：Node CLI 是跨客户端共享接口；若客户端不能执行本地命令或将来需跨机器调度/可视化再评估外部服务。不可自动调用/通知其它模型；GPT 不可用时 DeepSeek 选独立任务。
- **实际验证：** `npm test` 全部通过，包含 v2 管理回归（结构/查找/并行不冲突任务/重叠拒绝/模型路由/进度+续租/过期接管/状态机/事件/intake）。并发用临时根 4 个真实 Node 子进程同时 claim K09，仅 1 成功，另 3 拒绝；随后临时 release。真实仓库 CLI 冒烟：两个并发进程同时 claim K09/K01 均成功，status 显示两者 active；progress K01 写 gitHead、heartbeat K09 续租、events 显示 claimed/progress、release 两者回到 pending_claim；真实 worktree K01 创建成功，git worktree list 有 main+task/K01，release 后清理 worktree/branch 并 prune。冒烟前快照恢复到 docs，删除测试 .git/lifeworkshop，最终无进行中任务/测试锁；无业务源码改动，未重跑 typecheck/构建/浏览器。`context check` 输出 24 files / 10 skills / 14 routes / schema markers and project-state OK；audit 212 files / 25449 lines / src 126 staticReach 126 / review [] / 仅 data-tick。
- **边界/限制：** 原子锁只在同一仓库及其 linked worktrees 的 Git common dir 上强一致，不提供跨机器/不同克隆的分布式锁；跨机器需 Git 推送/拉取镜像并由集成人处理冲突，未做远程自动发布/自动合并。worktree 命令使用当前 HEAD 作为新分支基线，若需别的基线先在目标提交创建或手工调整；`--override` 不绕过安全审查。任务队列/事件无 GUI，MCP/模型额度感知自动调度/看板是未来评估项，不是已实现。D13 的“仅 JSON、单进行中任务”描述由 D14 替代；D13 其余单一状态源/编号原则仍有效。平台最低配置只需已装 Node/npm 与 Git，认领无需新增环境变量（TTL 可选）；无额外服务/密钥/MCP 配置。
## 26. 模块化架构与多版本构建：审查提案（仅分析，未实施）· 2026-12-26

- 用户要求先审查现有架构、提出适合技术栈的模块化/多版本 APK 方案、成本风险，未确认不得大规模重构。新增 docs/MODULARIZATION_PROPOSAL.md；任务池 `K20` pending_analysis/high/high/gpt，`F-VARIANTS` unimplemented。没有改业务源码、vite/Capacitor/Gradle/DB/备份/同步/签名或发布资产；当前仍是 v0.4.0 单包。
- 关键事实：App.tsx 静态导入全部页面并直接列路由，AppShell 固定 desktop/mobile 导航；store.ts 约 1897 行跨域动作并 import timeline/studio 规则；DB/types 共用，backup 枚举多表/settings，sync 统一 SYNC_COLLECTIONS；Tailwind content 扫全 src；只有单 npm run build/android:debug，无 variant/flavor/signingConfig；manifest 仅 INTERNET，Service Worker 固定壳缓存。
- 提案：目标模块 core（必选，含 DB/schema/备份恢复/注册路由/设置）+ journal/timeline/insights/library/materials/studio/spaces/timeline-art/assistant/sync/download，列建议依赖与难度。构建时模块清单→传递依赖→静态只 import 选中入口→Vite 真裁 JS chunk→按模块裁 CSS→变体验证；运行时仅能在已编入模块中启用/隐藏/排序首页导航，不卸载插件，不删数据；core schema/备份/同步全版本兼容。Android flavor 后置且需 Web 资产分变体。
- 数据/签名：推荐官方 variants 同 appId + 同一正式稳定签名，可直接覆盖升级保留 IndexedDB；当前 v0.4.0 为 debug 签名，转正式签名需备份后卸载重装。若需并装，使用固定不同 appId 后缀的独立沙盒，切换靠完整备份导入，不共享自动数据。versionCode 同产品线递增，禁止每次自造包名/签名或按变体删表/清未知 settings。
- 阶段/成本：P0 审查完成；建议先 P1 模块清单/依赖校验/构建报告（不改行为，1–2 天，低）；P2 单叶子模块真实剔除试点（3–5 天，中）；P3 store/导航/路由/测试解耦（8–15+ 天，高，需单独确认逐步做）；P4 运行时布局（3–6 天）；P5 Android flavor/签名/缓存/APK（2–5 天+签名真机）。成本为粗略估计未验证。高风险不随 P1/P2 顺带做。
- 最少待用户确认：①是否批准从 P1 开始 + P2 低耦合叶子试点（不建议直接大拆 store）；②轻量版首发模块（建议 core+journal+timeline+library，是否保留 insights/sync/download）；③包名签名策略 A 同包名同正式签名无缝升级 vs B 固定独立 appId 并装+备份迁移；④运行时布局先做还是先完成真实多版本构建。确认前只保留提案，不生成或发布变体 APK。
- 本轮补充验证：修复 `intake --add` CLI 返回结果应为 state 的 bug 后，实际录入 K20 成功，task/events 可读；`npm test` 在最终代码上退出 0（输出 Project-state v2 validation…intake passed），context check 输出 25 files/10 skills/…/project-state OK，audit 213 files/25624 lines/src 126/staticReach 126/review []/仅 data-tick。仅管理/文档修改，未重复 typecheck/构建/浏览器；项目状态/功能/任务/AGENTS/上下文索引同步。

## 27. 完整版内聚第一步：统一注册表与导航元数据 · 2026-12-26（K21）

- **用户选择：** 暂缓多变体/轻量版等，先维持完整版，尽量降低耦合、提高内聚。已登记 K21（low/low/deepseek），K20 多变体方案保持 pending_analysis 不冒充批准。仍静态加载全部页面、单一 bundle；没有做运行时隐藏/多变体/store 拆分。
- **实现：** 新增 `src/modules/registry.json`（13 个页面模块：id/route/title/subtitle/icon 名；nav label/mobileLabel/mobileOrder/end/primary/count；事件内容无 nav）与 `src/modules/registry.ts`（唯一页面组件 + Lucide 图标组合根、类型约束、`APP_MODULES`/`NAV_MODULES`/`MOBILE_NAV_MODULES`/`PRIMARY_NAV_MODULES`/`moduleForPath`）。`App.tsx` 由 `APP_MODULES.map` 生成路由，仅保留 categories/templates 重定向；`AppShell.tsx` 删除 titles、desktopLinks 固定数组、手机底部固定四项、手机抽屉二维数组，分别由同一注册表派生。保持桌面顺序/文案、手机底部四项、手机菜单顺序（studio 在 library 后，search mobileLabel 全局搜索）、事件详情标题全部不变。
- **验证：** 新增 `scripts/module-registry-regression.cjs` 并接入 npm test：13 模块唯一 id/route/元数据、桌面顺序/标签、手机顺序/标签、四主入口、时间线 events/library assets 计数键、event 路由、App 只从 registry 取页面、AppShell 标题/三处导航消费。`npm test` 通过（真实 K21 active claim 已隔离于纯回归 fixture），`npm run typecheck`、`npm run build` 通过（1839 modules；JS 1,164.83kB/gzip365.91，CSS108.46kB），临时 Vite 的 `studio-smoke.cjs baseline` 真实 Edge 通过后停止服务。context check 25 files/10 skills/15 routes/project-state OK；audit 216 files/25918 lines/src128/staticReach128/review[]/仅 data-tick。无 DB/备份/同步/Android/依赖变更。
- **顺带修复：** `transition` 未带 `--commit` 时错误过滤参数第一项导致“未知任务 deepseek”，已在 K21 转换实测验证；管理回归 fixture 会清掉真实进行中 claims 防止合法认领导致断言误报。这些是管理工具/测试修复，不改变业务数据。
- **下一步：** D16 记录决策。建议下一高风险阶段先分析 `src/store.ts` domain/消费者与公共 facade，逐步拆 actions/settings ownership，并同步 FEATURES/ARCHITECTURE/项目状态；本步仅完成 AppShell/路由组合层内聚，不等于 store 已解耦或多变体已实现。K21 已通过 waiting_review → waiting_merge → completed 流程记录真实提交 `448867ce44599f0045aa7184d66b65db88646557`（低风险自查，无独立第二模型审查），任务已释放、无进行中任务。

## 28. AI 创作助手容错导入 · 2026-12-26（K22）

- **用户要求：** 兼容 ChatGPT/DeepSeek/豆包/Gemini 的 JSON/Markdown 回复，自动提取对象，最小修复 Markdown 反斜杠、BOM/空白/常见格式，标准 JSON 优先保留合法转义与原内容，校验 cards/唯一 ID/parent/循环，预览前解析失败中文错误+位置+一键修复，修复失败不丢输入，保持旧旅程轴功能。
- **新解析器：** `src/lib/aiImport.ts`。流程：上限/BOM+首尾清理→识别 Markdown ```json/裸围栏/回复正文→成对扫描提取对象（字符串/转义感知）→`JSON.parse` 标准优先→失败才按步骤：移除字符串外/非法转义反斜杠（如 `\[`/`\]`）、去注释、转义字符串内原始换行/控制符、去尾逗号，每步更改后仅重试标准 JSON；有效 `\\n`/`\\uXXXX`/`\\\\` 等标准解析成功时无修复。旧 YAML 兼容保留在 yaml 围栏或 JSON 修复失败后的兼容回退。最多 500 卡等业务限制仍由原 draft/readBoard 负责。
- **失败 UI：** `parseAiReply(raw,{repair:false})` 标准失败但安全修复可成功时返回 needs-repair 与 repairs 列表；点击“一键修复并预览”才 `repair:true`。错误对象含中文 message、原回复 position(line/column/offset)、detail、repairs；截断不可安全补全则在标准/修复两种模式均失败，textarea 始终未改写，成功也只改解析结果不改原文。`Assistant.tsx` 预览显示自动处理项；原始 `extract` 自动修复以兼容旧调用。
- **Schema 校验：** `assistant.ts` 新增 `draftFromData` 与 `validateCardGraph`。验证 cards 必须数组、项为非数组对象、ID 唯一（缺省自动编号仍兼容）、parent 只能字符串/数字且必须存在、自环/多节点循环输出链路；之后仍调用原 `readBoard`/layout/blueprint，编辑旧作品保留未改卡片/字段/图片/连线。没有修改 Studio 数据模型、DB schema 或同步/备份。
- **验证：** 新增 `scripts/assistant-import-regression.cjs` 并纳入 npm test，覆盖标准/围栏/多代码块/正文、平台代表格式、BOM/CRLF、合法转义保留、反斜杠/注释/字符串内换行/尾逗号、截断 position+原文、cards 结构/重复ID/parent/自环/多节点循环、更新保留 parent/旧 extract；通过输出 `AI assistant import formats, safe JSON repair, Chinese diagnostics/positions, card graph validation and legacy extraction passed`。真实 Edge `scripts/assistant-browser-smoke.cjs`（Vite 5173 临时，测后服务已停）通过：截断中文错误/位置/修复失败原文不变→豆包式代码块一键修复预览2卡（`\[青春\]`→`[青春]`）→创建画布，IndexedDB 的 parent/note 正确；输出 `AI_IMPORT_BROWSER_CHECK_PASSED`。`npm test`/`typecheck`/`build`（1840 模块，JS 1,174.00 kB/gzip 368.99kB、CSS108.63kB）均通过。未做真机/所有真实模型输出；测试是代表格式合成样例。
- **状态：** D17/FEATURES/TESTING/CURRENT_STATE/CHANGELOG/project-state（F-ASSISTANT 入口/测试与 D17）同步；K22 已通过 waiting_review → waiting_merge → completed（自查，无独立第二模型审查），真实提交 `792ab208f7df448fdef9fe55e9b4927a1d3c9647`，已释放无进行中任务。未发布新 APK，仍是 v0.4.0；未来回归继续保留 `extract`/YAML/旅程轴旧测试。

## 29. 人生树与 AI 创作升级阶段一 · 2026-12-26（K23；后续 K24–K27 未实现）

- **范围：** 用户要求五阶段大型升级，并强调不得一次大重构、每阶段独立可运行。本阶段只交付第一阶段：AI 局部/增量修改、预览与撤销机制，并复用 K22 容错导入；没有实现局部聚焦、分支折叠、语义缩放、新自动布局、成长状态/进度、新场景模板或大型性能优化，已登记 K24–K27 pending_analysis（推荐 gpt，按阶段依赖）等待后续模型/用户确认。
- **局部助手：** `Assistant` 新增 selectedId/apply props 与六种局部动作（expand-branch/improve-node/breakdown-goal/learning-route/optimize-structure/supplement-note）。选中人生树节点显示“已选中节点”；动作填示例需求且不覆盖用户已有自定义内容。`selectedContext` 返回选中节点 id/title/icon/parent、祖先、直接子节点；仅勾选“正文、日期和字段值”后才含 note/date/fields/progress。默认 prompt 要独立 json fenced code block，只回复增量 cards；原 YAML/全局创作继续保留。
- **增量隔离：** `draftFromData` 新增 scopeRootId（仅动作激活时）并复用图校验：新增必须落选中子树、修改只能范围内部、删除只能子树内且不能删除选中根；返回 `stats{added,modified,removed,removedCards}`。同 mode 且已有 original 时不调用全图 layout，only-new `placeNewNodes` 放在父节点附近并避碰撞，旧卡坐标完全保留；自由塑形新节点写 branch.manual，跨模式/新作品仍原 layout。未涉及 card 的 title/parent/source/destination/fileIds/fields/photo/branch 等继续由旧逻辑保留。提示词要求默认只返回变更节点，明确“删除/移除”才允许 remove。
- **应用/撤销：** Assistant 预览显示 `变更：新增 n · 修改 n · 删除 n`、原差异以及“仅放置新增节点/保留原位置”等说明；原作品主按钮“应用到当前作品”调用 Studio `applyAssistant` 经 update/save 写当前 Project，保留“另存为副本”。删除 preview 后 apply/另存副本都会 confirm 列出标题；取消不调用保存且关闭前数据不变。`Studio` 新增 `redoHistory`、重做按钮、Ctrl+Shift+Z/Ctrl+Y；`undo/redo` 推入/弹出 Project 快照并 save；更新/附件/拖拽提交等新修改清空 redo；外部更新/保存冲突/enter 清空两栈。历史仅内存，刷新后从最终保存内容开始。`update` 仍走 K14 外部更新冲突保护。
- **实测：** `assistant-import-regression.cjs` 已扩展 selectedContext 隐私、增量统计、旧坐标/输入 object 不变、scope 越界、删除根拒绝、删除子树叶子。`npm test` 全通过；`typecheck` 通过；`npm run build` 通过（1840 模块，JS1,181.06kB/gzip371.67kB，CSS109.47kB）。真实 Edge `scripts/life-tree-ai-browser-smoke.cjs`（临时 Vite，测后停止）通过：模板创建人生成长树→真实鼠标选学习节点→6动作→提示词含独立 json 围栏与选中 id→输入 MySQL 学习/SQL 实战两层→解析预览新增2→应用→IndexedDB 原有位置保持→撤销移除→重做恢复→刷新重开节点仍在→选 MySQL→删除子节点预览删除1→confirm 取消数据不变→confirm 通过删除落库→撤销恢复；输出 `LIFE_TREE_AI_BROWSER_CHECK_PASSED`。浏览器确认被 stub 捕获文本，未进行真实多平台模型回复测试。
- **交接：** K23 已通过 waiting_review → waiting_merge → completed（低风险自查，无独立第二模型审查），真实提交 `d5e3fab0a459174cdb9a5560697b214d200b8dc4`，已释放无进行中任务。阶段二 K24、阶段三 K25、阶段四 K26、阶段五 K27 已在任务池（pending_analysis/gpt/high 或 medium，dependsOn 前一阶段），不得当成完成。下一步应先由 GPT/用户确认阶段二交互范围（聚焦返回语义、折叠存 settings 字段、语义缩放阈值/移动菜单）再改结构；K23 的低风险局部增量可作为后续基础。现有 v0.4.0 APK/数据 schema 未重发/迁移。

## 30. 统一画布补充修正：结构配置与跨场景 AI · 2026-12-26（K28）

- **用户补充：** 人生工坊不是人生树软件，人生树只是画布系统一种结构；不得将上一阶段通用能力仅做树专属。先检查实际 types，不冲动添加未来类型或大重构；报告公共/专属能力。
- **实际审查：** modes 8种：时间轴/人生树/旅程轴/自由画布/星系图/故事册/成长路线/自定义轴。主题 skins 独立（藤蔓、铁路等主题不是 mode）。现有公共底座：Studio 编辑/选择/多选/拖动/缩放/fit/保存/素材/复制删除/撤销重做、Board/Card/Wire 数据、readBoard/blueprint、AI 容错/预览/应用。专属：人生树 parent/子树枝干、时间轴日期排序/自定义轴、旅程/故事/成长顺序、星系放射、主题视觉渲染。未来思维导图/知识关系图未实现不新增。
- **K23耦合纠正：** 原 Assistant.tsx 内 localActions 六种名称/子树 scope 硬编码只适合树。新增 `src/lib/canvasProfiles.ts` 结构配置（kind/summary/scope/promptRules/example/actions[nodeOnly]）。Assistant 按当前 mode 取 profile：树仍六动作、subtree；时间轴/旅程轴/自由/星系/故事/成长/自定义轴只显示适合动作（完善/补充说明+相关新增），selection 只约束既有修改/删除在选中项，新增不强制 parent/唯一根、不套树单根规则，日期/顺序规则按结构提示。`draftFromData` 新增 scopeStrategy 参数，树 subtree 保留 K23；selection 新增无需 parent，既有越界修改/删除拒绝；未知结构走安全通用 profile，不强加树约束。主题仍由 skins/渲染负责，本次未重写布局/主题。
- **文档/任务：** ARCHITECTURE 新增数据/核心/结构/主题/交互五层现状表与公共 vs 专属边界；DECISIONS D19；FEATURES 改通用描述；K24–K27 更新为统一画布阶段：结构启用聚焦/折叠/语义缩放、跨结构布局/移动端、通用可选状态/进度/模板、大型多结构性能。全部仍 pending_analysis 未实现。
- **验证：** `assistant-import-regression.cjs` 加载 canvasProfiles，遍历8实际 mode profile/唯一动作/约束 scope/example 通过原 draft/readBoard；树 K23 断言继续全过；时间轴 selection 无 parent 新增、改别的节点拒绝、删别的节点拒绝；自由无 parent 新增；未知结构 fallback。真实 Edge `life-tree-ai-browser-smoke.cjs` 树流程仍通过；新增 `canvas-ai-browser-smoke.cjs` 时间轴：快速开始创建，选第二站，只出现3动作，提示词含 selection 规则+YYYY-MM-DD、无树单根规则，AI 添加无 parent 相关事件，预览新增1→应用到当前作品→IndexedDB parent undefined/date正确→旧节点坐标保持，输出 `CANVAS_AI_BROWSER_CHECK_PASSED`。`npm test`/`typecheck`/`build` 通过。无 DB/schema/备份/同步/发布修改。
- **交接：** K28 已通过 waiting_review → waiting_merge → completed（低风险自查，无独立第二模型审查），真实提交 `ed07b0e0255595b6b6a12ca546295a3c44a7bf7b`，状态已释放，无进行中任务。阶段二至五 K24–K27 仍是未实现任务；下一步统一画布核心工作按结构 capabilities 推进，不能只给树实现，也不应重复造编辑器。既有 K23 局部增量/撤销重做/导入容错继续共享；旧树/普通画布回归通过。没有重发 APK。

## 31. 时间轴双向导航与今天定位系统 · 2026-12-27（K29）

- **用户要求：** 横向/纵向整体移动、方向箭头（点击/按住/释放/边界）、可拖动整体导航条、缩放联动、独立今天标记、复用回到今天、保持原有拖动/缩放/编辑/图片/增删/移动端。未重写时间轴、未改 DB/事件 schema。
- **模型/组件：** 新 `timelineNavigation.ts` → `timelineNavigationMetrics/horizontalNavigationMetrics/horizontalCameraForOffset/navigationStep`。横向 content=时间轴世界长度、viewport=屏宽/zoom、offset=视图世界左缘−AXIS 起点；纵向真实 scrollHeight/clientHeight/scrollTop。共享 `TimelineNavigator.tsx` 按 orientation 渲染 footer 横向/右侧竖向轨道；track role=slider可指针拖拽/键盘，thumb最小24px（触控CSS44），箭头按pointerdown立即一步、320ms后 rAF 加速至视口68%/秒、pointerup/cancel/blur/边界停止并commit；`onClick detail===0`键盘路径。`ElementTimelineNavigator`监听原生滚动+ResizeObserver，滚动更新隔离在导航子树。
- **接线：** TimelineCanvas 横向 `moveHorizontalNavigator` 用 `horizontalCameraForOffset`->safeCamera->fixedCardZoom reproject，commit persistCamera/EventRects；footer可见时保留布局空间、data-horizontal-overflow把canvas-zoom上移。导航显隐引起纯高度变化（同一width）时 resize effect 不取消 locateToday 动画（修复了Today定位被footer出现打断）；宽度/方向实际改变仍按原逻辑。切换方向：横→纵取当前水平中心 dateToAxisDate 通过同步ref传 `initialDate`（避免state/store批处理间隙），纵→横用scroll报告的最上可见日期 pending，resize完成后居中。VerticalTimeline多帧 settle 初次/今天锚点，用户 pointer/wheel/touch/keydown 接管即取消；scrollTop持久化原有；TodayControl横纵复用。
- **今天：** TodayControl 导出 `TodayMarkerHorizontal`（真实屏幕X细线z3在卡片层z4后，胶囊z29 pointer-events none、今天+月日、范围外/视口外有方向/范围外提示）与 `TodayMarkerVertical`（独立行按日期倒序插在对应分界，无当天事件也出现，不覆盖卡片）。`useTodayKey` 每分钟+focus+visibility更新替代静态 localDateKey；今天点击仍用yearView原动画，带天跨度select。定位不改事件坐标/数据。
- **实测：** `npm test` 全部通过（新增纯导航模型断言）；`npm run typecheck` 通过；`npm run build` 通过（1844模块，JS1,198.66kB/gzip376.80kB，CSS113.94kB）。`timeline-navigation-browser-smoke.cjs`（真实临时Edge，Vite已停）通过输出 `TIMELINE_NAVIGATION_BROWSER_CHECK_PASSED`，覆盖：完整概览隐藏；今天动画居中；标记真实X/文本/指针/层级/跨日时区focus更新；缩放两档 thumb比例；横向拖动期间实时、小型拖动刻度/卡片与panDelta同步、远跳、释放稳定；箭头past/future单步、按住820ms连续、释放后360ms不动；End/Home边界和箭头禁用；resize1440→1100指标一致；切换纵向日期锚点、原生scroll拖拽实时/上下按住/边界、独立今天行顺序与TodayControl定位；切回横向保留纵向日期；390×844触控模式箭头44px、轨道44px、touch-action none、导航在视口下方不覆盖。`node scripts/context.cjs check` 及 audit 见 CURRENT_STATE。
- **状态/未解决：** K29 已通过 waiting_review → waiting_merge → completed（低风险自查，无独立第二模型审查），真实提交 `697df4db057324672440e1ca818c91cdf72f7814`，已释放无进行中任务。没有实体Android/平板真机，只桌面Edge+CDP模拟手机；没有千事件性能基准；触控拖动用鼠标事件走Pointer路径验证尺寸/布局，不等同真实手指惯性/软键盘；横向内容范围取时间轴2000–2100而非事件外接矩形；手动拖动后视口可处于边距，缩略 thumb进度clamp到轴范围（合理边界）。后续可做真机与大数据性能，不将未测称已验证。未重发APK/未动数据。

## 32. 个性化时间轴展示模式与展示方案 · 2026-12-27（K30）

- **入口：** 桌面编辑工具栏“展示模式”或移动工具栏“展示模式” → `/timeline?mode=showcase`；顶部展示栏“返回编辑”清查询参数。同一时间轴和事件数据，无新路由表/副本表；`TimelinePage` 展示时移除 EventInspector。桌面“画布设置→展示”仍打开同一工作室用于编辑模式快速预览。
- **数据：** `types.ts` 新增 PresentationDisplayConfig v1 与可选 display/collectionId/timelineViewId；`src/lib/presentationSchemes.ts` 纯函数 defaults/normalize/scoping/filter/background/presets。沿用 presentations 表、旧值兼容。`store.ts` 增加 presentationDefaults、setDefaultPresentation，savePresentation(name, source?)复制并重新绑定当前 scope/新id，updatePresentation(patch,id?)可指定，delete清理默认。原始 events 写路径/结构未改。
- **UI：** `PresentationDialog.tsx` 本地草稿实时 `onPreview`，显式新建/保存当前/另存/复制/重命名/删除/默认/切换。草稿仅父级 state，关闭未保存回退；编辑预览若改方向，取消时恢复进入前方向；保存的新布局保留。展示栏 `TodayControl`/缩放；纵向隐藏重复Today行和增改/素材快捷按钮；移动栏横向滚动、控件≥44px。
- **实际渲染：** 背景与轴/节点/刻度/今天样式；卡片背景/边框/圆角/阴影/密度；图片 fit/ratio/size/radius/density 对普通图文卡/图片卡；NormalEventCard 的描述/日期显隐；VerticalTimeline gap。横向卡片坐标和间距不变（保持用户已排布局，密度仍生效），特殊专用事件卡保留自身构图，以上模板不会重排原始坐标或事件关系；这是有意范围。
- **验证：** `npm test`（新增纯配置回归）与 `typecheck`、`build` 通过；真实 Edge 临时 profile 的 `presentation-mode-browser-smoke.cjs` 通过输出 `PRESENTATION_MODE_BROWSER_CHECK_PASSED`。覆盖桌面编辑选卡兼容、编辑内草稿纵向预览取消恢复、独立 showcase、三套方案 A/B/C 独立保存/另存/复制/改名/隐藏图片/删除、共享原始事件更新显示、事件字段快照未变、默认 reload 恢复、移动390模拟交互尺寸/工作室无横向溢出、返回编辑。临时 Vite 已停。
- **状态：** K30 已 completed，真实提交 `21270527a8caadfdce7f0970a0171c85d4931956`；自查无独立第二模型审查。临时 Vite 已停止。
- **未验证/已知限制：** 没有实体 Android/平板或真实手指；没有大量方案/长列表性能或同步/备份新字段的专项端到端（旧备份恢复集成测试仍通过，Dexie presentations 旧序列化兼容）。背景“自定义图片”使用已有 image assets 的 assetUrls，纯函数验证了 URL/fallback，未做上传后在浏览器目标像素验证；横向卡片间距/位置不重排是设计限制而非隐身；特殊事件卡专属渲染不受通用内容/图片配置全部影响，NormalEventCard/图片卡/混合卡是主要生效范围。未重发 APK。
## 33. 记录页纵向连续滚动日历 · 2026-12-27（K31）

- **范围确认：** 现有“事件记录”主日历在 `src/pages/JournalPage.tsx`（左右箭头/横滑换月的月格）；此次替换该日期选择器为 `src/features/journal/JournalCalendar.tsx`。`EventDialog.tsx` 的原生日期输入和别处日期输入未改；新增/编辑记录仍走 Journal 原 `show/load/save`（含事件存储和卡片预览），通用编辑事件流程未动。
- **实现：** `calendar.ts` 加固定月轴纯函数；JournalCalendar 原生 overflow-y 滚动绝对定位虚拟月份（360px高，每屏3–6个挂载），rAF滚动同步标题/窗口，尾部可滚动让2100-12能置顶。点日期沿用 `show(key)` 打开记录对话框，保存/编辑用原 store 路径。今天/年月跳转只滚动，不选中；点击今天日期格才正常打开并选中。CSS 外页 overflow hidden、内滚动 overscroll contain/touch-action pan-y。已移除旧左右按钮和旧横向手势，liveQuery照片改为全collection以覆盖可视连续月。
- **验证：** `npm test`（含 `calendar-regression.cjs`）、`npm run typecheck`、`npm run build` 通过（1846模块；CSS117.04kB/gzip24.14kB；JS1,238.13kB/gzip387.58kB）。真实Edge `journal-calendar-browser-smoke.cjs` 输出 `JOURNAL_CALENDAR_BROWSER_CHECK_PASSED`：初始对齐、虚拟窗口/全range、跨年滚动与标题、真实鼠标滚轮双方向、年月跳转、2028闰日29、点击新建/再编辑日期与标题、今天仅显露不改选择、显式点今天才选中、390模拟真实touch上下滑与外层不滚。临时Vite已停。
- **状态：** K31 已 completed，真实提交 `c33a1472b35c8d54e8cece28c026ea90a3d86c0c`；同模型自查，无独立第二模型审查；临时Vite已停。
- **限制：** 固定每月360px（不足/六行月份保留统一空间）便于虚拟定位；没有动态紧凑折叠空白周。无实体手机/平板测试、无帧率/超长持续惯性量化；仅当前活动 collection 的全局数据已有内存 map，虚拟化只限制月份DOM，日期查询仍按原 Map get。未重发 APK。

## 34. 全览/演示双模式与相机恢复 · 2026-12-27（K32，已完成并验收；范围 STABLE，未提交）

- **状态与基线：** 分支 dev/deepseek，HEAD `a2581c07fb8ad7c1c96c0e39417fec9d407786ec`（a2581c0 为 K31 docs）。用户已完成 K32 最终审阅并原则上通过交付：任务池最终 **completed**，`engineeringState:"STABLE"` 仅适用于 `acceptedStableScopes` 的 K32-A Timeline Overview 与 K32-B Studio 模式相机恢复/ResizeObserver 事务。K32 所有代码/文档仍未提交、未推送（用户明确禁止 commit/push）；`commits:[]` 并记录 `completionEvidence.kind="user-approved-uncommitted-delivery"`，没有伪造提交SHA。为支持该窄例外，scripts/project-state.cjs 的完成校验接受明确用户批准依据（正常仍须真实 commits），AGENTS 已同步规则；无业务/样式/测试逻辑修改。其他模块不自动 STABLE，U1–U5/V1–V2/K31-OBS/K09 等保持开放。K30、K31 已提交成果保持；K30 展示方案/K31 日历无回退。完整 K32 前后恢复快照在 artifacts/context/k32-pre-stage-a-snapshot、k32-pre-stage-b-snapshot；后者含 Stage A 后所有 tracked/untracked 原件与 SHA256。最终目录/阶段不要当作提交历史。
- **阶段 A Timeline：** `src/features/timeline/timelineOverview.ts` 纯 free/fixed 投影、重投影不变量、全部可见卡+完整轴 extents、`.08..1` 最大可读 fit、inset 居中、不可容纳时 readability clamp 居中。`TimelineCanvas.tsx` Overview 临时 free-scale，用户 fixed 偏好不改、不 reproject/不持久事件坐标或 Overview camera，wheel/pinch/drag/zoom/fit/Quick Create等统一 effective 策略；`useLayoutEffect` 最终 DOM/viewport 一次 fit，Overview 隐藏水平 footer、ResizeObserver不写相机，退出恢复原 camera/panel/selection/quick-create/viewport；Edit fixed reproject/导航仍原行为。纵向仅 chrome+滚动+提示，不自动 fit。
- **阶段 B Studio：** 仅 `src/pages/Studio.tsx` 为生产改动。`commitCamera` 是唯一 camera 写入口，`camRef.current` 同步权威、React cam仅镜像；仅 `commitViewMode` 写 viewMode ref+state。`modeTransactionRef` 每次进入/切换/退出递增；首次进入保存 camera/viewport/panel/ids/multi/tool/ai 快照，Overview↔Presentation 保留原 Edit 快照；layout effect 在最终布局 fit，退出同步恢复+layout effect记录stage尺寸，旧 token 不可提交。删除 pendingCameraRestore/postExitCamera/modeTransitionTimer/animateModeCamera/modeTransition、70/330ms、rAF mode fit、CSS transition。ResizeObserver仅普通 Edit 且无恢复事务时做一次半差补偿。Studio.tsx 内 `data-studio-mode-switch` 第二行使直接互切实用；未改 CanvasModeBar/index.css。Studio Presentation拖卡片只 pan/Delete不改数据；Overview有意拖卡仍正常保存。
- **测试/证据：** `scripts/timeline-overview-regression.cjs`、`scripts/studio-modes-browser-smoke.cjs` 新增；`scripts/canvas-modes-regression.cjs` 保留并纳入 npm test；旧未通过 WIP `scripts/overview-modes-browser-smoke.cjs` 已由两份分工脚本替代并从工作区删除，原文件仍在快照。纯回归矩阵见 TESTING；真实 Edge Timeline 输出 `TIMELINE_OVERVIEW_STAGE_A_BROWSER_PASSED`；Studio 输出 `STUDIO_MODES_STAGE_B_BROWSER_PASSED: 67 checks`。最终 `npm test/typecheck/build` exit0、两新浏览器回归 exit0、既有 studio-smoke exit0（分组/剪贴板/连线/箭头/刷新/媒体/触屏/Blueprint）；`git diff --check`、`context.cjs check` exit0。补充复核 K30 presentation browser 通过；K31 journal calendar browser 两次在最终移动触控 `Input.dispatchTouchEvent` 上 CDP 45秒 timeout，K31 未改且纯回归通过，登记 K31-OBS/K09，不声称最终所有旧浏览器全绿。截图 artifacts/visual/studio-stage-b-*.png、timeline-overview-stage-a-*.png 已实际查看。此为桌面 Edge + CDP 390×844，不是实体真机；一次通过不关闭 K09。
- **文档收尾：** ARCHITECTURE 记录模块职责、两种坐标/相机、store/local state、事务/observer；DESIGN_SYSTEM 记录模式视觉/共享条/布局/触控/组件使用；INTERACTION 记录入口、拖缩、只读、互切、退出/刷新/数据规则；DECISIONS D23记录根因与拒绝方案；FEATURES/TESTING/KNOWN_ISSUES/CURRENT_STATE 同步。KNOWN_ISSUES 的 K32 收尾登记不得删：U1 移动共享条右裁切及 Studio 第二行视觉未整合；U2 旧 Timeline navigation smoke 间歇（阶段A首次日期交接断言失败、原样重跑过，根因未确认/K09未关）；U3 模式动画移除暂不做；U4 纵向 Timeline 不自动 fit；U5 默认种子 Studio 卡原位置重叠，Overview边界正确但不自动避让；V1 无实体机；V2 非编辑持续期间 resize 退出补偿已实现但缺专项浏览器证据/模式中刷新未专项验证；K31-OBS 为最终补充复跑 touch CDP timeout，产品回归未证实。K01/K04/K06/K08/K09 等原开问题不关闭。
- **下一步：** K32 最终审阅已通过，状态收口到 completed/范围 STABLE 并暂停；未授权没有 commit/push，后续一旦提交推送应补真实提交证据并将交付状态更新为已提交。U1–U5/V1–V2/K31-OBS 等不因 completed 自动关闭，需另立范围处理；不要把未提交工作树写成已有交付提交或公开发布。


## K33 · 艺术轴方案复用 · 2026-12-27

GPT 在已有 K32 工作树上新增 src/components/ArtLibrary.tsx，局部修改 ArtDesk.tsx、TimelineCanvas.tsx、Studio.tsx。保持原 settings 写入协议，未提交。npm test、npm run typecheck、npm run build（体积提示）、node scripts/timeline-contracts.cjs 288 项通过。临时 artifacts/k33-smoke.cjs 用 node --experimental-websocket 执行，隔离 Edge 通过保存并展示、下拉选回、方案库选用、Studio 起点及 390px 返回按钮右界检查。未覆盖完整移动端。继续前 node scripts/context.cjs task K33，优先设计使用位置持久关联和版本的备份、追加恢复与同步兼容。


## K34 · 首页 · 2026-12-27

K34 · GPT 在 a2581c0 加原有未提交工作树上修改 DashboardPage.tsx、新增 home.css。typecheck、build（包体提示）、scripts/regression.cjs、隔离 Edge 六尺寸与记录/取消/导入/关联通过。未提交，等待人工验收。

## K35 · 资料库 · 2026-12-27

K35 在 a2581c0 和原工作树上修改 AssetLibraryPage、store 收藏写入、smoke.ps1，新增 libraryEntries.ts 和 library.css。typecheck、build（包体提示）、regression.cjs、隔离 Edge 六尺寸布局及影像切换、搜索、收藏持久化、手机详情关闭、关联保护通过。未跑完整 smoke.ps1。

## K36 · Explore 探索空间 · 2026-12-27（待验收，未提交）

- 基于 a2581c0 + 保留的既有 K32/K33/K34/K35 工作树新增 Explore。生产改动仅 new `src/pages/ExplorePage.tsx`、`src/pages/explore.css`、`src/lib/explore.ts`，加 `/explore` 注册/图标与模块回归更新，package新纯回归。没有改 Home/Library/Timeline/Studio业务实现或CSS，未提交/推送。
- 可验收：大厅真实封面卡/数量/搜索排序/创建编辑/确认移除/无结果空态；详情六视图读取真实事件素材计划作品并调用既有入口；内容选择临时预览取消去重确认、关联移出、无原件写入；桌面/平板/手机、底部sheet与原五项移动主导航；空库不造记录。真实Edge验证脚本 scripts/explore-browser-smoke.cjs，纯模型 scripts/explore-regression.cjs。
- **非持久化：** 主题与关联只在模块内存，SPA导航可保留、刷新重置。未新增数据库/同步/备份/迁移/回收站，不改原始事件/日记/照片/作品。未来正式主题须先评审持久模型、回收、同步备份兼容。实体机/真实键盘/暗色视觉/实际上传asset动态路径未充分验收；一次CDP截图偶发超时已记录K36-V2/K09。
- 状态：K36 waiting_review，任务有租约；下一步人工看 `/explore` 与脚本证据，未授权不进入持久化或后续模块。

## K38 · Explore 本地持久化 · 2026-12-27（待验收，未提交）

- **已落地：** Dexie v11 exploreThemes/exploreMemberships；Repository事务写/校验与 liveQuery catalog；K36接入本机真实主题，档案/回收站/恢复/永久清理；多主题、多套去重、移出重入；同space目标与显式global资源；失效引用；素材引用保护。数据合同和阶段边界见 DATA_MODEL/K38、ARCHITECTURE/K38、DECISIONS D25；K37设计仍描述后续阶段。
- **范围红线：** 仅 IndexedDB 本地；没有改 Cloudflare/D1/Worker/同步 allowlist，主题不会跨设备同步；仍备份 v5 不含新表；原件硬删除/回收、作品迁移、权限重构不做；deleteAsset/deleteEvent 仅追加引用判据。不要把这些未交付项写成已完成。
- **验证：** npm test（含 explore-regression、explore-persistence-regression）、npm run typecheck、npm run build。真实 Edge node --experimental-websocket scripts/explore-persistence-browser-smoke.cjs：完整本机生命周期、失效事件/计划/作品、素材保护、空间隔离与显式global、删除空间保留全局素材及原主题、合成旧 v10数据库升级、桌面/粗指针390/320/820/844；通过输出 EXPLORE_PERSISTENCE_BROWSER_PASSED。截图 artifacts/visual/k38（忽略目录）。旧 explore-browser-smoke 命令转发到新脚本。
- **未验收/边界：** 非实体设备，暗色未独立截图；CDP截图偶发超时脚本有限重试，K09仍开放。K38 waiting_review / IN_PROGRESS，commits[]，未提交未推送。下一步由用户验收当前本地范围，未经授权不进行备份v6或云同步。

## K40 · 测试体系与 CI/CD 工程规范 · 2026-12-27（待验收，未提交）

- docs/TESTING.md 已重写为权威总则（十部分）+既有模块历史附录。AGENTS追加统一测试与CI约束，ARCHITECTURE/FEATURES/KNOWN_ISSUES/DECISIONS D26/CHANGELOG同步。
- 新增 scripts/run-verified-check.cjs：命令级统一报告 artifacts/test-results/<time>-<id>/report.json + stdout/stderr log，浏览器命令检测5173、已有app复用或空闲自启自有Vite并清理；未修改业务。package新增 test:* 别名。
- 新增 .github/workflows/ci.yml：verify ubuntu (npm ci/typecheck/test/context/build) → browser-smoke windows (Explore本地持久化) → delivery-package仅main push或手动、非PR且前两者成功，只传候选artifact/SHA，无部署。YAML已yaml package解析。未commit/push，远端Actions未触发、npm ci/runner实际安装/受管Vite/Windows Edge/delivery未在云验证；仓库现无Pages或部署环境，不称Remote CI绿/CD已部署。
- 实际验证：runner typecheck exit0；test(npm test 12脚本) exit0；context exit0；build exit0；explore exit0(total2 passed2)；media-fixture exit0；browser-explore-persistence exit0；npm aliases test:explore/test:context exit0。browser-explore-polish exit1：桌面通过、移动主按钮实测44<47.5已知K38.1 A产品CSS回归，未绕过且不纳入阻塞CI。报告路径见artifacts/test-results；tests logs完整保留。
- K40 waiting_review/IN_PROGRESS，未提交未推送；旧K38.1产品修复阶段遗留与用户未提交工作全部保留。下一步用户验收工程规范，若批准commit/push再观察首次远程CI；产品CSS修复需另行授权。

## K38.1-R1 · Explore 手机端触控尺寸回归 · 2026-12-27（waiting_review，未提交）

- 根因：粗指针通用 `.explore-page [data-ui-button] min-height:44px` 后置覆盖hero48规则。仅explore.css增加更具体 `.explore-page .explore-hero-actions [data-ui-button]{min-height:48px}`。无数据/Repository/测试runner/CI/断言修改。
- 新实测390/320/820浅暗色均48px、中心偏移0，measure artifacts/test-results-r1-touch-measure.json；browser-explore-polish新报告exit1但桌面/移动完整/768组通过，最后1024横屏布局断言B类不一致（要求单列而产品舒适两栏）需另行授权；原失败证据保留。persistence浏览器/typecheck/explore/build exit0。K41待验收。

## K41.1 · Explore 1024px 横屏响应式测试断言校准 · 2026-12-27（waiting_review，未提交）

- 仅改scripts/explore-polish-browser-smoke.cjs，产品CSS/数据/Runner/CI未改。真实DOM确认1024×768触摸横屏值得保留两栏：952内容宽，主644px+26间隙+282px sticky档案，rootScroll/docW=1024，列内无溢出，操作44px且命中。768/820保持单列档案下移。
- 拆分校准断言：768一列；1024两栏宽/高间隙/位置/sticky/主列≥600且≥2×档案/列内无溢出；共同验证4操作44px可达不重叠、6标签44px、无页面溢出、hero=内容布局宽。新增small-320（暗色Sheet、16px字段、48px创建主按钮及底部两按钮、6 tabs/4详情操作44、无溢出）补全明确验证要求。
- 最终完整runner browser-explore-polish exit0（report2026-12-27T00-06-42-460Z…），六组all passed、161 events/0 errors；typecheck/explore/build exit0。旧失败报告/日志保留。K42待人工验收；K38.1-POLISH-B待验收关闭，无技术上未决。

## K33 · 艺术轴展示方案整合 · 2026-12-27

验收修复：PresentationDialog 现在先持久化艺术轴再返回。presentation-mode-browser-smoke.cjs 补测内置方案直接应用、更新同一艺术轴、取消和事件不变。修前复现回退，修后浏览器全套展示用例、390px 刷新、方案回归、类型与构建通过。未改时间轴引擎或数据协议。

基于 dev/deepseek a2581c0 叠加既有修改完成 K33 展示方案整合。PresentationDialog / ArtDesk / presentationSchemes / TimelineCanvas 与两向渲染层、素材引用保护及相关用例。回退只撤本轮改动，保留原 K32–K42 工作，不需要迁移。typecheck、build（包体提示）、连线 288 例、回归与隔离 Edge 的方案、导航、概览、创作 spaces 通过。开发服热更新下直接导入 store 超时，使用独立无热更新 Vite 5188 复跑展示、导航和概览，保留全部断言。另验导入、保存并展示、拖卡不改日期。npm test 遇任务时钟问题，其余套件分开通过。待人工验收及真机复核，未验跨设备或追加恢复中的艺术素材映射。

## K43 · 沉浸式时间轴展示 · 2026-12-27

dev/deepseek a2581c0 上保留既有修改。K43 仅接入 TimelineCanvas、PresentationDialog、presentationSchemes、types 和 timeline 下 Memory*、memory* 文件，扩展展示回归。回退仅撤 K43 增量，无迁移。Level 2 类型、构建、288 连线、方案与时间轴专项、隔离 Edge 展示/导航/概览通过。首次缩放值警告已修正，截图超时后隔离 Vite 缓存原断言通过。npm test 的固定租约问题仍在。桌面、平板及手机模拟通过，待人工真机验收，未提交。

## K44 · 自动回忆播放统一时钟 · 2026-12-27（waiting_review，未提交）

- 修改src/lib/memoryPlayback.ts（新纯时钟/周分组）、src/components/ArtDesk.tsx（rAF统一elapsed，替换interval；进度/日期/主图/周拼贴派生；末尾停止重播）、src/components/artDesk.css（进度/单图/周拼贴/手机）、package.json、新测试脚本及文档。未改数据/Repository/DB/备份同步/其他模块。
- 验证：memory-playback-regression exit0；Edge focus smoke exit0并复跑通过（单图、同日两事件date不变、自动跨天、暂停/继续、拖动到帧内、4+2张周拼贴完整周一至周日、结束停止19200、显式重播、源events无diff、原edit toolbar恢复、runtime errors0、390手机无溢出且照片显示）；typecheck/build/presentation-schemes等纯回归通过。npm test仅既有project-state lease失败；旧presentation-mode-browser smoke Timeout store ready（动态import HMR实例，未改该旧测试）不冒充通过。证据artifacts/visual/memory-playback/browser-result.json与截图。K44待人工验收。

## K45 · 展示模式自动回忆 · 2026-12-27

dev/deepseek a2581c0 上接续 K44，K45 等人工验收。保留旧 ArtDesk 和 K43 浏览布局。新增展示播放器及局部样式、专项测试，TimelineCanvas 添加入口并暂停后台视口处理，memoryPlayback 提取共用定位。回退仅撤 K45 增量，保留既有未提交文件。新播放器、旧艺术轴、类型、构建通过。旧导航/展示脚本以实际加载模块复测通过，npm test 租约问题见 KNOWN_ISSUES。下一步验收本人照片和视频、真机横竖屏。

## K46 · 绳索自动回忆 · 2026-12-27

用户已验收，task/K46 的播放增量已在主工作区 dev/deepseek 整合并于 5173 验证。TimelineCanvas 传递展示布局，PlaybackStage 复用当前幕，RopePlayback 负责挂卡、换行和手势。单绳与多绳共用 K45 的播放时钟及聚合队列。未改公共接口、存储或相机。保留原未提交工作、独立工作树及历史测试证据。未暂存、提交、推送或部署。无需重复应用补丁。如需回退，仅核对并反向撤销 K46 增量，保留 K43–K45 基线。

## K47 · 任务租约回归 · 2026-12-27

用户已验收，任务已完成。集成分支的 `9b31295` 已包含 K47 修复，无需重放旧补丁。K48 在 `0c2749b` 更新了任务夹具，保留显式时钟、到期边界、续租保护和四进程竞争断言。后续如需复核，在当前集成根运行 `node scripts/project-state-regression.cjs` 和 `node scripts/context.cjs check`。此次同步未改脚本、未提交或推送。

## K48–K50 · 2026-12-27 · 多会话正式入口

只从 integration/lifeworkshop 发起新任务，先查 board、task 与 events。按 [并行操作规范](PARALLEL_DEVELOPMENT.md) 在本机共享任务池认领，工作树只交付范围内的提交，集中同步文档。K48 属于启用新协议前的引导任务，按旧任务登记和本地分段快进完成；K49 与 K50 已使用新协议完成独立提交、审查、集成与验收。下次不再复用这些目录开发。外部安全快照分阶段保留，未删除已有文件或分支，未推送。
