# LifeWorkshop 高保真设计与现有工程映射审查报告

**评审建议：可以分批实施视觉基础、首页和现有资料浏览改进。暂缓一次性切换五入口、开放持久主题写入和全局回收站。** 前两项可以在现有读写路径上验收。后三项分别依赖旧入口安置、跨类型成员关系、可恢复删除及跨端一致性。Timeline 与 Studio 的第一批改动应限于编辑器外围。

本稿供人工决策。唯一交付为本文。静态审查不含构建、运行应用、数据库操作、云端请求、迁移、部署或版本提交。以下实施和回滚步骤均为未来计划。

## 1. 当前工程结构与技术栈

### 1.1 基线与证据

- Git 根为 life-workshop，分支 dev/deepseek，HEAD 为 a2581c0。审查开始时已有 30 个工作树变更条目，含 K32、K33、两份设计前置文档及未跟踪组件。HEAD 单独检出无法重现此基线。未来实施先确认集成基线中包含 CanvasModeBar、canvasModes、timelineOverview、ArtLibrary 和对应测试。
- 独立目录的 LifeWorkshop.html（SHA-256 前 12 位 08654c30e010）与 LifeWorkshop-Design-System.md（c9c53b6d470a）是本次视觉依据。已核读 HTML 中的样式、示例状态、页面函数、事件处理与内嵌资源引用。原型为单文件、内存状态、示例图片。正式项目不依赖该文件。
- 前置产品依据为 [Explore 与 Library 设计](Explore%20与%20Library%20产品结构及内容关系设计.md) 和 [全局信息架构映射](LifeWorkshop%20全局信息架构与现有工程映射报告.md)。工程约束见 [AGENTS](../AGENTS.md)、[正式设计规范](DESIGN_SYSTEM.md)、[产品边界](PRODUCT.md)、[架构](ARCHITECTURE.md)、[交互](INTERACTION.md)、[数据合同](DATA_MODEL.md)、[功能清单](FEATURES.md)、[决策](DECISIONS.md)、[测试](TESTING.md)、[已知问题](KNOWN_ISSUES.md)、[当前状态](CURRENT_STATE.md)、[交接](HANDOFF.md) 和 [项目状态](project-state.json)。应用代码和当前渲染分支优先于早期概述。
- 本次不将项目状态摘要里的“正在执行 K33”作为进行中证据。状态命令同时显示当前无进行中任务，K33 为下一候选。K32 的验收范围见 CURRENT_STATE 开头，K33 局部播放记录见 HANDOFF 末尾。

| 本文标记 | 确切含义 |
|---|---|
| 已经实现并验证 | 正式工作树存在，且有指向该具体行为的既往验证或验收记录。仅适用于记录中的设备和范围，本轮未重跑 |
| 已经实现但尚未充分验证 | 可定位正式调用链，现有证据不足以覆盖目标状态或三端 |
| 部分实现 | 已有部分能力，仍缺关键场景、对象或状态 |
| 尚未实现 | 审查范围内没有对应的正式业务闭环。原型演示不计为工程实现 |
| 需要进一步确认 | 依赖产品取舍、数据范围或真实端验证，无法从静态代码确定 |

### 1.2 运行与持久化链路

| 层 | 工程事实 | 集成边界 |
|---|---|---|
| 启动、平台 | [package.json](../package.json) 声明 React 18、TypeScript 5、Vite 8、React Router 7，另有 PWA 和 Capacitor 7 Android；[main](../src/main.tsx) 引入全局 CSS，使用 BrowserRouter | 保留网页深链、应用壳返回与缓存行为。原型 go() 切内存页不能替代路由 |
| 路由与导航 | [App](../src/App.tsx)、[注册清单](../src/modules/registry.json)、[模块解析](../src/modules/registry.ts)、[AppShell](../src/components/AppShell.tsx)；13 个注册模块，12 个有导航项，另有 2 个兼容跳转 | 功能注册、导航分组、一级入口各自表达；继续由同一注册源生成导航，避免第二份手写路由数组 |
| 组件与视觉 | Tailwind 3、[语义配置](../tailwind.config.ts)、[index.css](../src/index.css)、Radix Dialog/Slot、CVA、Lucide、局部 CSS | 原型全局元素规则、内联 onclick、innerHTML 和背景图拼图均限定于设计样例。沿用 React 组件、现有事件处理和真实素材解析 |
| 状态与数据 | Zustand [store](../src/store.ts) 协调编辑、选择及写入；[types](../src/types.ts)、[db](../src/db.ts) 定义 Dexie 4、数据库 schema v10；部分设置用 liveQuery 或 localStorage | 对象 ID、栏目作用域、事务、加载完成条件和写入顺序属于业务约束。切换布局不能触发业务保存 |
| 传输与恢复 | [CloudSyncRuntime](../src/sync/CloudSyncRuntime.tsx) 在 App 层随 ready 工作；[同步客户端](../src/sync/cloudflare.ts)、[Worker](../cloudflare-sync/src/index.js)、D1 与 Workers KV；[完整备份 v5](../src/backup.ts) | 页面切换不重复挂载同步。现有备份、追加重映射、覆盖恢复与增量协议均是发布前检查项 |

### 1.3 五个决定实施顺序的差异

1. **入口重排**。原型桌面横向五入口，手机五项底栏。正式版桌面侧栏可折叠，手机底栏含记录与工作空间。强行替换会掩盖日历、栏目和管理页。
2. **样式作用范围**。原型青绿色浅色、统一元素尺寸；工程有亮暗语义变量与局部专用样式。统一按钮尺寸可能改变画布测量、遮挡控制和触控命中。
3. **内容组织**。原型在数组上统一查询和加主题；工程按实体、栏目和设置键保存。缺通用主题关系及跨类型查询范围。
4. **删除与恢复**。原型保留对象并切换 bin 标记，工程有真实级联删除、孤立文件清理和远端删除传播。仅加回收站按钮会产生不可恢复损失。
5. **专业编辑语义**。原型以胶卷和手账表达浏览方向。工程已提供真实日期投影、相机、节点图、模板和作品引用，且全览与演示权限不同。原型只能指导外围视觉。

## 2. 五大模块现状映射

### 2.1 Home · 首页

**已经实现但尚未充分验证**。入口 / → [DashboardPage](../src/pages/DashboardPage.tsx) → [buildHome](../src/lib/home.ts)、useTodayKey、ProfilePanel、ImportantEventsDialog、Dialog。useAppStore 提供当前栏目、事件、重要事件、素材、引用和临时图片地址。

- 现有日期、添加照片、写一条、精彩瞬间、那年今日、最近记录与计划均保留。普通记录按栏目，计划还包含全局重要事件、重复纪念与期限规则。原型 home() 直接按日期排序并取若干条，无法覆盖这些业务条件。
- Tailwind 容器、lg 分栏、移动照片横滑与放大预览、窄屏计划跳转已有实现。原型大图、近期列表与主题封面可逐块替换外围；主题无真实数据之前保留现有回忆模块，不用虚构主题填空。
- 现有照片入口检查类型及每张 25 MB 限制，调用 openPhotoEvent 进入事件编辑。增加“仅存资料库”时应显式分流到 importAssets。原型的临时 URL 不能作为持久地址。预览允许封面裁切，查看原图保留全图。

### 2.2 Timeline · 时间线与记录

**已经实现并验证**仅覆盖 K32 横向全览投影与恢复等已验收范围，K33 另有历史 Edge 播放路径。新工具布局和端间一致性为**部分实现**。

- /timeline → [TimelinePage](../src/pages/TimelinePage.tsx) → [TimelineCanvas](../src/features/timeline/TimelineCanvas.tsx) → TimelineSvg、TimelineScaleOverlay、EventCard 家族、CardLinks、TimelineNavigator、VerticalTimeline、MobileTimelineControls。TimelinePage 根据选中事件的 studioId 和栏目核对作品入口，异步后再核对选择。保留 /timeline?mode=showcase。
- /journal → [JournalPage](../src/pages/JournalPage.tsx) → JournalCalendar、卡片预览、日期和日记编辑；/events/:eventId → EventContentWorkspace。事件、活动区间、重要事件、时间视图、普通展示方案、艺术轴方案与作品照片投影各有来源。不能把原型“按日浏览”当作完整记录页。
- 保留缩放锚点、平移、定位今天、日期往返、卡片拖动和缩放、节点改时、聚合、批量整理、横竖切换及模式恢复。原型 axis() 等间距排列，zoom 改列宽，无法取代 coords、相机与刻度。
- 样式由 index.css、TimelineNavigator 的 timelineNavigator.css、cardArt.css、lifeCards.css、bondCard.css、IdentityCard.css、materials.css、toolbox.css 及 ArtDesk 的 artDesk.css 等共同决定。横轴触屏有独立控件，竖轴使用另一条布局链。按日模式和胶卷仅可作为额外浏览提议。
- [工作树实际渲染](../src/features/timeline/TimelineCanvas.tsx) 中横向全览使用 CanvasModeBar，展示有自有 data-showcase-bar 与方案选择器。正式设计文档中的共享模式条描述不能推导出两个页面所有模式都用同一个组件。

### 2.3 Explore · 探索

独立一级入口、主题生命周期及六视图持久联动为**尚未实现**。基础关系为**部分实现**。当前无 /explore 正式路由、专属 React 页面、样式或移动抽屉。

- 可复用 [EventRelations](../src/features/timeline/EventRelations.tsx) 的关系展示、TimelineViewsDialog 的筛选思路、AssetLibraryPage 的文件选择、JournalCalendar、Studio 作品入口和 SearchPage 定位。已有关系源固定为事件，目标为事件或栏目。TopicCreator 创建的是作品，WorkspaceManagerDialog 管理的是归属容器。
- 原型 explore() 使用封面、回忆墙和六个页签。目标依次为概览聚合、时间只取有日期成员、相册合并直接与间接来源、内容支持文档与记录、计划复用已有日期和完成规则、画布按稳定作品身份打开。原型“内容”只筛日记，“相册”只筛照片，正式版还要考虑视频与附件。
- 未来先用只读可见内容选择验证空主题、同名、未分类与跨范围约束。持久主题未通过数据评审前，避免上线可写入口。桌面拖放必须有点选路径，手机优先选择、搜索和批量操作，支持触控滚动。

### 2.4 Studio · 创作

**已经实现并验证**仅覆盖 K32 相机恢复等既往验收项和 K33 记录的艺术轴播放步骤。完整移动整合为**已经实现但尚未充分验证**。

- /studio → [Studio / Editor](../src/pages/Studio.tsx) → TopicCreator、LifeTree、CreativeSpaces、StudioBox、StudioTools、StudioLine、Assistant、CanvasModeBar、ArtLibrary、ArtDesk。按栏目载入 settings 的 studio.v1.<栏目 ID>，作品内容、卡片、连线与局部布局保存在该栏目作品列表。useSources.resolve 解析事件、人物、照片等；独立副本走快照。
- 原型 studio() 只呈现首件作品与引用卡。保留大厅、多作品、主题轴、自定义轴、自由画布、树、素材箱、图片裁剪、连线、锁定、组合、撤销重做、属性面板、摘要入口、导入导出、助手和演示。纸张肌理与倾斜卡片仅用于展示预览，不能叠加到真实节点 transform。
- [studio.css](../src/pages/studio.css) 的 scene、leaf、tray、aside、camera 各有定位与手势；topic.css、spaces.css、assistant.css 和 index.css 的模式控件叠加。窄屏 700px 规则调整属性面板，非编辑根为 fixed、100dvh、z-index 49。保留 commitCamera、模式事务、ResizeObserver 补偿和切换条。新外壳不得触发反复重挂载或改写作品。

### 2.5 Library · 资料库

文件管理**已经实现但尚未充分验证**。跨类型聚合与反查**部分实现**，全局回收站**尚未实现**。

- /library → [AssetLibraryPage](../src/pages/AssetLibraryPage.tsx) → store 的 assets、assetRefs、assetUrls、db.settings 的 liveQuery 及 [assetUsage](../src/lib/assetUsage.ts)。已有导入、图片/视频/文档/附件分类、未使用筛选、元信息编辑、引用跳转、下载和删除保护。现有名称编辑在失焦时提交，批量模式切换要避免隐式重复保存。
- Tailwind 两列、sm 三列、xl 四列，宽屏详情侧栏与小屏底部详情分支已有基础。新图墙可先复用文件查询；保留非图片文件类型、错误图、长名称、无结果与安全删除说明。多选状态用稳定 ID，过滤或切换范围时明确保留或清除。
- [SearchPage](../src/pages/SearchPage.tsx) 对应 /search，已有事件、素材、栏目、工作空间检索、标签、收藏及定位。原型 results() 的一层关联检索与 graph() 的使用位置可借鉴。对作品、主题、已回收来源和权限的查询仍缺合同。/content-library 管理字段选项，/materials 管理分类、模板与本地工坊，二者保留独立用途。

### 2.6 全局外壳与邻接入口

[AppShell](../src/components/AppShell.tsx) 保留 Ctrl/Cmd+K、桌面折叠偏好、工作空间与栏目选择、EventDialog 和 WorkspaceManagerDialog。手机现有首页、记录、时间线、资料库、工作空间。目标五项为首页、时间线、探索、创作、资料库。先为记录保留一步直达并验证工作空间入口，再切换。横轴触控沉浸下应通过现有工具区或退出恢复全局入口，避免悬浮按钮抢手势。

另保留 /insights、/backup、/sync、/download，/categories 和 /templates 继续分别转向 /materials?tab=categories 和 /materials?tab=templates。入口可以分组，旧路径、查询参数、浏览器前进后退及深链需留用。搜索选择结果后返回应保留筛选和滚动。
## 3. 新旧 Design System 对照

对照原型 CSS、独立规范第 2–4 节、[正式规范](DESIGN_SYSTEM.md)、[基础按钮](../src/components/ui/button.tsx)、[对话框](../src/components/ui/dialog.tsx)。以下是映射建议，不改变正式规范。

| 项目 | 工程当前值或实现 | 设计参考与安全落点 |
|---|---|---|
| 色彩 | 浅色 primary 217 64% 43%，背景 220 15% 98%，前景 222 24% 15%；暗色 primary 215 84% 73%。Tailwind 用 hsl(var(...)) | 原型主色 #116C5D、背景 #F6F7F5、正文 #203734、辅助 #5A716A、选中底 #E0EEE8、危险 #A23A32。先仅映射外壳局部语义角色。原 HSL 通道不能直接填十六进制。深色方案另验 |
| 字体字号 | 系统中英文字体栈、等宽数字、Tailwind text-sm 等，RoundDate 专用 | 保留字体栈。对比页面 30/24、区域 21/19、卡标题 16、正文 15、辅助 13px。正文行高 1.6 仅在阅读区试用；卡片、刻度及测量文本保持原度量 |
| 间距 | Tailwind 间距和局部 px 混用，控件尺寸参与视口计算 | 以 4px 为基础，邻接 8、卡片 12–16、区块 20–28、章节 36；原型也有 10/18px。先统一列表和壳层，画布 inset 依实测 |
| 圆角、阴影 | --radius 为 0.7rem，按钮 rounded-lg，Dialog rounded-2xl、shadow-2xl，画布按方案绘制 | 候选操作 12、内容 14–18、封面及弹窗 20–22px。普通卡细边框，浮层或悬停轻阴影。禁改用户保存的圆角、阴影和皮肤 |
| Button | CVA 含 default、secondary、ghost、destructive；默认及图标 36px，小号 32px | 复用变体、disabled、asChild、焦点。新增触控尺寸需局部选择，目标热区至少 44px。紧凑工具条先测量容量，避免统一 min-height |
| Input | 页面自有原生 input/select/textarea，部分 onBlur 提交 | 共用标签、提示、错误和只读外观；保留输入法组合、日期、文件 accept、多选、校验及既有保存时机。原型上传只生成临时 URL |
| Card | 首页照片、文件网格、EventCard、Studio leaf、模板实例各有职责 | 只共用封面、摘要、缩略图等阅读卡外壳。照片列表可裁切，原图与专业卡片按业务规则显示 |
| Modal | Radix Portal，居中、z-50、默认关闭按钮 32px | 保留焦点管理、可访问标题、Esc、返回焦点。局部调宽高和圆角。Portal 脱离页面祖先，须显式传递样式范围并测遮罩层级 |
| Drawer | AppShell 移动菜单、图库详情、Studio 属性面板各自控制 | 可提炼导航和普通详情的开关、返回、焦点。画布属性板需保留无遮罩操作与布局补偿，不能统一强制模态 |
| Bottom Sheet | event-entry、journal-sheet、图库移动详情各有定位和滚动 | 提炼普通选择器的标题、滚动区、安全底栏。长编辑沿用全屏变体，图库和日历保留原滚动及确认动作 |
| Navigation | 注册表驱动侧栏、移动主项和工作空间抽屉，画布有沉浸例外 | 原型顶栏和底栏用于信息层级，路由仍由 React Router 管理。五项主导航与完整功能菜单并存 |
| Icon | Lucide 线宽 1.8，内容允许 emoji 与专用 SVG | 复用图标库，普通导航约 20px，图标按钮有名称。原型内联 paths 不另建图标库 |
| Loading / Empty / Error | App 初始化 ready/error、图库筛选空态、Studio 保存失败/冲突有独立分支 | 区分初次读取、确实为空、筛选无结果、读取失败、部分成功、离线待传。保留可重试上下文，不将未加载当空集合写回 |
| 焦点、反馈、动画 | :focus-visible 轮廓 2px、按钮 ring、150ms 过渡，支持减少动画 | 原型焦点 3px、按钮 160ms，建议转场 160–220ms。先测对比度及键盘顺序，成功提示可短暂，错误常驻。K32 相机不加过渡或延时恢复 |

**CSS 检查顺序**：先记录入口根、Portal 挂载点、局部选择器、层叠顺序及计算样式，再对照 DOM 矩形、滚动容器和命中点。原型的 header、footer、nav、button、main、svg、.grid、.active、.row、.tile 都有全局含义；直接复制会影响 Studio 内部 header/footer、Tailwind 工具类和 SVG 实际尺寸。局部主题还需核对通过祖先继承的变量。禁止用全局通配、强制隐藏或更高层级遮罩掩盖差异。

## 4. 组件复用与整合清单

下表按具体责任分级，D 类是未来评审候选，E 类为视觉批次保护边界。相同组件的行为与外观可以分别归类。

| 级别 | 组件或文件 | 处理建议与验收点 |
|---|---|---|
| A 已符合，可直接复用 | Lucide 图标、系统字体、减少动画规则；Button 变体语义、Dialog 标题和关闭行为 | 沿用现有接口与无障碍名称；核对图标语义、焦点返回 |
| A 已符合，可直接复用 | lib/home.ts、useTodayKey、eventMedia、lib/assetUsage.ts、注册表解析和已有文件导入动作 | 保留读取和校验合同，验证摘要范围、媒体缺失回退与实际引用计数 |
| B 调整样式 | DashboardPage 照片条、计划摘要，AssetLibraryPage 网格与详情，SearchPage 结果 | 逐个替换阅读层外观；原查询、点击、滑动、预览和失焦提交不变 |
| B 调整样式 | AppShell 导航呈现、ui/button.tsx 的自选尺寸、ui/dialog.tsx 普通弹窗外观 | 保留默认尺寸和现有调用方，验证触控热区与图标文字换行 |
| C 统一封装 | 普通 Field、封面/缩略图、Loading/Empty/Error、快捷创建选择、使用位置列表 | 先写交互合同，至少两个真实使用点再提取。原组件持有提交、取消和重试动作 |
| C 统一封装 | 普通详情 Drawer 和短任务 Bottom Sheet | 共用滚动、焦点、背景隔离、安全区和返回规则，长表单按原编辑器处理 |
| D 重复实现待整合 | Timeline 自有展示条、CanvasModeBar、Studio 第二行切换；多个弹层标题/关闭按钮 | 只整合通用控制与语义，保留方案切换、模式事务、data-* 测试钩子。先证明三者事件与焦点兼容 |
| D 重复实现待整合 | SearchPage、AssetLibraryPage、StudioBox 的查找与筛选呈现 | 可复用查询输入、命中原因和空态。作用域、拖入行为、独立副本选择保留各自职责 |
| E 本批暂不改动 | coords、timelineOverview、TimelineSvg、CardLinks、RoundDate、EventCard、TimelineNavigator、StudioLine、Studio 的 scene/leaf/camera、lib/studio.ts | 属于坐标、媒体或手势合同，不套通用卡片。外壳变化也需测量回归 |
| E 本批暂不改动 | db.ts、store 的删除和事务、backup.ts、mergeSettings.ts、sync/*、Worker、主题模板与艺术轴持久化 | 另行评审版本、同步、备份和回退后才允许数据实施 |

## 5. 三端适配差距

| 设备 | 正式工程与原型差异 | 拟议行为与验收 |
|---|---|---|
| 桌面 1440×900、1280×800、1160×780 | 现有 md 侧栏、独立属性面板、工具条及滚动轨道；原型顶部占 76px、主区有限宽 | 普通浏览页可用顶栏和多栏；保留完整功能菜单、搜索快捷键和复杂编辑。画布视口按剩余实际空间计算。测鼠标滚轮、键盘、拖动越界、遮罩与侧栏折叠 |
| 平板竖屏 768×1024、横屏 1024×768 | 原型主要按宽度，工程 AppShell 对粗指针使用触控壳；资料库 xl 以下详情可走底部，Studio 面板另有 700px 条件 | 竖屏优先内容和侧抽屉，横屏按剩余宽度决定并排；图库可横滑、点选、批量整理。旋转保留草稿、焦点、选中、滚动和相机；测试触控笔、键盘与粗指针 |
| 手机竖屏 390×844、375×812、320×568 | 现有底部四主项加工作空间，事件与日记弹层规则不同。原型五项、顶部工具和批量栏并存 | 底栏切换前先确保日历和工作空间可达。相册多选、仅导入或附到记录、改日期、中文输入、取消、返回、错误重试都要单手可完成。批量栏避开底栏与键盘 |
| 手机横屏 844×390 | 原型高度 ≤500px 时顶底栏随页面滚动，时间线变胶卷。工程触控横轴有沉浸例外，Studio 双指和捕获由场景处理 | 横屏优先画面和精简工具区，保留时间定位、双指缩放、退出、模式切换和属性编辑。测旋转中断、系统返回、边缘误触、视口变高后的恢复 |

[useCoarsePointer](../src/lib/useCoarsePointer.ts) 默认只测粗指针，TimelineCanvas 传 true 同时覆盖宽度 ≤767px。AppShell 的 immersiveCanvas 条件还检查 /timeline 与 horizontal。原型断点为 760、1000 和低高度，工程另有 640、700、767/768、1024、xl 等规则。重点对照 760/761/767/768、宽屏粗指针和窄屏鼠标。布局宽度与输入能力应分别判断。

[index.html](../index.html) 已设 viewport-fit=cover，index.css 中 event-entry、journal-sheet、日历滚动区和 AppShell 安全区样式支持部分场景。安全区内边距并不能证明软键盘避让。逐端量取可见视口、输入框、保存栏和关闭按钮，检查返回先退输入或弹层、再退页面。原型 390px 截图及 CDP 路径不能替代实体 Android、平板与安装壳验证。

## 6. 现有业务功能保护清单

| 必须保留 | 静态依据 | 后续同数据验收 |
|---|---|---|
| 真实日期和坐标 | TimelineCanvas 的 beginPan、beginCardDrag、beginResize、beginNodeTimeDrag；coords 与刻度、连线共用几何 | 同日、跨月、闰日、固定卡与自由比例分别测试。移动卡片不改日期，调整时间只写目标记录；缩放锚点、连接线落点、今天定位、横竖滚动一致 |
| 三种模式权限 | index.css 中 data-canvas-focus 禁用事件卡命中，data-canvas-overview 恢复；K32 另有恢复事务 | 编辑工具可用，全览仍能正常拖动，演示只读可平移。退出、直接切换、旋转、空数据和大内容都验证，不能丢相机或误写位置 |
| Studio 完整编辑 | Studio.tsx、StudioLine、StudioTools、StudioBox、lib/studio、lib/studioLinks | 从旧作品打开，拖卡、缩放、连接、调属性、撤销重做、保存重开。引用变化跟随，副本独立，摘要重复添加被拦截 |
| 记录与媒体 | EventDialog、JournalPage、JournalCalendar、EventContentWorkspace、ImportantEventsDialog、AssetLibraryPage | 从日期、空白处、图库和首页开始；附件原图、文件类型、封面、心情、活动区间、计划完成、重复纪念与内容树不丢失 |
| 工作空间与组织 | WorkspaceManagerDialog、ProfilePanel、BondBook、CategoriesPage、TemplatesPage、MaterialsPage、ContentLibraryPage | 切换栏目后重新核验写入目标、视图、人物和作品范围；保留分类、模板发布与既有事件实例 |
| 本地与云端 | Dexie、store、CloudSyncRuntime、CloudSyncPage、BackupPage、backup、mergeSettings | 纯浏览、换肤和退出不增加业务记录或远端删除。保留冲突提示、文件传输、旧备份导入、追加与覆盖恢复、蓝图导入导出 |

## 7. 数据模型与交互兼容性

### 7.1 原型到工程的语义转换

| 原型做法 / 目标 | 判定与工程约束 | 安全整合方案 |
|---|---|---|
| items 单一数组、一个原件多处使用 | **部分实现**。事件、素材、重要事件、作品分别存储；历史画布可含内嵌图和独立快照 | Library 只聚合索引，按类型、作用域和稳定 ID 打开原编辑器。区分引用去重和文件字节去重。不得以标题、日期或 URL 合并已有记录 |
| 主题 t 数组，多重成员 | **尚未实现**。现有 ContentRelation 源为事件，目标仅事件或栏目；Collection 是归属边界 | 新主题只表达成员关系，允许零到多个，重复添加幂等。成员键至少区分主题、对象类型、作用域、对象 ID。方案属逻辑要求，未决定持久化表或键 |
| 归属、关联、展示独立 | **部分实现**。TimelineEvent 仍含位置尺寸；作品卡另有自己的布局，PresentationRecord 与艺术轴配置分存 | 视觉调整不重写时间和原件。原件修改沿 useSources.resolve 与真实媒体来源刷新；作品引用按栏目和作品 ID 定位，快照明确标为独立 |
| 移出、删除主题 | **尚未实现**。store.ts:1112 的 deleteCollection 会逐事件删除，再清关联和栏目设置 | 移出只解除直接成员。删除主题只回收主题和成员清单，其他主题、原件、作品保留。禁止映射到删除栏目或工作空间 |
| 图库先存无日期照片 | **已经实现但尚未充分验证**。store.ts:722 importAssets 在同一事务写 assets/blobs，attachAsset 防重复；TimelineEvent.date 必填 | 从原图库导入，之后关联日期事件。AssetRecord.createdAt 是导入时间，独立拍摄日期字段及补录语义**需要进一步确认** |
| 删除原件时保护引用 | **部分实现**。store.ts:818 的 deleteAsset 检查事件及设置引用；:856 的 deleteEvent 会清事件、素材关系、内容块、节点、活动区间和部分孤立素材及 Blob | 保持原删除入口的明确语义。可恢复删除须先实现依赖保留，列出影响与失败状态，不能先执行硬删除再显示撤销 |
| 全局回收站和恢复 | **尚未实现**。原型 bin/restore 只切内存布尔值，备份恢复及同步删除标志不等于逐项回收 | 先定义保留期、权限、引用占位、原位置缺失、离线并发和永久清理。回收后所有正常索引一致隐藏；恢复使用原身份，仅重连仍有效关系 |
| 间接来源与失效 | **部分实现**。CreativeSpaces 可提示原内容已移除。原型 through() 已排除 bin，graph() 保留回收来源说明 | 正常、已回收、失效、加载中和无权查看分别表达。只用可见有效记录计算相册。直接与随日记出现按素材 ID 合并。已回收依赖仍可阻止文件永久清理 |
| 全局搜索与批处理 | **部分实现**。SearchPage 的四类结果与 Timeline BatchPanel 各有范围，原型只做示例搜索和批量收藏、加主题 | 保留旧结果与定位，新增一层有权限的关联命中。循环引用按稳定键去重。跨范围清空选择，批量预览、部分失败重试和重复点击幂等 |
| 收藏与跨端 | **需要进一步确认**。DEVICE_LOCAL_SETTINGS 排除了 favorites、recentVisits、当前空间/栏目、相机等 | 首期注明设备范围。若需跨设备一致，另审同步筛选、既有收藏合并与旧端兼容 |
| 数据无损同步 | **部分实现**。现有本地先写，基线、游标、冲突暂停与媒体传输已存在 | UI 层沿用现有事务。禁止列表未就绪时回写空值、把筛选隐藏变成删除、把整行设置拆成无保护覆盖。真实多设备一致性待验 |

### 7.2 必须先走的数据评审

1. 核对 [mergeSettings](../src/lib/mergeSettings.ts) 中 studio.v1.*、axis.art.v1.*、people:*、profile:* 的按栏目重映射，检查作品 source、fileIds、studioId、封面、艺术节点资源和跨类型成员。原型 items、topics 各自都有数字 1，不能按裸 ID 做全局索引。
2. 核对 [同步记录范围](../src/sync/cloudflare.ts)、[单记录检测](../src/sync/payload.ts) 和 [Worker 校验](../cloudflare-sync/src/index.js)。一个栏目的作品共用一行，当前有稳定序列化比较与超限防护。5,000,000 是字符上限。避免把主题反查缓存或冗余原图写入同一行。K11 真实端到端仍待验证。
3. 创建、添加成员和回收分别明确事务失败语义。原件成功而关联失败时只重试关联。跨端删除对编辑保留待处理冲突。撤销、恢复与永久删除须有独立状态，验证旧端不会把保留中的对象当作可清理孤儿。
4. 备份兼容需覆盖旧格式 1–5 的既有读取、缺字段、追加 ID 重映射、覆盖恢复、媒体内容校验和旧端写入。任一新关系无法被正确导出、重连或安全忽略时暂停该写入功能。不能用恢复整库替代产品级单项撤销。


## 8. 冲突与风险等级

等级表示发生时的影响和实施门槛，不代表已发生故障。P0 阻断对应写入或发布，P1 阻断受影响模块切换，P2 可在隔离试点中调整。

| 等级 | 触发情形与后果 | 防护与停止条件 |
|---|---|---|
| P0 | 用 deleteCollection 实现删主题，或用 deleteEvent 实现回收。事件、附件或作品配置可能丢失 | 成员和原件删除分开；在回收、恢复、清理协议通过前关闭新破坏性操作 |
| P0 | 用跨工作空间查询生成图墙或关联图，泄露其他栏目的照片、标题和人物 | 明确工作空间、全局重要事件和无空间文件的可见规则，未知权限不展开。范围未确认前限原入口 |
| P0 | UI 重挂载触发空保存、旧版本覆盖、整行作品冲突、超限记录阻断同步，或恢复后关联指错 | 对比操作前后业务对象、引用和文件摘要；出现意外写入、无法恢复或未处理的覆盖即停止数据发布 |
| P1 | 直接替换导航，导致记录、工作空间、素材箱、下载、备份或快捷键不可达 | 逐条验证 13 个模块、2 个重定向及详情参数，保留原导航回退入口 |
| P1 | 复制原型 CSS，改变 SVG、工具条高度、层叠、点击或相机换算 | 局部外壳试点；出现拖动偏移、刻度重复、无法退出、只读误写或坐标漂移即回退外观 |
| P1 | K32、K33 文件同时改动或未跟踪依赖漏入基线 | 实施前确认完整基线和文件责任。仅撤回本阶段差异，禁止整目录替换 |
| P1 | 软键盘遮挡保存、弹层下方仍可拖动、底栏吞掉画布空间、触控横滚裁切退出 | 主路径任何保存、取消、返回不可达均阻断对应端切换 |
| P2 | 深色配色、长标题、缩略图回退、动画与示例有差异 | 按亮暗、对比度、无图和减少动画矩阵复核。影响可读性或操作可达时提升为 P1 |

## 9. 分阶段实施计划

**顺序调整**：保留六阶段。第一阶段确认导航合同和视觉试点，第三阶段具备真实 Explore 后才切换完整五入口。云同步与备份审查提前到第三阶段任何新增持久写入之前，三端验证贯穿每一阶段，第六阶段做跨模块复验。若数据评审未过，第三阶段只交付只读范围，第四、五阶段可独立验证外围。以下路径以项目根为准，拟新增位置均标为候选。

### 第一阶段 · 基础样式与导航兼容

- **页面、组件与文件**：全局 AppShell、Button、Dialog、导航注册。src/components/AppShell.tsx、src/components/ui/button.tsx、src/components/ui/dialog.tsx、src/modules/registry.{json,ts}、scripts/module-registry-regression.cjs。src/index.css、tailwind.config.ts 先作为对照。预计小到中范围，先在外壳局部试用。
- **保护与风险**：保留现有路由映射和主菜单，先做旧入口到目标入口的桌面与手机矩阵。主导航下的记录、栏目切换和完整功能菜单先可用。防止全局变量外溢、Portal 失色、画布被顶栏挤压。
- **验收**：见 10.1。**回滚**：关闭试点外观，恢复原导航呈现和默认变体，保留所有模块定义、偏好与历史路径。

### 第二阶段 · 首页和快捷记录

- **页面、组件与文件**：/、/journal、/library 的快捷进入，DashboardPage、EventDialog、JournalCalendar、图库选择器。src/pages/DashboardPage.tsx、src/components/{AppShell,EventDialog}.tsx、src/pages/{JournalPage,AssetLibraryPage}.tsx；src/lib/home.ts、src/store.ts 作为既有行为合同。预计中范围，新增菜单只调用已有入口。
- **保护与风险**：先区分仅存文件、附到已有事件、写新记录三条路径。保留栏目、预选日期、计划口径、相册滑动及校验。防止重复事件、取消后空写、切换范围后错存。
- **验收**：见 10.2。**回滚**：恢复原首页排列与单独按钮；已创建的真实事件、附件及图库文件继续由原路径读取，不执行清库。

### 第三阶段 · Library 与 Explore

- **3A 阅读层，中范围**：/library、/search、拟议主题只读预览。src/pages/{AssetLibraryPage,SearchPage}.tsx、src/lib/assetUsage.ts、src/features/timeline/EventRelations.tsx、src/pages/CreativeSpaces.tsx。先接真实文件、事件、作品只读投影和使用位置，沿用原详情与引用保护。
- **3B 数据与上线，大范围，另行授权**：拟新增 Explore 页面、主题选择与成员管理，注册表新增路由候选。需联合评审 src/{types,db,store,backup}.ts、src/lib/mergeSettings.ts、src/sync/{cloudflare,payload}.ts、cloudflare-sync/src/index.js，按评审结果确定是否需要修改。先做关联，再将可恢复删除独立评审与发布；两者不绑在一次切换中。
- **保护与风险**：保留未分类、零主题、原栏目和旧文件。主题默认范围待确认。防重复、误删、泄露、回收后错误聚合及追加恢复错链。正式五入口切换以真实主题页和旧入口可达为前提。
- **验收**：见 10.3。**回滚**：先关闭新增写入口和批量动作，再恢复旧导航及文件库视图。保留新增数据和兼容读取。若旧客户端会误删新关系，不允许直接降级写入，先使该能力只读并验证恢复路径。

### 第四阶段 · Timeline 外围整合

- **页面、组件与文件**：/timeline、/journal，src/pages/TimelinePage.tsx、src/features/timeline/{TimelineCanvas,MobileTimelineControls,VerticalTimeline,TimelineNavigator}.tsx、src/components/{CanvasModeBar,PresentationDialog,ArtDesk,ArtLibrary}.tsx。预计中范围，工具条、选择器和信息层先行。coords.ts、timelineOverview.ts、timelineNavigator.css 和 index.css 属重点比对对象。
- **保护与风险**：不替换真实卡片、刻度、导航轨道和渲染器。量取工具栏与视口的实际边界，防止横纵切换时命中偏移、重复控件和沉浸状态泄漏。
- **验收**：见 10.4。**回滚**：按工具条、选择器分别恢复原分支，沿用原相机和展示设置。不得使用原型 zoom 覆盖相机。

### 第五阶段 · Studio 大厅与编辑器外围

- **页面、组件与文件**：/studio，src/pages/{Studio,StudioBox,StudioTools,TopicCreator,CreativeSpaces,LifeTree}.tsx、src/components/{StudioLine,CanvasModeBar}.tsx、src/pages/{studio,topic,spaces}.css。预计中到大范围，先大厅封面，再属性面板与模式条，分批验收。
- **保护与风险**：保留 Studio 的作品读写、引用判定、手势和相机事务。防止卡片 transform 被覆盖、属性板抢拖动、旧快照回写和整行作品冲突。局部样式须限定大厅或对应模式根。
- **验收**：见 10.5。**回滚**：先恢复原属性面板、手势命中区和模式条，再单独撤回大厅外观。保留作品及模板原始格式，回退界面不重存作品。

### 第六阶段 · 同步、三端与全量回归

- **页面、组件与文件**：所有入口、/sync、/backup、/download，src/pages/{CloudSyncPage,BackupPage,DownloadPage}.tsx、src/sync/CloudSyncRuntime.tsx、src/backup.ts、src/pwa.ts、public/service-worker.js、cloudflare-sync/test/mock-server.mjs 及 scripts/ 下相关回归。预计验证范围大，生产协议改动需单独审批。
- **保护与风险**：隔离测试账户、临时工作空间与合成素材，覆盖旧版本、本地缓存、断网恢复和双端冲突。禁止用真实私人库试验覆盖恢复。K04/K06/K08/K09/K11 逐项记证据。
- **验收**：见 10.6。**回滚**：停用发生回归的入口或新写入能力，保留本地未同步修改与日志，先核验旧端读写兼容和缓存版本。若出现同步覆盖风险，暂停受影响同步并对副本核对差异，禁止强选本地或云端覆盖整库。

## 10. 每阶段验收标准

以下为未来执行清单，**本轮未执行**。开始前保存同一组虚构内容、路由、相机、缩放和设备参数作为对照。每阶段记录截图、DOM 尺寸、命中结果、预期写入与异常。失败时先区分历史遗留、测试定位漂移与本批新增回归。

| 阶段 | 必过场景 | 可接受结果及建议证据 |
|---|---|---|
| 10.1 基础 | 13 模块及 2 兼容跳转，旧事件和作品链接，Ctrl/Cmd+K，切栏目、返回、亮暗、长中文、触控与键盘 | 已有入口全部可达，底栏无第六项，专业视口没有新增遮挡；module-registry-regression.cjs、同尺寸截图、焦点顺序与点击矩形 |
| 10.2 首页 | 空栏目、全局重要事件、重复纪念、仅导入照片、关联已有素材、快速记录、取消、重复点击、容量失败 | 仅导入增加素材且不增加事件；复用文件不重复写 Blob；新建一次只增加一条事件，取消不新增；journal-calendar-browser-smoke.cjs、calendar-regression.cjs、原件计数和返回路径 |
| 10.3 资料与主题 | 照片 A 直接加入旅行和摄影，照片 B 仅随日记出现。作品引用日记，另存独立副本。移出、回收、恢复、删主题、同名跨栏目、旧备份追加 | A 去重且移除直接关系后仍可随日记显示；回收日记后 B 退出旅行相册，A 的其他直接关系保留；作品引用显示占位，副本不变。恢复顺序互换均只重连有效关系。删主题后原件与 Blob 不减少。3B 还需通过 10.6 的数据子集 |
| 10.4 时间线 | 0/1/多卡、固定与自由比例、边缘卡、今天、闰日、单指拖动、双指缩放、横竖切换、全览与只读演示、K33 方案选回 | 日期往返、连线命中、导航与相机恢复符合原合同，演示不写业务内容；timeline-contracts.cjs、timeline-overview-regression.cjs、timeline-navigation-browser-smoke.cjs、timeline-overview-browser-smoke.cjs、presentation-mode-browser-smoke.cjs |
| 10.5 创作 | 旧画布、自由画布、人生树、主题轴、节点与连线、图层、属性、撤销重做、作品摘要、外部更新、旋转、模式快速切换 | 重开验证内容和关系，退出恢复选择与相机，全览可编辑、演示只读，外部变更不被旧值覆盖；studio-smoke.cjs、studio-links-smoke.cjs、studio-modes-browser-smoke.cjs、studio-sync-smoke.cjs |
| 10.6 全量 | 桌面、平板、手机矩阵；断网建记录、双端异项与同项修改、删除对编辑、媒体中断、超限、旧端升级、备份覆盖与追加 | 对比对象键、关系、文件摘要、冲突提示和未同步队列。无静默覆盖、无悬挂误连、可重试、差异均能解释。npm test、类型检查、构建、restore-regression.cjs、restore-browser-smoke.cjs 及隔离真实双端记录。模拟服务和浏览器截图单独标注 |

## 11. 未验证事项与人工决策

### 11.1 证据边界

- **已经实现并验证**：CURRENT_STATE 与 HANDOFF 记录 K32 横向全览投影、Studio 模式相机恢复的限定验收，以及 K33 隔离 Edge 保存并展示、下拉选回、方案库和 Studio 播放等局部验证。仅说明既往范围；不能外推整套新界面已可上线。
- **已经实现但尚未充分验证**：本地业务页面、文件库、导航和备份同步有工程实现；本次未重跑，对新壳下行为没有动态证据。前一轮 HTML 多宽度和内存模拟只说明原型路径。
- **部分实现**：全局创建、跨类型搜索、使用位置、作品引用、艺术轴复用及跨端反馈均有基础。K33 选择目前面向当次播放，持久引用与固定历史版本另议。
- **尚未实现**：正式 Explore 六视图与通用成员关系、跨类型回收恢复、原型五入口完整切换。没有据此变更功能台账。
- **需要进一步确认**：触控平板与实体 Android、原生相册与拍照权限、软键盘与系统返回、无障碍焦点、深色对比、长列表和大图片性能、真实 Worker 同步、缓存升级、旧备份与新关系兼容。K32-U1 模式栏裁切及第二行、U2/K09 间歇性测试、U3 动画缺口、U4 纵向全览不自动适配、U5 种子卡重叠和 V1/V2 验证缺口应沿用 [问题表](KNOWN_ISSUES.md)。

### 11.2 推荐第一批与决策点

1. 先冻结可复现工作树清单，按已有导航和同数据场景建立截图、命中和可达性基线。原型与工程基线分别存证。
2. 评审记录如何一步直达、工作空间如何始终可达、沉浸时如何退出。先保留当前路径，在普通页面小范围验证选中态、触控按钮、封面卡与空态。
3. 选择首页一个阅读区和现有图库一个文件网格试点。快捷记录只接现成入口。验收业务写入差异为零后再扩展。此批不依赖新数据库。
4. 人工确认主题是否限当前工作空间、无归属素材的可见性、独立照片日期含义、回收保留期与离线冲突策略、收藏是否跨端。确认前保留现有数据和删除语义，不开放缺少恢复保障的新操作。

**结论**：局部 UI 改造具备规划基础。阻断整套方案直接替换的因素是旧入口可达性、专业编辑器几何与输入合同、主题身份及范围、恢复与同步兼容。建议按阶段分别批准，当前停留在静态审查与实施规划。

