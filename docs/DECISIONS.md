# 决策记录

只保留影响后续选择的取舍。历史动机无依据时写“观察到的约束”。新决策追加编号、日期、状态、证据、代价、替代和回退，不改写旧结论。

## D01 · 2026-12-26 · 本次采用

长期记忆与操作规则随 Git 工作树维护。入口只索引，CURRENT_STATE 交接，专题文档保存行为与证据，技能保存方法。理由是多个模型可直接读取，减少反复发送聊天历史。代价是收尾需校对事实；context.cjs 只能发现结构漂移。当前不引入 RAG、数据库、常驻服务或额外账号。若检索成本经多次交接证明仍高，先量化漏读与查询成本再评估。

## D02 · 2026-12-26 · 本次采用

使用仓库内 .agents/skills 和标准 SKILL.md 元数据。依据 [Codex 官方说明](https://developers.openai.com/codex/skills/)。不依赖个人安装状态，其他客户端手动按索引加载。没有自动执行或权限强制，文档检查是显式命令。可撤回本批文档和检查工具，不涉及业务数据。

## D03 · 2026-12-26 · 观察到的约束

主轴存在世界坐标与屏幕坐标两层，参见 [交互](INTERACTION.md)。Overlay 页面像素层绘制刻度与日期，连线也单独绘制。保留分层可避免粗细跟随 zoom 和双重刻度。若合并图层，必须先验证四档定位、选中线宽、日期与触控命中。

## D04 · 2026-12-26 · 测试策略

先利用已有 Node、TypeScript 和 Edge/CDP，保留旧脚本作为排查资料。优先纠正过期断言，再决定是否需要跨引擎工具。代价是尚无稳定跨浏览器视觉基线。后续判据见 [测试手册](TESTING.md)。

## D05 · 2026-12-26 · 主题画布与人生时间线

作品沿用分栏设置与蓝图。放回人生时间线时只创建摘要和同栏目作品引用，避免将照片、视频和每一站都写入事件。依据见 StudioTools 的 PinBoard、TimelinePage 和 [数据合同](DATA_MODEL.md)。代价是摘要文字不自动更新，删除作品后只剩摘要，旧版或追加恢复可能缺作品。回退时先导出含媒体的作品与完整备份，旧客户端不要保存包含扩展属性的新作品。

## D06 · 2026-12-26 · 单条同步记录上限前置校验（DeepSeek，K11）

Worker 已对单条变更设置 5,000,000 字符硬限。本次不改 Worker/D1 协议、Dexie schema 或媒体存储架构，而把同一限制作为客户端写入合同：共享稳定序列化与长度判断；`runSync` 在联网前识别超限本机变更并给出明确错误、不上传任何改动；主题画布保存时阻止数据增长到超限，旧版本已超限的数据只允许严格变小的精简，以便删减媒体后恢复同步。代价是即使未启用同步，一个栏目的全部作品也只能在此上限内保存；超过时须压缩或移除照片/视频。若产品需要更大的单栏目作品，后续应单独评估把内嵌媒体迁到 `assets/blobs` 或由 Worker 支持分块，不能在本次修复里夹带迁移。

## D07 · 2026-12-26 · 追加恢复的副本与引用语义（DeepSeek，K02）

merge 的“恢复副本”保持当前库的选择性：现有工作空间、事件、素材、画布与个人设置不被覆盖，备份的工作空间/栏目获得新 ID 后追加。每个被恢复的栏目把自己的 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*` 设置复制到新栏目键；画布 ID 和艺术方案 ID 只在该栏目设置内使用，保留可让画布内部父子/连线/方案选择自洽。外部关联必须重映射：事件、素材、人物、重要事件等新 ID 同步到事件字段、卡片 `source`/`fileIds`、艺术方案 `photo`/节点 `asset`/`overrides`；找不到目标的引用不保留旧 ID，以免误连当前库里碰巧同 ID 的记录（人物/事件引用卡片会回退为自身的展示内容）。

市场安装历史随 merge 追加为新的安装副本，收藏按包名去重合并，分类、模板与图标引用指向恢复出的新记录；安装 `stamp` 对齐本次恢复时间。`lifeBirthday` 是全局个人设置：目标库没有时采用备份值，已有值时保留当前值；主题、相机等设备偏好与活动视图不导入。备份格式、表结构、replace 的整库还原与 Worker 协议均未变。代价是重复 merge 同一备份会产生多套恢复副本（符合追加语义），且跨设备偏好不随备份迁移。K02 的修复已由内存替身回归与真实隔离浏览器 IndexedDB/画布渲染验证；含 Blob 的整份导出文件导入、连续两次 merge 仍属补充测试范围。

## D08 · 2026-12-26 · 主题作品摘要入口唯一性（DeepSeek，K12）

沿用 PinBoard 现有“一个作品一条入口”的交互，不把它改成多入口管理器。`studioId` 仍为事件的可选属性；复制摘要时清除副本的该属性，使其成为独立普通事件（正文与样式作为用户数据保留，不自动重写描述文本）；在 store 关联事务内阻止同栏目同画板的第二入口，并提示先解除已有入口。代价：历史重复数据不会自动清理，用户需通过现有 PinBoard 逐条解除；若未来产品要支持多入口，必须同时调整 store 约束、PinBoard 管理与数据/交互文档，属于复杂交互决策需先确认，而非静默放开校验。

## D09 · 2026-12-26 · 设置内素材引用采用统一派生扫描（DeepSeek，K13）

主题画布/时间轴设计的图库素材引用继续保存在原 settings 结构中，不写回面向事件的 `assetRefs`，也不为它们虚构事件 ID。新增纯 `findSettingsAssetUsage` 作为删除保护、孤立素材清理和图库提示的唯一规则：server/store 删除前在事务内重扫当前 settings，UI 用现有 `liveQuery` 读取同一函数结果。该方案不改数据模型或历史数据，代价是删除操作与设置变化时需扫描相关设置；若后续设置体量显著增大，可单独评估持久化引用索引，但须处理历史回填与迁移，不在本次普通 Bug 修复中引入。

## D10 · 2026-12-26 · Studio 外部更新采用重载与乐观版本检查（DeepSeek，K14）

在既有整栏目数组存储方式下，不引入实时协同/CRDT 或同步协议改造。采用：Studio 通过 Dexie `liveQuery` 感知同一 IndexedDB 的外部写入并重载完整最新行；本地保存串行，并在同一读写事务内比较“保存前快照”与当前行，若已被外部改动则拒绝本次保存、重载并提示。相比尝试合并两个任意画布数组，这保证不静默覆盖且不破坏现有 undo/画布格式；代价是外部更新会清空旧撤销/选择，冲突时需用户重新确认后在最新版上操作，且整行仍是最后写入保护而非字段级合并。若未来要真并发字段合并或双端在线协作，应作为架构任务另行确认。

## D11 · 2026-12-26 · 删除栏目/工作空间时清理栏目归属设置（DeepSeek，K07）

删除栏目或工作空间视为删除该容器的业务内容：在既有删除事务内同时移除每个被删栏目的 `studio.v1.<id>`、`axis.art.v1.<id>`、`people:<id>`、`profile:<id>`；其它栏目及全局市场/模板/分类/活动偏好不受影响。全局素材库中的素材/Blob 不因 settings 清理而强制删除，仍由用户在图库管理，避免误删可能被其它内容使用的素材；删除事件已有的孤立素材规则仍受 K13 保护。这样避免私有内容残留及继续进入备份/同步，但不自动回收所有可能不再使用的媒体；若未来需要“删除并清理未使用素材”，应另做显式影响范围与确认流程。

## D12 · 2026-12-26 · 事件到画布“独立副本”的快照边界（DeepSeek，K05）

StudioBox 的“事件·添加独立副本”是画布内容的持久快照，而非事件完整克隆：复制标题、字形、正文、日期、`specialConfig.fields` 中可在卡片展示的字段和图片封面（从图库 Blob 经既有 `readMedia` 压缩为 data URL 后内嵌）。不复制事件 ID/摘要 `studioId`、标签、分类引用、心情、模板绑定或源事件关联，也不复制视频等卡片不能持久承载的内容；需要后续跟随原记录时用“引用原记录”。代价是副本增加内嵌图片体积、与原事件后续修改脱钩；这符合快照与绑定分离，避免隐式双写。如果未来要完整事件克隆或原图无损转存，应作为独立数据功能定义并处理媒体去重/配额。

## D13 · 2026-12-26 · 单一结构化状态源与轻量任务认领（DeepSeek）

复用现有 Markdown 专题文档保存说明/证据/历史，在其上增加 `docs/project-state.json` 作为唯一机器可读索引（功能状态、代码模块、任务/接受标准/依赖/真实提交、当前焦点、发行、决策编号）并由现有 `scripts/context.cjs` 增加 status/tasks/task/features/feature/lookup/claim/release；不再建第二套任务表或管理站点。任务沿用 K01–K19 编号，完成状态与 KNOWN_ISSUES 一一对应。认领是轻量协作约定而非分布式锁：同一状态文件同时只允许一个进行中任务，跨模型按 model 限制认领；并行 Agent 使用独立 worktree/分支和不同任务，状态合并由集成人处理。未配置自动调度，waiting_model 仅表示待指定模型，不表示已通知。此方案能防重复和交接漂移，但并发认领的强一致协调仍需未来外部调度/锁系统；当前不引入依赖/RAG/MCP/多智能体框架。

## D14 · 2026-12-26 · 共享任务池的原子锁、租约与并发边界（DeepSeek，升级并替代 D13 的单进行中限制）

D13 的“单一 in_progress + 直接 JSON 认领”升级为共享任务池：运行状态保存在 Git common dir 的 `lifeworkshop/state.json`，`docs/project-state.json` 是其镜像。所有写操作用同目录原子 `mkdir` 互斥锁串行化，临时文件 rename 落盘，锁超过 30 秒视为残留可恢复；任务认领带 4 小时租约（`LW_LOCK_TTL_MS` 可调），允许 `heartbeat` 续租、中断后过期接管并保留 progress/events。允许不同任务并行，但 claim 检查依赖 completed、模型推荐、进行中任务 files 重叠；`worktree <ID> <model>` 在认领后创建独立 `.worktrees/<ID>` 与 `task/<ID>` 分支。并发可靠性边界是同一本地仓库及其 linked worktrees（共用 Git common dir）；不同机器/克隆仍需通过 Git 推送同步镜像、合并队列与人工协调，未声称分布式锁。未配置自动调度/跨模型直接调用。

## D15 · 2026-12-26 · 审查/合并队列、Skills 与暂缓统一 MCP（DeepSeek）

任务状态扩展为待分析、待认领、进行中、阻塞、等待审查、等待合并、已完成、已暂停；`progress` 和 events 增量记录，状态转换要求真实提交证据，完成通知写 dependency.completed，接口/冲突/交接用 message 事件。Skills 复用现有 lw-workflow/lw-handoff，新增 lw-takeover、lw-claim、lw-review-merge 固化接管、认领、审查合并。现阶段以可执行的 Node CLI 为共享接口；不同客户端可运行同一脚本，无需引入 MCP 服务、RAG、多智能体框架或额外依赖。若未来有不能执行本地脚本的客户端或需要跨机器自动调度/可视化看板，再评估 MCP/外部服务，先记录需求与安全边界。模型推荐可 `reassign` 动态调整，但 GPT 不可用时 DeepSeek 不强行认领超出能力的高风险任务。

## D16 · 2026-12-26 · 先完整版：集中模块注册元数据，暂不做多变体（DeepSeek，K21）

用户明确暂缓 full/lite/专项/自定义构建与运行时隐藏，先维持一个完整版，以低风险渐进方式降低耦合、提高内聚。第一切片把模块的 id、路由、标题/副标题、图标名与导航元数据集中到 `src/modules/registry.json`，`src/modules/registry.ts` 作为唯一页面组合根映射组件；`App.tsx` 路由与 `AppShell.tsx` 标题、桌面导航、手机主导航排序/文案/图标均由同一注册表派生，删除三处手工重复列表，保持原有全部 13 个页面模块（含事件内容详情）与完整功能。此阶段仍静态导入所有页面、Vite 仍是单一完整包，不声称已实现代码剔除、多变体、运行时开关或 store 解耦；下一步应先做 store/domain 边界和消费接口，再考虑惰性/多变体。注册表以 JSON 数据 + TS 类型约束为契约，新增 Node 回归验证唯一路由、顺序、文案和主入口，防止重构漂移。

## D17 · 2026-12-26 · AI 回复导入先标准解析、再最小安全修复（DeepSeek，K22）

`parseAiReply` 先做 BOM/空白清理、Markdown 围栏识别和回复中成对 JSON 对象提取，再只调用 `JSON.parse`；只有标准解析失败时，界面才进入 needs-repair/parse-error 并允许一键修复。修复管线每一步仅处理确定类别的语法问题：移除 JSON 字符串外/非法转义前多余反斜杠、去注释、转义字符串内原始换行控制符、去对象/数组尾逗号；JSON 合法时任何步骤都不执行，因此合法 `\\n`、`\\uXXXX`、`\\\\` 及用户正文原样保留。YAML 作为旧入口和后置兼容回退，不先于 JSON。失败保留 textarea 原文，错误带中文说明+原回复行列/字符位置+技术细节；截断等无法安全还原的情况不擅自补全/截断数据。Canvas `draftFromData` 在任何写入前显式校验 cards 对象结构、唯一 ID、parent 存在和循环依赖，再由原 `readBoard` 验证完整蓝图；导入入口 `draft` 签名保持，旅程轴/数据结构不变。实现只在解析库/助手 UI/回归测试，不改 DB/备份/同步/模块注册。

## D18 · 2026-12-26 · 人生树 AI 局部增量与工作台撤销/重做（DeepSeek，K23）

选中现有节点后提供六种局部动作（扩展分支、完善当前、拆解目标、学习路线、优化结构、补充说明）。提示词自动包含选中 nodes 的 id/title/icon/parent/祖先/直接子节点，勾选“正文、日期和字段值”后才包含这些内容；默认要求 AI 仅返回独立 fenced JSON 中的 cards 变更，只有需求明确写“删除/移除”才允许 remove。对已选动作启用 scopeRootId：新增必须归于选中子树，修改/删除不得越界，禁止经 AI 删除当前选中根节点（可直接在画布删除）；树的默认增量同模式更新只用 placeNewNodes 在父节点附近放置新增节点，不移动原节点，自由塑形新节点写 manual，原树所有未涉及字段/位置保持。跨模式/新作品仍使用原 layout。预览显示新增/修改/删除数量与原差异；删除需 confirm，取消不应用/不改数据库。原“另存副本”保留，另提供 apply 回调把增量写入当前作品并记录原 undo 快照。Studio 撤销/重做使用当前作品的 Project 历史/未来栈，新的编辑清空 redo，外部更新/保存冲突/切换作品清空两栈；仅内存有效，重新打开后从已保存内容开始，不保证跨重载撤销。此阶段不改 DB schema、布局算法主题渲染/折叠/语义缩放，后续 K24–K27。

## D19 · 2026-12-26 · 画布结构配置与跨场景 AI 能力（DeepSeek，K28，补充要求）

人生工坊是综合可视化创作平台，人生树只是 `Board.mode` 的一种结构；主题 `Style/skins` 与结构分离。当前实际结构为人生树（hierarchy/parent/子树）、时间轴与自定义轴（timeline/custom-axis，日期或顺序）、旅程轴/故事册/成长路线（顺序）、自由画布（自由空间）与星系图（放射）；铁路轨道等是主题表现，思维导图/知识关系图等未来结构未实现。现有画布已有公共底座：统一 Studio 编辑器负责选中/拖动/缩放/复制/删除/保存/history/素材/撤销 redo，readBoard/blueprint 校验与坐标/主题，AI 导入容错/statistics 共用。

K23 的六个局部动作与 `scopeRootId` 子树校验曾偏人生树；K28 新增 `canvasProfiles.ts` 作为结构能力配置，集中每个现有 mode 的 summary、scope（人生树 subtree，其余 selection）、promptRules、example 与 actions。AI 助手按当前作品 `mode` 动态生成提示词/示例和动作：层级结构允许扩展分支/拆/学习路线并强制新增归属子树；时间轴/旅程/故事/成长/自定义轴/自由/星图仅修改选中节点并允许新增相关卡片，不强制 parent、唯一根、树形层级或单一顺序语义；类型仍由原 Board/Card/readBoard 校验，不新增 schema。新增 scopeStrategy="selection" 仅约束既有节点修改/删除在选中节点，新增可无 parent；树 subtree 保持 K23 原行为。`nodeOnly` 动作对非节点隐藏，公共完善/说明仍可用于所选卡片。主题渲染与布局算法没有并入 profiles 重写；后续 K24–K27 必须按结构能力配置/参数复用公共能力，禁止只服务人生树，未实现的未来结构不标记完成。

## D20 · 2026-12-27 · 时间轴统一导航：真实相机/原生滚动与今天坐标（DeepSeek，K29）

时间轴导航不复刻内容、不模拟 CSS 位移：横向仍由 `camera.panX/zoom` 驱动真实世界坐标，纵向仍由 `VerticalTimeline` 原生 `scrollTop` 驱动真实 DOM。新增 `timelineNavigation.ts` 把两者归一成 `{contentSize,viewportSize,offset,maxOffset,progress,viewportRatio}`：横向内容范围是真实时间轴 AXIS（2000–2100 世界坐标），视口尺寸 `viewportWidth/zoom`，导航偏移用视图世界左缘减轴起点；纵向是原生 `scrollHeight/clientHeight/scrollTop`。只有内容大于视口才显示共享 `TimelineNavigator` 的 track/thumb；缩放只改变 ratio（最小可点宽度24或触控44），拖动只换算 offset -> 真实 camera panX 或 scrollTop；方向箭头/方向键一步为视口12%，按住320ms后以视口68%/秒 rAF 连续移动，pointerup/cancel/blur/边界停止并 commit；Home/End 到边界并禁用对应箭头。横向导航 footer 占据布局空间；它出现/消失改变 viewport 高度时 ResizeObserver 不取消纯高度变化的 locateToday 动画，避免定位中途被自身 UI 打断。纵向导航 rail 是原生 scroll 的旁列，不覆盖内容；切换方向的日期锚点由横向中心/纵向最上可见日期传递，纵向 settle 多帧后定位锚点，用户 pointer/wheel/touch/key 接管时取消后续锚定。今天：`useTodayKey` 每分钟/focus/visibility 更新真实 localDateKey；横向在真实 `camera.panX+dateToAxisX(today)*zoom` 画全高细线（z3 在卡片z4后）及小型高对比标签（屏幕空间不随缩放变形，范围外贴边并在定位时钳制），纵向在日期分组中按日期倒序插入独立“今天”行而非叠在卡片上；TodayControl 复用原按钮，横纵均定位今天，定位后不改任何事件/布局/数据。主题皮肤/卡片渲染/事件存储/云同步未变。
## D21 · 2026-12-27 · 展示方案以版本化可选配置扩展现有 presentations，展示模式复用同一画布（DeepSeek，K30）

不建立第二套时间轴或事件副本。沿用原 `PresentationRecord` 和 `presentations` 表，通过可选 `display` v1 及 collectionId/timelineViewId 渐进扩展，旧记录/内置方案无需迁移。展示模式是 `/timeline?mode=showcase` 的同一 `TimelineCanvas` 呈现分支：隐藏编辑工具、事件检查器、纵向增改按钮，桌面/手机进入按钮独立，返回移除查询参数；没有复制相机/拖拽/横纵渲染逻辑。草稿在父级仅用于实时预览，不写库；另存/复制总是生成新 id 并绑定当前时间轴，保存当前只更新草稿对应的自定义 id，内置方案不可覆盖。默认方案是每 collection 的 settings 映射，不覆盖其他时间轴；进入展示时优先按默认解析，实际活动 id 仍沿用原 store 设置。视觉新增参数用纯 `normalizePresentation` 解析版本化默认值；内容筛选只过滤渲染数组，隐藏描述/日期/图片只影响显示；原始事件引用/日期/坐标/图片关联不写。布局变化只切换原 `timelineOrientation`（展示方案状态），关闭未保存的编辑预览恢复进入前方向。高级效果有边界：横向卡片位置/间距不改（保持已保存排版，密度通过原内边距生效；gap 在纵向生效），特殊事件卡保留其专属构图；内容文字隐藏针对普通文本卡，不改数据。未来扩展在 display.version 下迁移，保留旧字段兼容。
## D22 · 2026-12-27 · 记录页日期选择改为原生纵向滚动 + 固定高度虚拟月份轴（DeepSeek，K31）

现状审查：事件记录页 `JournalPage` 的“记录”主日历是自定义月格（原有左右按钮/横向触摸换月），是本次连续滚动目标；`EventDialog` 主日期仍是原生 input[type=date]，未改其新增/编辑存储流程。新 `JournalCalendar` 使用真实 overflow-y:auto 原生滚动容器驱动固定的 2000-01..2100-12（1212个月）虚拟轴，不拦截 wheel/touch，不模拟滚动；每月份固定 360px 高、仅挂载可视窗口加减1个月的 overscan（通常3–6个月），末尾加小于一屏的尾部可滚动空间以便最后一个月能对齐到顶部。滚动事件 rAF 节流更新两个 state；顶部标题用视口顶部内 64px 的阅读线所属月份，不依赖最后一帧/逐月 observer，故连续滚轮/惯性时仍与真实 scrollTop 同步。日期仍由 `monthCells` 的本地年月/本地 Date 计算（无 UTC 字符串偏移），复用原来的天格、事件标记、照片、选中高亮和 `show(date)` 打开记录表单。今天/年月跳转只改变 scrollTop，不写 selectedDate；月份快捷跳转用 Dialog 的年份/月份 selects。页面外容器 overflow hidden，滚动仅 calendar 内、overscroll-behavior:contain、touch-action:pan-y、-webkit-overflow-scrolling:touch；旧的左右按钮/水平滑动手势移除。

## D23 · 2026-12-27 · 全览/演示采用纯投影与单写相机，放弃延时补偿（DeepSeek，K32）

K32 查实两个独立根因。Timeline：固定卡片模式的相对日期锚点屏幕偏移不随 zoom 缩小，旧 Overview 将其当可缩放世界坐标，低 zoom fit 计算把轴和卡片推出视口。Studio：退出后 ResizeObserver 将全屏→编辑的负尺寸差加到已恢复相机，旧 rAF/70ms/330ms 多个写者互相补偿，无法保证最终值。

决定：Timeline 把渲染实际公式抽成 `timelineOverview.ts` 的 free/fixed 纯投影，Overview 临时使用 free-scale 并按实际可见卡片+轴完整边界二分 fit，保留 `.08` 可读下限与居中提示；不持久改 fixedCardZoom 偏好、不重投影/不写事件坐标。Studio 相机以同步 `camRef.current` 为权威，React state 镜像，所有写入统一 `commitCamera`；模式用单调 `modeTransactionRef`，layout effect 在最终 DOM 上 fit/恢复一次，ResizeObserver 只记录尺寸且仅普通编辑无恢复事务时中心补偿。删除 pending/post-exit/timer/transition 补偿，不删除业务逻辑；为直接模式切换只在 Studio.tsx 内加临时切换条，不改公共组件/CSS。

拒绝方案：为 Timeline 继续调小 zoom 或增加 padding（固定偏移常数不消失、文字不可读）；在 Overview 保留固定屏幕卡片再移动事件位置（污染用户数据/坐标语义）；为 Studio 新增更多延迟、观察器排除列表或给每个定时器再加一次恢复（仍多写者、依赖调度）。平滑 CSS/rAF 动画也退出恢复正确性路径，当前暂不实现，未来只能是独立视觉层。

验证边界与后果：接受桌面真实 Edge+390×844 模拟的数学/交互/恢复证据；不据纯函数或编译通过宣称动画/真机完成。移动模式栏右裁切、旧 navigation smoke 间歇、纵向 Timeline 不自动 fit、默认卡重叠、非编辑中 resize/模式中刷新缺专项等登记 KNOWN_ISSUES。用户已完成最终审阅并原则上通过：K32 任务最终 `completed`，`STABLE` 仅用于已验收的 Timeline Overview 与 Studio 模式恢复/ResizeObserver 事务范围；其他模块与上述遗留不自动 STABLE。用户明确禁止 commit/push，阶段 A/B 与状态收口仍未提交；任务 `commits:[]` 采用具名用户批准未提交交付的 completionEvidence，不把 completed/STABLE 写成已发布或已有交付提交。

## D24 · 2026-12-27 · Explore 先交付只读真实聚合与内存主题预览（DeepSeek，K36）

Explore 首批实现不新增/修改 Dexie、D1、同步、备份或删除协议。前置高保真评审明确主题通用成员关系是尚未实现的数据能力，回收站与跨端冲突未定，因此不把 Collection 当主题、不复制内容建假模型。`explore.ts` 的 Theme/Member仅UI内存契约；真实数据源只读当前栏目事件、importantEvents、全局assets/assetUrls与现有 studio.v1 settings作品。搜索/排序/六视图/预览关联全部基于这些真实refs；空库保持空态，不填虚构内容。重命名/删除仅操作预览，并明确原件不受影响。可写能力仍沿用原记录/Studio编辑器。若未来持久化，先完成此前报告的数据边界评审及备份/同步兼容，不把本D24当持久化方案。

## D25 · 2026-12-27 · K38 先本地持久化 Explore，不借机重构原件生命周期（DeepSeek）

采纳 K37 修订第一阶段：Dexie v11 新增两张本地表，主题/关系写入通过 Repository，K36保留 UI；只承诺主题及关系自身的归档、软删除、恢复与墓碑。asset/plan 的无 workspaceId 按现有产品明确为全局可见资源，仅用户显式选择后关联并记录 global 来源，不将其当权限或自动成员；event/work 当前归属必须等于主题空间。原件硬删除不改，关系失效诚实展示；只追加素材用途引用保护避免误清理。不同步、不改 D1/Worker、不做备份 v6、不引入作品迁移或权限系统。本任务不得把本地保存或旧备份说成完整数据安全交付。

## D26 · 2026-12-27 · 测试治理先统一规范与可审计运行，不引入新框架、不绕过失败（DeepSeek K40）

保留脚本型Node断言、CDP/Edge、现有npm scripts，不引入Vitest/Playwright/ESLint依赖；以TESTING为唯一标准、runner保留完整报告、CI分层verify先于Windows浏览器和交付候选包。CI暂不含已知A类CSS回归的polish诊断，是明确范围而非通过；远端未验证不写绿。无实际部署目标故不新增发布动作，正式发布保持人工。该工程决策不改产品数据/架构/功能。
