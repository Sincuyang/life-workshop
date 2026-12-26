# 验证手册

测试状态以 [当前状态](CURRENT_STATE.md) 为准。本文件规定如何验证，矩阵未执行的部分是计划。

## 本地工具选择

| 现有能力 | 使用边界 |
|---|---|
| Git | 必用。先取 HEAD、状态、目标文件差异。git diff 不显示未跟踪内容。若基线已脏，记录改前摘要或散列。仅回退自己明确新增的片段。 |
| Node、TypeScript、React、yaml | 项目已有。context 检查、逻辑回归、静态 SVG 验证无需新包、浏览器或云账号。 |
| Windows PowerShell + Edge + CDP | 已有 12 个 ps1，直接用 DevTools 协议检查浏览器。需要本地开发服务器、可用调试端口与隔离用户目录。先核对 K01。 |
| Chrome DevTools | 检查层叠、布局、触摸和性能时可用。Edge 已能提供同类调试，当前不需要再装 Chrome。 |
| Playwright | 当前仓库与全局 npm 顶层未见。不新增。需要多引擎持续集成、可靠触控序列或自动像素比较时再评估独立测试依赖、浏览器下载和维护成本。 |
| MCP | 本次未发现独立 Playwright 或 Chrome DevTools MCP。已有浏览器操作能力与本机 Git 足够，接手时重新枚举。仅在现有手段无法复现且权限明确时评估，勿连接真实用户调试配置。 |

## 分层检查

1. 工程资料改动跑 `node scripts/context.cjs check` 和 `node scripts/context.cjs audit`。前者检查索引、相对链接、Skill 元数据与段落、具名路由、数据库和备份版本标记。后者做静态扫描，输出需人工判断，不能验证事实语义或自动更新文档。
2. 业务改动跑 `npm test`。scripts/regression.cjs 用 TS 转译和注入依赖验证日期、缩放、聚合、日历、模板、蓝图等；同步部分是模拟，不访问生产。K11 的回归检查单条记录恰好 5,000,000 字符允许、+1 字符拒绝、旧超限行只允许变小，并让 mock Worker 按真实上限拒绝，验证客户端在联网前报出明确错误且不推进基线；K12 纯逻辑断言检查复制摘要移除 `studioId`、原记录不变、冲突只匹配同栏目同画板。随后 `scripts/restore-regression.cjs` 用内存表替身调用真实 `restoreBackup` 逻辑，覆盖 K02 的设置复制、ID/引用重映射、安装历史、旧库保留与 replace；它不打开浏览器数据库，真实 IndexedDB/Blob 验收仍须另行执行。单独跑 `npm run typecheck`。涉及打包时 `npm run build`，保留现有 dist 可改用 `npm run build -- --outDir artifacts/context/build-check`。
3. 时间轴再跑 `node scripts/timeline-contracts.cjs`。转译真实 CardLinks 并用 React 静态渲染，检查屏幕投影、日期、线宽与边缘接触。覆盖 6 宽度 × 4 跨度 × 2 尺寸模式 × 2 选中状态 × 3 位置。输入为构造坐标，不能替代真实拖动。路径格式更换时核对断言。
4. DOM 交互。先检查脚本是否清数据、写文件、用到固定端口、依赖初始样例或旧定位器。开 `npm run dev`，确认终端端口和进程归属后在第二个 PowerShell 中执行，例如 `.\scripts\fixed-cards-smoke.ps1 -Url http://127.0.0.1:5173/timeline -CaptureArtifacts`。这是候选命令，不保证现有脚本全部可用。部分脚本直接导入 /src 模块，不能用生产 preview 替代。只运行自己启动的隔离浏览器，顺序执行，避免端口冲突。如复用先前开发服务，发现连续失败可先保留证据再用自己启动的新 Vite 进程复验。失败先检查脚本假设、HMR 和控制台。
5. 真机与发布按需。改 Android 或缓存时分别测新装、升级、断网刷新与版本标识；不在个人真机卸载应用。改备份或同步时使用合成数据、模拟端点和两个全新配置目录。

## 浏览器自动化矩阵与验收计划

固定 Asia/Shanghai、zh-CN、DPR 1、同一浏览器版本和字体。规划使用测试配置冻结日期至 2028-02-29；不能冻结时用明确输入日期，今天相关断言从本机动态计算。准备两个栏目，含普通文字、长截图、同日两项、跨日假期、重要事件、空栏目。逐条记录预期、实际、环境、失败证据。

| 编号 | 用例 / 候选脚本 | 验收与证据 |
|---|---|---|
| T1 | zoom-visibility、fixed-cards；在左中右滚轮、双指放缩、极限往返 | 非边界保持锚点误差 ≤1 CSS px；边界保持轴可见；固定卡片尺寸稳定；仅一套 data-screen-tick 与 data-screen-scale-label |
| T2 | smoke、card-library、card-forms；点按、超阈值拖动、取消、放到轴外和日期上、拖节点改时 | 合法操作仅产生预期事件；普通位移和改时分别比对日期；取消后无意外写入；重载验证位置与日期 |
| T3 | data-today-button 和“回到今天的时间跨度”；逐档选择并打断动画 | 等最终相机稳定，再测居中误差 ≤1 px、日期范围及上次选择。竖向核最近日期、跨日和清除过滤 |
| T4 | data-event-connector；选择、拖动、纯图换封面、同日、多卡聚合 | 按实际未聚合事件核数量；用 getScreenCTM 和 path 端点换算到屏幕，与同一 viewport 的日期和卡片边缘比对，容差 1 px。选中线可见且无重影 |
| T5 | mobile-first、typography；390×844、844×390、767/768、1024×768、1440×900，鼠标和触屏交叉 | 检查工具条、弹窗、素材箱、底部安全区和键盘；无截断、不可达、误触；真机结果单列 |
| T6 | content-engine、special-events、important-events、important-layer-modes、download | 核模板发布后实例独立、重要层显示和筛选、下载入口。下载链接可见不代表 APK 已验证 |
| T7 | 主题画布/创作空间 · scripts/studio-smoke.cjs | 标准模式：12 个入口、三种组织方式、主题轴顺序、总时间线横竖轴回跳、图层、手绘、多选、复制、媒体、刷新及超长标题保存被拒且本机数据未改变。`spaces` 模式：人生树、引用、其它创作空间入口、时间轴设计与刷新。单项断言以脚本为准。 |

### 创作空间回归

本地开发服务运行于 127.0.0.1 端口 5173 时，使用 Node 20 的标准入口 `node --experimental-websocket scripts/studio-smoke.cjs`，输出在 `artifacts/visual/studio-after/`；扩展入口 `node --experimental-websocket scripts/studio-smoke.cjs spaces` 调用 `creative-checks.cjs` 覆盖人生树、引用、其它创作空间与时间轴设计，输出在 `artifacts/visual/studio-spaces/`。脚本新建独立 Edge 临时目录、使用随机调试端口，只操作本次实例的合成数据。可通过 EDGE_PATH 指定浏览器。失败时保留 failure.png，核对文件时间区分旧失败。标准模式末尾会新建空白画布、加入文本并把标题事件设为 500 万字符，断言出现“未保存”、受控输入恢复旧标题且 IndexedDB 行长度不变（K11）。K09 记录标准/扩展模式都曾间歇失败于截图、合成 WebM readyState 或树拖动；重跑通过也不能自动关闭，不得用删断言或无条件重试换绿。baseline 参数只在开始 UI 变更前使用，采集 1440×900 和 390×844 大厅。

`scripts/creative-checks.cjs` 只是被 `spaces` 入口 require 的检查模块；直接 `node scripts/creative-checks.cjs` 会打印正确入口并以退出码 2 拒绝空跑（K10 已修复）。播放回忆等待已改为条件轮询（直到出现 `2 /` 后暂停），拖动 press 增加短让帧，截图失败错误包含名称和耗时（K09 诊断增强，但间歇问题未关闭）；见 [KNOWN_ISSUES](KNOWN_ISSUES.md)。

脚本控制 DPR 1、Asia/Shanghai，日期用固定输入，触屏用 CDP 模拟。视口检查覆盖宽 390、767、768、844、1024、1440，未覆盖所有尺寸与输入设备组合。媒体测试采用合成 Canvas 图片和短 WebM，只能证明测试浏览器能读取该样例。真实拍摄视频、软件键盘、安全区、Android 返回键和生产同步需要另外验证。

### 备份追加恢复回归

`npm test` 的第二段是 `node scripts/restore-regression.cjs`。它在 `Map` 内存表上注入真实 `restoreBackup`，用合成备份包含两个画布、卡片事件/人物/素材/作品引用、`axis.art.v1.*`、人物、档案、市场安装、生日、失效引用与孤儿栏目设置；断言 merge 后新栏目键与引用正确且既有数据保持，replace 仍还原备份。运行退出 0 且输出 `Backup merge settings, reference remapping and replace regression passed` 才算通过。修复前的旧实现对该回归失败于人物设置缺失。此脚本也导出合成备份数据供真实浏览器检查使用，直接运行仍只执行 Node 回归。

本地 Vite 在 127.0.0.1:5173 时，执行 `node --experimental-websocket scripts/restore-browser-smoke.cjs`（可用 `EDGE_PATH` 指定 Edge）。它新建随机调试端口和临时浏览器配置，不读取日常浏览器数据；通过应用真实的 Dexie 数据库与 `restoreBackup` 执行 merge，检查新栏目/事件/人物/画布/艺术方案/市场副本，再实际打开恢复的画布断言 6 张卡渲染且无运行时异常，通过时输出 `REAL_BROWSER_RESTORE_CHECK_PASSED`。当前合成备份的素材只有元数据、没有 Blob；没有点击备份页的文件导入，也未覆盖含真实媒体的导出文件、连续两次 merge、大数据或中断。需要发布级确认时，用全新隔离配置按 UI 导入实际导出文件并复核，禁止使用日常配置或真实用户库。

### 项目管理、共享任务池与任务认领回归

`npm test` 最后运行 `node scripts/project-state-regression.cjs`（v2）。它校验 `docs/project-state.json` schema 2、模块/文件/文档引用、依赖、真实 Git 提交、决策/事件引用及 activeTaskIds；验证 `lookup`、两个不重叠任务可并行认领、修改重叠文件拒绝、重复/未过期锁拒绝、模型不匹配拒绝、progress 留证并续租、租约过期后接管保留进度、释放恢复原状态、状态审查/合并合法流转与非法流转拒绝、事件关联 commit、自然语言 intake 拆分/风险/推荐模型及新增 pending_analysis 任务、坏引用被校验发现。并发部分在临时根目录由 4 个真实 Node 子进程同时 claim 同一 K09，仅 1 个成功；随后在临时共享状态 release。成功输出 `Project-state v2 validation, lookup, atomic parallel claim, model routing, lease takeover, progress, messages, review/merge flow and intake passed`。`node scripts/context.cjs check` 同时验证 JSON、AGENTS 索引、10 个 Skills、链接与 schema 标记；业务正确性仍由对应业务测试证明。

真实共享状态冒烟（不属于重复 npm test，验证后已恢复无锁基线）：两并发 `context claim` 分别认领不重叠的 K09/K01 均成功；`progress K01 deepseek` 写入说明与 gitHead，`heartbeat K09` 延长租约，`events K01` 可读 claimed/progress；释放两者回到待认领。另执行 `context worktree K01 deepseek` 实际创建 `.worktrees/K01` 与 `task/K01` branch，`git worktree list` 两条工作树，release 后清理测试 worktree/branch/prune。没有改动业务源码；测试事件和激活锁已从 docs 镜像与 `.git/lifeworkshop` 清理，最终状态无进行中任务。

### AI 创作助手格式导入回归

`npm test` 最后运行 `node scripts/assistant-import-regression.cjs`。它通过现有 TypeScript 转译加载纯解析器与 `assistant.ts`，覆盖 ChatGPT 式 Markdown JSON 代码块/前后说明、DeepSeek 式前后文字、多代码块只选数据块、豆包式 Markdown `\[`/`\]` 反斜杠、Gemini 常见注释/字符串内换行/尾逗号、BOM/CRLF/空白；验证合法 JSON 转义保持不变、修复预览不改变原文、失败仍带位置和原文、cards/ID/parent/循环校验、更新保留 parent 等。成功输出 `AI assistant import formats, safe JSON repair, Chinese diagnostics/positions, card graph validation and legacy extraction passed`。

真实 UI 冒烟需 Vite 127.0.0.1:5173：`node --experimental-websocket scripts/assistant-browser-smoke.cjs`。它使用临时 Edge profile 打开创作空间 AI 助手，先粘贴截断 JSON 断言中文错误/位置/一键修复失败仍保留 textarea，再粘贴含 Markdown 转义与尾逗号的代码块，点击修复得到 2 张卡片预览，创建画布并核对 IndexedDB 中 parent 与正文 `回忆 [青春]` 正确，通过输出 `AI_IMPORT_BROWSER_CHECK_PASSED`。未对真实用户库操作，未覆盖所有模型真实回复变体；自动测试覆盖的是合成代表格式。

`node --experimental-websocket scripts/studio-links-smoke.cjs` 同样需要本地 5173 与临时 Edge。它经真实 store/Dexie 建画布摘要并复制，检查原/副本关联、第二入口拒绝、解除后重新关联与最终单入口；通过输出 `STUDIO_LINKS_BROWSER_CHECK_PASSED`。随后同一脚本验证 K13：被 `studio.v1.*` 画布卡片/附件或 `axis.art.v1.*` 背景/节点引用的素材不能 `deleteAsset`，库/Blob 仍存在；无引用素材可删；`deleteEvent` 不清理 settings 仍引用的孤立素材；访问图库页断言显示具体引用来源且删除按钮禁用。通过输出 `ASSET_USAGE_BROWSER_CHECK_PASSED`。最后验证 K07：新建工作空间/栏目及事件、四类栏目 settings 后删除栏目/工作空间，断言四个键与事件/容器消失且其它栏目 settings 保留，输出 `COLLECTION_DELETE_BROWSER_CHECK_PASSED`。这是针对数据/状态的隔离浏览器检查，未覆盖所有视觉或旧重复摘要数据迁移。

同一脚本的 K05 快照片段创建带合成 PNG 图库封面的真实事件，在 Studio UI 素材箱切换“事件”并进入独立副本模式，等待带“封面加载中”的项就绪后点击加入画布；断言落库卡片无 `source`、`photo` 为 `data:image/webp;base64,...`、正文和结构化字段完整且画布显示标题/正文，输出 `EVENT_SNAPSHOT_BROWSER_CHECK_PASSED`。纯逻辑断言在 `scripts/regression.cjs`，不依赖浏览器；不覆盖不可解码/超大图片的所有边界。

`node --experimental-websocket scripts/studio-sync-smoke.cjs` 是 K14 的定向严格检查：独立 Edge profile/IndexedDB 打开画布后直接更新同一 settings 行模拟同步落库，等待编辑器自动采用远端改名/新卡并显示提示，再通过真实受控输入保存本地改名，确认最终本机名称与远端新增卡同时存在，输出 `STUDIO_SYNC_REFRESH_CHECK_PASSED`。它不等同于真实 Worker/两设备端到端，但覆盖 Studio 对同一 IndexedDB 外部写入的刷新与不再用旧数组覆盖；K14 改动触及 Studio 运行路径，另跑标准 `studio-smoke` 检查保存、编辑和媒体回归。

## 视觉回归计划

先修 K01，再复用支持 CaptureArtifacts 的脚本或 CDP 截图。将测试数据、时钟与主题固定；等待字体、图片解码、动画和布局稳定。每个场景保留亮暗、普通与选中截图，覆盖时间轴交界、横竖切换、长图、树节点和市场预览。使用 `artifacts/visual/<基线或候选>/<用例>-<尺寸>-<主题>.png`，旁存 Git 标识、未提交改动、浏览器、DPR 与复现步骤。该目录被忽略，跨机交接必须另给可用的脱敏附件。

首次由集成人确认基线。相同环境并排看全图和关键区域，核对 DOM 尺寸、截断、端点、遮挡。出现差异保存前后图与原因。不可用候选直接覆盖基线，禁止隐藏核心区域来消除差异。当前无自动像素比较门禁。后续若启用截图差分，先重复采集同版测噪声，再定阈值；可读性与误触仍要人工判断。

### 人生树 AI 局部增量回归（K23）

`assistant-import-regression.cjs` 现追加局部逻辑：`selectedContext` 未勾选时不含正文只给结构、勾选后才含字段；在既有树插入 MySQL→实践两层子节点，断言统计新增2/修改0/删除0、父引用正确、新增坐标有限且不压旧节点、原节点坐标不变、输入 Board 未被修改；仅修改节点说明计数1且保留 parent；对选中子树外的新增/修改/删除均拒绝，禁止删除选中根节点；允许删除选中子树中叶子并列出 removedCards。

真实 UI 冒烟需 Vite 127.0.0.1:5173：`node --experimental-websocket scripts/life-tree-ai-browser-smoke.cjs`。临时 Edge 从模板创建人生成长树，鼠标选中“学习”节点，确认六种局部动作/上下文提示词含独立 json 代码块与选中 id，模拟 AI 在选中节点下新增 MySQL→SQL 实战两层节点，断言预览统计和保留位置、应用后 IndexedDB 写入、撤销/重做、刷新重开仍存在。再选中 MySQL，模拟删除子节点 SQL 实战：预览删除1，confirm 捕获文本含节点名，取消时数据不变；确认后删除落库，撤销恢复。通过输出 `LIFE_TREE_AI_BROWSER_CHECK_PASSED`。这是桌面合成样例，不代表阶段二至五的聚焦/折叠/语义缩放/自动布局/进度/千级性能已实现。
### 统一画布结构配置与跨场景 AI 回归（K28）

`assistant-import-regression.cjs` 现加载 `canvasProfiles.ts` 并遍历现有 8 个 mode：每 profile 必须有唯一 actions、提示规则、有效 example，example 实际交给原 `draftFromData/readBoard` 通过；人生树 scope=subtree，其余 selection，未知结构走 unknown/selection 不让树规则泄漏。时间轴：选中 a 下可无 parent 新增 c、旧节点坐标保持，修改/删除别的原节点 b 被拒；自由画布同样可无 parent 新增相关卡。原有 K23 子树与删除根拒绝断言保留。

真实 UI 需 Vite 127.0.0.1:5173：`node --experimental-websocket scripts/canvas-ai-browser-smoke.cjs`。临时 Edge 从快速开始创建时间轴，选中“第二站”，断言只显示3个时间轴适配动作、局部提示词说明 selection 范围、不含树形单根规则、要求日期格式；模拟 AI 新增无 parent 的相关事件，统计新增1，应用后 IndexedDB 中无 parent、日期正确、旧节点坐标保持；输出 `CANVAS_AI_BROWSER_CHECK_PASSED`。`life-tree-ai-browser-smoke.cjs` 继续验证树六动作子树行为。测试人工合成，不代表聚焦/折叠/语义缩放/智能布局/进度/性能已实现。
### 时间轴双向导航回归（K29）

`npm test` 最后追加 `node scripts/timeline-navigation-regression.cjs`：纯函数验证视口完整时隐藏导航条、内容滚动归一化 clamping、水平 camera 的 offset 映射往返、缩放改变 viewportRatio、方向步长和边界、真实日期→NAV 坐标/范围外钳制。输出 `Timeline navigation math passed...`。

真实 UI 冒烟需 Vite 127.0.0.1:5173：`node --experimental-websocket scripts/timeline-navigation-browser-smoke.cjs`。临时 Edge（禁用后台节流）创建隔离测试事件、使用现有 TodayControl/导航；覆盖完整概览隐藏→点击今天动画真正居中并显示；今天标记坐标/文案/在卡片后/指针 none；缩放两档后 thumb 比例；横向拖动期间 camera 实时改、释放稳定、卡片/屏幕刻度位移与 panDelta 一致、远距离快速跳；方向单步/按住连续/释放后无残余动画帧；End/Home 边界与箭头禁用；时区切换+focus 让今天日期自动变；窗口 1440→1100 resize；横向切纵向保留锚点日期，原生 scrollHeight/scrollTop thumb/拖拽/按住下箭头/End边界；纵向 TodayControl 定位独立今天行；切回横向保留纵向可见日期；最后 390×844 触控模拟断言箭头≥44px、轨道≥44px、touch-action none、导航条在视口下方不覆盖。成功输出 `TIMELINE_NAVIGATION_BROWSER_CHECK_PASSED`。这是桌面+模拟手机，不是实体 Android/平板真机；未对上千事件做性能测量。
### 个性化时间轴展示方案回归（K30）

- `npm test` 现包含 `node scripts/presentation-schemes-regression.cjs`：旧方案无 display 原值/不改输入、fallback 布局、v1 合法值/非法值修复和数值钳制、JSON round-trip、五个风格模板及各自 theme/background 差异、collection/view 作用域和默认回退、只读 category/event include/exclude 过滤不改原数组、主题/纯色/渐变/图片背景计算与缺图回退。
- 真实 UI：Vite 127.0.0.1:5173，`node --experimental-websocket scripts/presentation-mode-browser-smoke.cjs`，隔离 Edge 临时 profile。先验证原编辑模式可见工具栏并实际点选一张卡片选中成功。打开编辑内展示工作室→新方案草稿（切纵向）仅本地预览、数量不变→关闭取消后恢复原横向；再从独立“展示模式”入口进入，确认 URL mode=showcase、编辑工具栏/事件检查器/移动编辑栏不渲染而原时间轴 viewport/卡片存在。
- 浏览器实际创建 A「简约现代 · 清晨」：草稿改名/模板/纯色背景期间 store 数量和 active 不变，showcase 根 presentation-id=draft、背景即时可见；保存当前后生成新 id、collection/view 绑定、display version/preset/layout/背景/相关字段检查。再从 A 预调 magazine+vertical“另存为新方案”生成 B，A 的 JSON 完全未变。继续把 B 草稿改成 album、渐变、菱形/极简轴/线式今天、卡片细边/间距20、只显示两个事件、隐藏描述和日期（预览期间 store 旧 B 不变），保存当前仅更新 B，A 保持原样；检查垂直卡数量2/无描述、边框/密度、原生节点有横向预览 diamond、今日行无胶囊、渐变背景。事件原表写入新标题并刷新 store 后 B/A（切回 A）均显示最新标题且两种配置无变化。
- 复制 B→C，改名、关闭展示图片并保存，只改 C；关闭未保存背景色预览后 C 仍为已保存渐变，原事件字段快照一致。删除 C 后事件总数/字段不变，A/B 配置完全一致。切换 A 后恢复横向、A 的纯色背景、主题轴色、全部内容和最新事件；默认设为 B 但当前保持 A，退出、刷新带 showcase URL 后完整配置/事件筛选/默认 B 仍恢复且自动选择 B（纵向）。390×844 模拟触控：showcase 栏内按钮/select≥44px、无横向页面越界、可横向滚动；打开工作室无横向溢出且有名称/保存/另存控件。点击返回编辑后 URL 清空、展示栏和 data-showcase 移除、原编辑界面恢复。成功输出 `PRESENTATION_MODE_BROWSER_CHECK_PASSED`。
- 最终：`npm test` 全通过、`npm run typecheck`、`npm run build`。真实浏览器是桌面 Edge+390×844模拟手机，不是 Android 实体机；没有对背景图片上传后的视觉效果做浏览器端到端（纯函数 URL 分支通过、UI 资产选择器存在），也没有长列表/大量方案性能基准。
### 记录页连续日历回归（K31）

- `npm test` 新增 `scripts/calendar-regression.cjs`：2000–2100 全月轴 index/反向/边界非法值、中文月份标签、跨年相邻月、2000/2028 闰年29天与2027/2100非闰年28天、每月天数/周排列/日期唯一、月份枚举钳制、滚动阅读线跨年与 2100 末尾钳制、虚拟可见窗口 overscan/首尾边界/最多只挂少量月份。
- 真实 Edge：Vite 127.0.0.1:5173 + `node --experimental-websocket scripts/journal-calendar-browser-smoke.cjs`，隔离临时 profile、Asia/Shanghai。桌面1440×900先验证初始标题=今天月、native scroll 初始今天月对齐、scrollHeight覆盖完整月轴、仅挂载3–6个月且连续、旧左右 `.journal-icon` 按钮消失；直接滚动跨2024/2025/2026/2027/2099/2100边界并逐项断言标题/挂载月与 scrollTop 一致且不改变选择。真实 CDP 鼠标滚轮 deltaY +520 向下（移动超过80<1000px，约1–4月）和 -520 向上均正常、外页 windowScroll=0；标题按真实 scrollTop 的阅读线计算。
- 快速跳转 UI 选2028年2月：标题正确、scrollTop=月索引*360、只渲染29个日期（最后2028-02-29、无02-30），相邻2028-01/2028-03都存在且连续。点击闰日打开原 `[data-journal-editor]`，录入标题/描述并保存，store 新事件 date=`2028-02-29`、数量+1；再次点击同日编辑标题保存，数量不变、日期不变。保存后日期保持选中并有记录标记。点击“今天”不打开编辑器、2028闰日选择不丢失（回跳后仍 aria-pressed=true），今天格可见且未被误选/aria-pressed=false；明确点击今天日期格才选中并打开当日表单，Escape关闭正常。
- 桌面后切390×844移动模拟并启用触控：滚动区高度>250、touch-action pan-y、overscroll contain，天格高度≥38；用 `Input.dispatchTouchEvent` 真实滑动（非只检查CSS）向上使 scrollTop增加>40、反向滑动使其减少>20，标题随新位置同步，windowScroll=0。成功输出 `JOURNAL_CALENDAR_BROWSER_CHECK_PASSED`。辅助截图：artifacts/visual/journal-calendar-initial.png、journal-calendar-leap-february.png、journal-calendar-mobile.png、journal-calendar-mobile-scrolled.png。桌面与移动是Edge+CDP模拟，不是实体设备；未做帧率量化，虚拟窗口限制DOM但不等同真实机性能保证。