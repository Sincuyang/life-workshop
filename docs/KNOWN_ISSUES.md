# 问题与验证队列

## 2026-12-28 · 七项集成的验证边界

- 岁数卡原分组未过滤隐藏记录。K103 已统一调用 eventPolicy 的 daily 判定，新增隐藏封面、计数、详情、独占年龄段和未标注旧记录回归。
- K102 热更新下读取了第二个 store 实例，已修复测试定位。K93 示例首跑中断的直接原因未确定，隔离缓存和关闭该示例热更新后复测通过。测试使用合成数据，未验证真机软键盘或外部同步时正在编辑的草稿。
- 原 waiting_merge 与主区本地整合记录的差异已处理。K102、K103、K105 已正式合并，代码兼容修复见 9ab928c。

## 2026-12-28 · 5173 云同步 v2 的适用范围

- 5271 已验收，本地模拟验证了双端互通、旧接口拒绝及服务中途降级。未部署 Cloudflare，未验证真实 D1、KV、实体双机及多服务共存。此前已误记成功的上传不会自动修复。
- 旧设备已有的离线记录、缓存和导出副本不受云端拦截控制。不得保留连接同一存储的旧 Worker。回滚前需暂停同步，避免旧端接触策略字段。
- Worker 仍逐行检查版本，记录和变更日志分开写入。并发冲突可能仅保存前几行。若写入记录后日志落库失败，其他设备可能漏收，部署前需单独演练。客户端回执校验不能保证服务端写入原子性。
- 下方 5251 阶段的整轮暂停策略已由 v2 能力检查取代。独立相册、时间线、标签、新版素材的原有限制保留。

## 2026-12-28 · 安排与归档在 5173 的验证边界

- 旧设备不理解隐藏和实际状态。本版遇到任一事件策略字段会拒绝本轮 Cloudflare 同步，保留本地数据与原同步基线。27 项合成冲突场景通过，未连接真实云端。含新字段的备份勿在旧端恢复。正式开放同步需先完成版本兼容协商和真机冲突演练。
- 旧事件仍可在普通轴查看，只有明确标注的已发生回忆才自动播放。隐藏是视图规则，资料库独立原件、已经脱离来源的作品副本和完整备份不随之删除。已关联多线的成员也保留。
- 桌面及触控浏览器模拟通过，手机真机与 30 分钟持续播放未测。完成了 320 条合成记录的播放退出检查。Vite 主包约 1.82 MB，仍有大包警告。

## 2026-12-28 · 统一数字记忆主区验证边界

- v12 新集合或新版素材字段可能暂停云同步。本次只验模拟故障与独立浏览器，未接入生产账户或验证所有真实移动设备。保留 v7 完整备份，不将暂停视作已上传。
- 主区预检曾因冷启动取源码超时，临时 Edge 扩展网页位于工程目录时还观测到 Vite 自动刷新与素材入口等待超时。预热服务、临时目录置于工程外、隔离测试服务禁用热刷新后，同套 37 项通过，未改产品和测试断言。此前 5239 的偶发截图、播放时序风险仍应关注。

## K56 · 缩放栏遮挡聚合卡（2026-12-28 已在主区验证修复）

1360 × 840、缩放 610、轴位于视区高度 68% 时，右下缩放栏遮挡聚合卡日期。5173 已采用 5202 验收版，按工具栏上沿预留空间。新增断言在修正前失败、修正后 5 组布局通过。仅处理聚合卡，不移动手动摆放的普通卡片。触控已在 Edge 模拟器验证，真机待验。

## K58–K65 · 创作工作流的本机边界（2026-12-28）

自建作品模板按当前浏览器和栏目保存在本机，不随整库备份或云同步迁移。更换设备、端口或清理站点数据前，请在「人生素材箱 → 创作工作流」导出。跨库分享作品蓝图会保留选项显示文字、剥离本机引用。整库合并恢复则会对已保存的画布作品重新映射有效素材选项，跳过无法映射的编号。

“代码确认”只说明静态事实；“风险”需要复现；“未验”不等同故障。修复时保留编号，写复现、修复依据、通过命令及日期，不能靠删除记录结案。

| 编号 / 状态 | 证据和可能影响 | 下一步与验收 |
|---|---|---|
| K01 高 · 测试合同漂移，代码确认 | scripts/smoke.ps1 查 data-tick；当前 Overlay 用 data-screen-tick。zoom-visibility-smoke.ps1 依赖旧的今天 title、六条线和 ≤1.8 的线宽，当前 TodayControl 提供 data-today-button，CardLinks 用屏幕像素。旧报告不能直接判定当前产品回归。 | 隔离数据复现后只改脚本；按可见 singles、屏幕线宽、定位跨度和真实触点检查，不能删掉断言换通过。 |
| K02 高 · 追加恢复不完整（**已修复 · 2026-12-26**） | 接管时 `backup.restoreBackup` 的 merge 分支只 bulkPut 少数活动设置，`studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*`、`life.market.v1` 均不随副本迁移；复制事件的 `studioId` 仍指旧栏目作品，`personId` 也保留旧人物 ID。DeepSeek 修复：按新栏目键复制画布、艺术方案、人物与档案；重映射卡片的事件/人物/素材引用、附件、艺术方案的照片与事件 override；市场安装生成新 ID 并把分类/模板/图标引用映射到副本；保留原库、优先保留现有生日设置。详见 D07 与修复记录。 | 已通过：`restore-regression.cjs` 的内存表/Dexie 接口替身覆盖 merge/replace、旧库保留、全部引用、安装历史、生日优先级、孤儿设置，修复前失败；`restore-browser-smoke.cjs` 在独立临时 Edge profile 用真实 IndexedDB 执行 merge 后新栏目/作品/事件/人物关系齐全，并实际打开恢复画布渲染 6 张卡、引用标题正确、无运行时异常。剩余补充覆盖（非已证缺陷）：含真实 Blob 的导出文件从备份页导入、连续两次 merge、大数据/中断；不得用真实用户库实验。 |
| K03 中 · 缓存清理范围（**已修复 · 2026-12-26**） | public/service-worker.js 的 activate 删除所有非当前名缓存；若同源有其他应用可能误删。原生 main.tsx 的缓存清理有前缀限制，两者不同。 | 隔离同源放无关测试缓存与旧壳，升级后核保留范围。变更需发布范围授权。 |
| K04 中 · 跨端风险 | AppShell 与 TimelineCanvas 对窄屏判断不同。窄窗口非触控、宽屏触控及旋转后工具条遮挡未实机验证。 | 按测试手册覆盖 767/768 两侧、粗指针和横屏，记录工具可达性与焦点。 |
| K05 中 · 草稿与副本边界（**已修复 · 2026-12-26**） | StudioBox.convert 提取模板字段名；已有事件仅复制部分属性，coverAssetId 指向的本地图库照片没有经该路径自动复制。 | 产品若要求完整复制，先明确快照与绑定、隐私与体积，再用图库封面、内嵌图两类验收。 |
| K06 未验 · 发布环境 | 本地 Web 构建不能证明 APK 资源、Worker 部署和缓存更新有效。 | 需要时分别验证旧版升级、冷启动、离线再入、模拟双端冲突。禁止默认连接生产。 |
| K07 中 · 删除残留风险（**已修复 · 2026-12-26**） | store.deleteCollection 删除事件、栏目与部分关系，未见同步删除对应 studio.v1.*、people:*、profile:* 的步骤。 | 用临时栏目新增作品后删除，检查设置、备份、同步残留。先确认保留策略，禁止直接清理用户库。 |
| K08 中 · 主题媒体容量与兼容性 | 主题画布使用内嵌媒体，单段视频 8 MiB，蓝图 24 MB。大量复制可能超过导出上限。部分编码在不同浏览器无法播放。旧客户端不能可靠保留新字段。大媒体对同步的独立硬限见 K11。 | 保存大量媒体前先做完整备份，导出超限时在作品副本上精简媒体。后续用接近上限的合成数据核对播放、导入、内存、同步和恢复，追加恢复风险同时见 K02。 |

主题画布轮次没有关闭 K01–K07。K02 当时也可能导致追加恢复后只有时间线摘要，作品缺失时摘要仍可查看；K02 已由 DeepSeek 在 2026-12-26 修复并验证，见下文修复记录。主轴测试脚本漂移与创作空间浏览器脚本分别跟踪。

## DeepSeek 接管基线补充 · 2026-12-26

以下为接管时在 `1d4c440` 上做的只读静态审查及运行记录；后续修复单独标注状态，保留原编号与原文，不把静态确认说成已实测修复。

| 编号 / 状态 | 证据和可能影响 | 下一步与验收 |
|---|---|---|
| K09 中 · 浏览器回归间歇失败于多个阶段（现象确认，根因未知；已增强等待与诊断，未关闭） | 接管首次 `spaces`：艺术视图保存后 `Page.captureScreenshot` 75 秒超时，DOM 仍显示 13 主题/两套方案/已保存且无 JS 运行时异常；重跑通过。K11 修复后再次验证：标准 `studio-smoke` 首次退出 1，等待合成 WebM 的 `aside video.readyState>=1` 超时，第二次通过（新增保存上限断言在内）；`spaces` 先后出现截图超时与树拖动断言 `Math.abs(pos.x-moved.x)>60` 失败，重启 Vite 后仍失败一次，随后诊断输出后完整通过。失败/重跑日志和截图保存在忽略目录的 `studio-spaces-deepseek-failed-run1`、`studio-spaces-deepseek-k11-failed-run1`、`studio-after-deepseek-k11-failed-run1` 与 `artifacts/context/*smoke*.log`；不能仅凭一次通过关闭。 | 给 CDP 调用/阶段计时，区分截图、MediaRecorder/媒体解码、拖动时序与 React 提交延迟；优先把固定等待改成条件等待并保留失败证据。任何重试策略必须显式报告首次失败，不能删断言或无条件重试冒充修复。 |
| K10 低 · 测试入口可能假通过（**已修复 · 2026-12-26**） | `scripts/creative-checks.cjs` 只导出异步函数，直接 `node scripts/creative-checks.cjs` 没有执行断言却退出 0。实际执行入口是 `node --experimental-websocket scripts/studio-smoke.cjs spaces`；旧 TESTING 只写了标准入口。 | 在脚本加“仅可被 require 或必须显式 --run”的 CLI 防护并在 TESTING 写正确命令；不得把空跑的退出码当覆盖证明。 |
| K11 高 · 大画布可阻断整库云同步（**客户端防护已实现**，真实 Worker/设备待端到端复验） | 接管静态证据：一个栏目的全部作品存为单条 settings `studio.v1.<id>`；8 MiB 内嵌视频或大图 data URL 可让稳定序列化超过 `cloudflare-sync/src/index.js:69,114` 的 `payload.length > 5_000_000` 硬限，整批返回 400 `invalid_changes`。原代码在 `runSync` 上传失败后不推进基线，自动同步每 60 秒重试。DeepSeek 修复：`src/sync/payload.ts` 提供与 Worker 同样的稳定序列化和上限检查；`runSync` 在联网前拒绝本机超限变更并列出记录、提示压缩媒体，未上传任何改动；`Studio` 在写入前阻止正常大小数据增长到超限，加载旧超限数据时提示，且只允许严格小于上次已保存长度的精简以便恢复。 | 已通过：边界 5,000,000 字符允许、+1 拒绝；旧超限行仅在变小时允许；mock Worker 场景修复前报 `invalid_changes`，修复后预检报明确错误且远端记录/基线未变；标准浏览器检查新增“超长标题被拒绝、输入恢复旧值、IndexedDB 长度未变”并通过。仍待：真实 Worker 部署验证、接近上限的多字节/压缩字段实测、旧超限数据在真实浏览器逐次精简的交互回归。 |
| K12 中 · 同一作品可有两个摘要入口（**已修复 · 2026-12-26**） | 接管时 `duplicateEvent` 用 `...source` 保留 `studioId`；`linkStudioEvent` 只拒绝“已指向其它作品”，不拒绝同画板已有另一事件；PinBoard 用 `find` 只认第一条且 available 排除有 `studioId` 的事件。DeepSeek 修复：抽出 `buildDuplicateEvent` 去掉副本的 `studioId`（原摘要与正文保留）；抽出 `findStudioSummaryConflict` 并在 `linkStudioEvent` 事务内按同栏目/同画板拒绝第二入口，提示先解除现有入口。 | 已通过：Node 逻辑回归验证副本无 `studioId`（数据库对象也无该键）、原摘要仍关联、冲突只匹配同栏目/同画板；真实隔离浏览器 `studio-links-smoke.cjs` 验证复制摘要成为独立事件、第二条事件直接关联被拒、解除原入口后可关联新事件、数据库最终仅一条入口。没有改变 PinBoard 单入口交互。 |
| K13 中 · 删除图库素材可令新引用静默断裂（**已修复 · 2026-12-26**） | 接管时 `deleteAsset` 与图库 UI 只按 `assetRefs` 判断；画布 `source.type="asset"`、`fileIds` 与时间轴设计 `art.photo`/`node.asset`/`overrides[].asset` 只存在 settings，不写 `assetRefs`。DeepSeek 修复：新增纯扫描 `findSettingsAssetUsage`；store 的 `deleteAsset` 在事务内重扫 settings 并拒绝仍被引用的素材，`deleteEvent` 清理孤立素材时也跳过 settings 引用；图库用 `liveQuery` 同步引用说明、列表/未使用筛选与删除按钮禁用。 | 已通过：Node 回归验证画布卡片、附件、艺术背景/节点/override 的扫描、去重、忽略嵌入 data URL 与无关设置；真实隔离浏览器 `studio-links-smoke.cjs` 验证图库素材被画布/附件/艺术引用时 `deleteAsset` 返回 false 且库/Blob 保留，无引用素材可删，删除事件只清理无 settings 引用的孤立素材；图库页显示具体引用来源且删除按钮禁用、文案“仍有引用，无法删除”。未改数据结构、未迁移历史引用；旧数据本来即按 settings 解析，无需迁移。 |
| K14 中高 · 双端同步时 Studio 旧快照可能覆盖新内容（**已修复 · 2026-12-26**，隔离外部更新验证） | `Studio.tsx:54-58` 只在挂载（或 key 改变）读一次 `studio.v1.*` 到 state，`save`（98-101）整体回写该数组；`CloudSyncRuntime.tsx:14-18` 自动同步，`cloudflare.ts:507-508` 拉到变化只调用 store `initialize()`，不更新 Studio 的内存。若 B 停在 Studio，A 修改并同步，B 自动拉到后不刷新旧 state，再在 B 任意编辑会整库写回旧数组；基线已指向 A 的版本，下一次同步可能把旧版当新变更推上去。此加载方式至少可追溯到 `4d259b8`，本轮新增媒体/字段扩大后果，尚未双端实测。 | 用两个隔离浏览器 profile + mock/临时后端记录顺序和最终值；修法方向为 Studio 订阅 settings 变更/与同步协调或保存前版本校验。属核心同步/画布状态，须任务明确覆盖并回归冲突流程。 |
| K15 低 · PinBoard 默认日期可超出输入范围（**已修复 · 2026-12-26**） | `TopicCreator.tsx:75-76` 允许 0001–9999 的起止日期；`StudioTools.tsx:17` 以 `board.start` 作为默认 `date`，而 50 行日期输入固定 `min=2000-01-01`/`max=2100-12-31`。时间轴主题从 1990 年开始时，“放回人生时间线”默认值 rangeUnderflow，表单校验阻止提交，需手改日期。 | 将默认日期夹到 2000–2100 或按真实主轴范围统一约束；用日期范围边界（1990、1999-12-31、2000-01-01、2100-12-31、2101）做表单测试。 |
| K16 中低 · 人生树节点可被挂到非节点导致孤立（**已修复 · 2026-12-26**） | `LifeTree.tsx:74-75` 的“连接到”候选来自 `parentsFor(board.cards,card)`；`lib/lifeTree.ts:59-67` 只排自身与后代，没有过滤 `isNode`。而 `Studio.tsx:174,182,232,390` 与 `lib/lifeTree.ts:37-58` 的树绘制/自动生长仅处理 `isNode` 卡片。先插贴纸/文本/手绘，再把它设为节点上级，该节点及后代就从树 limb 消失；自动/自由切换也不恢复。 | 让候选列表/`parentsFor` 只返回 `isNode`，或在设置时拒绝非节点；用插贴纸→连接→切换模式→刷新→生成分叉的隔离用例。 |
| K17 中低 · 动态配色下“节点颜色”控件无效（**已修复 · 2026-12-26**） | `ArtDesk.tsx:183-190` 的全局“所有节点→节点颜色”只写 `art.node.fill`；`ArtScene.tsx:130` 在 `art.palette>=5`（年龄、阶段、季节、心情、事件类型、密度、背景照片）优先用 `colors[i].color`，无视 `node.fill`。选这些色彩模式后调节点颜色预览不变，控件没有禁用或解释；逐事件 override 才可能生效。 | 明确交互：要么动态模式下禁用/标注全局填充，要么让动态色只作用于轴线而节点遵循填充。补一条选择动态配色后改填色的 DOM/逻辑断言。 |
| K18 中 · 自由塑形树枝复制后仍用原手动坐标（**已修复 · 2026-12-26**） | `lib/studio.ts:60-67` 的 `duplicateSelection` 只平移 `x/y`，原样继承 `branch.manual`。`Studio.tsx:258-265` 的粘贴用该函数；`lib/lifeTree.ts:52-56` 在自由塑形时优先 `branch.manual`。拖过或生成的带手动坐标节点复制到新位置后，下一次自动生长/自由塑形切换/生成分叉等重排会把副本拉回原位置，与原节点重叠。 | 复制时同步平移或清空副本的手动坐标（保留父引用重映射），用“自由塑形拖动→复制粘贴→切自动再切自由/刷新→位置不重叠”的场景验证。 |
| K19 低 · 拖动树中装饰物会误切自由塑形（**已修复 · 2026-12-26**） | `Studio.tsx:362-366` 在人生树拖动任意选中项时写 `branch.manual`，`396-397` 结束拖动无条件设 `treeMode:"自由塑形"`，未判断被拖项是否 `isNode`。在自动生长树里只拖动贴纸/文本/手绘，布局结构不变却切到自由塑形，后续新枝不再自动排布。 | 仅在拖动集合含树节点时改手动坐标/模式；补“自动树拖动装饰元素后模式仍为自动”的用例。 |

DeepSeek 接管基线未关闭 K01–K19；后续 **K02、K03、K05、K07、K10、K12、K13、K14、K15–K19 已修复并有相应回归/隔离浏览器验证；K11 已实现客户端修复与回归但尚待真实 Worker/设备端到端复验，未关闭；K09 已增强等待与诊断但根因未知，继续观察**。K04/K06 等仍以代码证据或待实测为准并保留未知标记。

### K11 修复记录 · 2026-12-26

- 先加失败回归：mock Worker 按真实上限拒绝时，旧实现抛出 `Error: invalid_changes`。修复后 `npm test` 通过，预检错误包含“本机记录…超过…5,000,000…上限”，未访问远端且基线不变。
- 变更范围：新增 `src/sync/payload.ts`；修改 `src/sync/cloudflare.ts`、`src/pages/Studio.tsx`、`scripts/regression.cjs`、`scripts/studio-smoke.cjs`。没有改 Worker 协议、Dexie schema、备份版本或媒体存储架构；D06 记录本次采取的客户端限额约束与代价。

### K02 修复记录 · 2026-12-26

- 新增 `scripts/restore-regression.cjs` 作为失败回归，并纳入 `npm test`。在修复前的 `backup.ts` 上运行同一用例退出 1：`merge 必须把人物设置复制到新栏目键`；接上修复后退出 0：`Backup merge settings, reference remapping and replace regression passed`。
- 新增纯逻辑 `src/lib/mergeSettings.ts`，`src/backup.ts` 的 merge 在写入前调用它，并在事务内读取当前 `life.market.v1`/`lifeBirthday` 以合并而非覆盖。变更范围：`src/backup.ts`、`src/lib/mergeSettings.ts`、`scripts/restore-regression.cjs`、`package.json`（test 依次运行两个脚本）及文档。未改备份格式 v5、Dexie schema、导出逻辑、Worker 或 `replace` 的数据形状。
- 回归覆盖：当前工作空间/栏目/画布/人物/档案/市场设置保留；merge 后新栏目的 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*` 存在，旧栏目键不写入；卡片事件/人物/素材/附件引用重映射到副本，失效引用被移除但保留卡片副本，作品间引用保持；人物 ID 与事件 `personId` 一致；`studioId` 指向恢复作品；艺术方案 `photo`、`node.asset`、override 键与 override 内素材重映射，未知 override 丢弃；市场收藏去重合并、既有安装原样保留、新增安装使用新 ID/图标 ID、分类与模板指向恢复副本且时间戳匹配；现有生日不被覆盖、缺失时复制；设备 UI 偏好不导入；孤儿栏目设置不落库；replace 仍按原备份完整恢复。
- 实际测试：`npm test` 退出 0（原回归 + restore 回归），`npm run typecheck` 退出 0；`npm run build -- --outDir artifacts/context/k02-build` 退出 0，1833 模块，主 JS 1,158.62 kB（gzip 363.53 kB），CSS 108.44 kB（gzip 22.91 kB），只有既有 >500 kB 警告。随后 `node --experimental-websocket scripts/restore-browser-smoke.cjs` 在全新临时 Edge profile、真实 IndexedDB 上执行 merge（起始 1 栏目/6 事件，恢复后 2 栏目/7 事件），断言新栏目画布 2 幅、事件 `studioId` 指向恢复作品、卡片引用映射、艺术照片/override、人物与市场副本，并实际导航到 `/studio?board=board-old`，页面渲染 6 张卡（含“备份事件”“备份朋友”“合成图.png”“附件引用”等）且无运行时异常，退出 0。`scripts/restore-regression.cjs` 导出合成备份供该浏览器脚本使用，直接运行仍只执行 Node 回归。

### K12 修复记录 · 2026-12-26

- 新增 `src/lib/studioLinks.ts`：`buildDuplicateEvent` 复制事件时去掉 `studioId` 并保留原摘要/正文/媒体引用；`findStudioSummaryConflict` 检查同栏目同画板的其他事件。
- `src/store.ts` 的 `duplicateEvent` 使用纯函数构造独立副本；`linkStudioEvent` 在事务内读取同栏目事件，非解除操作若已存在另一入口则抛“这幅作品已有人生时间线入口，请先解除现有入口。” 解除操作保留，不改变 PinBoard 现有交互。
- `scripts/regression.cjs` 测纯逻辑；新增 `scripts/studio-links-smoke.cjs` 在真实隔离 Edge/IndexedDB 上验证 store 行为。实际输出 `STUDIO_LINKS_BROWSER_CHECK_PASSED`：原摘要仍关联、副本与原库均无 `studioId`、直接给另一事件关联被拒、解除原入口后新事件关联成功且最终仅一个入口。`npm test` 退出 0（新增输出 `Studio summary links: duplicate is independent and conflicts are scoped to one collection and board`）。

### K13 修复记录 · 2026-12-26

- 新增 `src/lib/assetUsage.ts` 的 `findSettingsAssetUsage`，统一扫描 `studio.v1.*` 的图库卡片 source、`fileIds` 与 `axis.art.v1.*` 的 `photo`/`node.asset`/`overrides[].asset`，按素材汇总可读位置并去重；不依赖 React/DOM，store 与 UI 复用同一规则。
- `src/store.ts`：`deleteAsset` 在事务内扫描 settings 后再决定是否删资产与 Blob（已有事件引用仍先拒绝），`deleteEvent` 的孤立素材清理也排除 settings 仍引用的素材，避免“删事件误删画布素材”。`src/pages/AssetLibraryPage.tsx` 用现有 Dexie `liveQuery` 订阅设置，显示创作引用位置、修正未使用筛选和计数，并复用原禁用按钮/语义样式，不新增视觉系统。
- 测试：`scripts/regression.cjs` 新增引用扫描/去重断言；`scripts/studio-links-smoke.cjs` 增加真实 store/Dexie/页面验证，输出 `ASSET_USAGE_BROWSER_CHECK_PASSED`：画布/附件/艺术引用均阻止删除且库与 Blob 保留，无引用素材被删，删除事件后仅无 settings 引用的孤立素材被清理，图库页列出“画布「引用保护画布」· 卡片「图库引用」”且删除按钮禁用。`npm test`、`npm run typecheck` 通过；本任务未改 schema/备份/同步，不重跑不相关备份浏览器或整轮 studio smoke。

### K15–K19 Studio 低风险批量修复 · 2026-12-26

- 按用户效率规则采用**标准模式**，把同一 Studio 模块的五个局部问题合并验证/提交，未重复全套构建或整套浏览器回归；未改数据库结构/备份/同步协议/依赖。
- K15：`lib/studio.ts` 新增 `PIN_DATE_MIN/MAX` 与 `pinDateValue`，PinBoard 初始日期夹在 2000-01-01 至 2100-12-31，输入 min/max 复用常量；纯回归覆盖 1990/2150/正常日期。
- K16：`lib/lifeTree.ts` 的 `parentsFor` 只返回 `isNode` 候选；回归断言贴纸不在候选、节点/双生树计数保持。
- K17：`lib/axisArt.ts` 导出 `usesDynamicNodeColors(palette)`，ArtScene 与 ArtDesk 共用；动态色彩下“所有节点→节点颜色”禁用并说明选择“当前事件”后可单独覆盖，避免控件看似可用却无效。回归覆盖 palette 0–11 的分界；未做视觉截图/浏览器验证，因为仅局部禁用/说明逻辑。
- K18：`lib/studio.ts` 的 `duplicateSelection` 复制带 `branch.manual` 的节点时同步平移手动坐标且不修改原节点；回归断言副本 manual 随 delta 移动、原 manual 不变、`at` 保留。
- K19：`lib/lifeTree.ts` 新增 `movesTreeNode` 只在拖动集合含树节点时返回 true；Studio 拖动预览仅对节点写 `branch.manual`，结束拖动只在此时切自由塑形。回归断言装饰物拖动不触发、节点拖动触发；未做真实拖动浏览器回归（完整 `spaces` 属重型检查且有 K09 抖动），用纯规则+类型检查覆盖本次改动。
- 验证：`npm test` 退出 0（新/旧逻辑及恢复、K12/K13 断言全部通过）；`npm run typecheck` 退出 0；`node scripts/context.cjs check`/`audit` 与 diff 检查通过（最终数字见 CURRENT_STATE）。K15–K19 关闭；真实视觉、触屏和移动端整体体验仍留给后续高级模型。

### K14 修复记录 · 2026-12-26（严格模式）

- 问题：Studio 只在 mount 读取一次 settings，同步/其他页面写入新值后编辑器内存未刷新，再用旧数组保存会整体覆盖新内容。修复仍用现有 Dexie 设置行与 Zustand/Dexie 模式，不改同步协议、schema、服务端或依赖。
- `src/pages/Studio.tsx`：用现有 Dexie `liveQuery` 订阅当前 `studio.v1.*` 行。外部值相对已保存值变化时，在无未完成本地写入时重载 `projects`、同步 `savedProjects/savedChars/savedRaw`，清空 undo/无效选择和面板状态并提示“检测到其他设备或同步更新了此创作空间，已重新载入最新数据，请确认后再编辑。” 自身保存回声通过序列化快照忽略。`save` 改为串行写入，在含 settings 的读写事务中比较当前存储值与保存前快照；不一致则拒绝覆盖、抛出内部冲突、重新载入最新值并提示“本次改动未保存”，避免同步与输入竞争时用旧值覆盖。
- 测试：新增 `scripts/studio-sync-smoke.cjs`，独立临时 Edge profile/IndexedDB 中打开一条画布→模拟外部应用写入（改名并新增远端卡片）→等编辑器自动显示最新值→再本地改名保存；通过 `STUDIO_SYNC_REFRESH_CHECK_PASSED`，结果本地新名称与远端卡片同时保留。严格回归：`npm test`、`npm run typecheck`、隔离 `npm run build -- --outDir artifacts/context/k14-build`、标准 `studio-smoke` 均退出 0（构建 1835 模块，主 JS 1,163.37 kB / gzip 365.16 kB，仅 >500 kB 警告）。未实际连接生产 Worker/两真机；该机制与 CloudSync `finalizeSync → initialize` 后的同一 IndexedDB 外部写入等价。K14 关闭，K11 真 Worker 端到端/K04/K06 等仍保留。

### K07 修复记录 · 2026-12-26

- 根因：`deleteCollection` / `deleteWorkspace` 只删除事件、栏目/工作空间及部分关系，没有删除按栏目保存的 `studio.v1.<id>`、`axis.art.v1.<id>`、`people:<id>`、`profile:<id>`，会留下孤立画布/艺术/人物/档案数据并继续随备份与同步传输。
- 修复：新增纯 `src/lib/collectionSettings.ts` 明确返回这四类栏目归属 settings key；`src/store.ts` 的 `deleteCollection` 在删除事务中包含 `db.settings` 并删该栏目的四个键，`deleteWorkspace` 按被删工作空间下的全部栏目 ID 一并清理。不会删除其它栏目、全局市场/模板/分类、活动偏好设置或事件以外的全局素材；不新增强制清理素材策略，K13 的删除保护保持不变。
- 验证：`scripts/regression.cjs` 断言每组四个唯一键；真实隔离浏览器 `studio-links-smoke.cjs` 追加 `COLLECTION_DELETE_BROWSER_CHECK_PASSED`：新建工作空间/栏目/事件和四个设置→删栏目返回 true，四项设置/该事件/栏目消失；再为剩余栏目写四项设置并删工作空间→四项设置/栏目/工作空间/事件均消失，原栏目 `studio.v1.*` 保留。`npm test`、`npm run typecheck` 与定向浏览器脚本均退出 0；Strict 数据路径有实际 IndexedDB 验证，无 schema/备份/同步/依赖改动。K07 关闭。

### K05 修复记录 · 2026-12-26（事件快照复制边界）

- 边界（D12）：StudioBox 的“事件·添加独立副本”生成完整可独立保存的画布内容快照：标题、字形、完整正文、日期、`specialConfig.fields` 与图库图片封面内嵌为 data URL；不复制事件 ID、`studioId`/`source`、分类、标签、心情、模板引用等画布卡片无法承载或需要绑定的属性，需要持续跟随原记录时使用“引用原记录”模式。图库封面只处理 image 资产并压缩为受支持的 data URL；不可解码/非图片封面回退文字快照，缺失不阻塞；加载中的封面卡片禁用拖动/点击并显示“封面加载中”。
- 文件：新增纯 `src/lib/eventSnapshot.ts`（`eventSnapshotCard`），`src/pages/StudioBox.tsx` 用 effect 在快照模式预载当前栏目有图库 image cover 的事件 Blob，经既有 `readMedia` 转成受控 data URL，再交给纯函数生成卡片；复用 store assets/events 与既有组件，无 schema、备份/同步、依赖或视觉体系改动。
- 验证：`scripts/regression.cjs` 新增纯逻辑断言（标题/图标/正文/日期/结构化字段/内嵌或 data URL 封面，不产生 `source`/标签）；`npm test` 与 `npm run typecheck` 通过。真实隔离浏览器 `studio-links-smoke.cjs` 追加 `EVENT_SNAPSHOT_BROWSER_CHECK_PASSED`：在 UI 切到独立副本、等待图库封面加载、点击事件生成真实画布卡片；落库卡片无 `source`，photo 为 `data:image/webp;base64,...`，正文与字段正确，DOM 显示含标题和完整正文。未改备份/同步核心，不重复构建或整套 Studio 回归。K05 关闭。

### K10/K09 测试可靠性修复 · 2026-12-26

- **K10 关闭：** `scripts/creative-checks.cjs` 末尾加 `require.main === module` 防护：直接 `node scripts/creative-checks.cjs` 打印正确入口提示并将退出码置 2，不再“无断言退出 0”。通过 `studio-smoke.cjs spaces` require 时行为不变。测试验证 direct exit=2。
- **K09 增强但不关闭：** `creative-checks.cjs` 将播放回忆的固定 `sleep(3600)` 改为现有 `until` 条件等待 `.art-controls` 出现 `2 /`（最长约 9.6 秒）后再暂停；`studio-smoke.cjs` 的拖动 `press` 在按下与分步移动间增加短让帧（25ms/20ms），减少 React 提交/事件节拍偶然落后；截图 `shot` 失败时带截图名与耗时重抛，保留根因定位信息。仅调整测试等待/诊断，不改产品代码。
- **验证：** 修改后首次运行 `node --experimental-websocket scripts/studio-smoke.cjs spaces` 退出 0，输出完整 `Creative checks passed`（含树枝拖动、引用、时间空间、艺术方案/播放/刷新/移动宽度）。这是一次通过，不足以证明间歇问题根除，K09 保持开放；后续按阶段日志继续观察，不通过无条件重试掩盖。

### K03 修复记录 · 2026-12-26

- `public/service-worker.js` 新增 `CACHE_PREFIX="life-workshop-"`；activate 只清除此前缀下非当前版本的壳缓存，保留其它同源应用缓存，与 `src/main.tsx` 原生清理前缀一致。保留现有安装预缓存、导航网络优先/离线回退与 fetch 策略不变。
- 验证：`npm test` 内新增 `testServiceWorkerCacheScope`，用 Node VM 按真实 service-worker 代码注册 activate，模拟现有 `life-workshop-shell-winter-v3`、旧 `life-workshop-shell-v2` 与无关 `other-app-cache-v1`；断言仅旧本应用缓存被删除、当前与其它应用缓存保留，输出 `Service worker only removes obsolete life-workshop caches and preserves same-origin other apps`。未改缓存名/安装清单/同步协议，未部署或刷新发布包；真实浏览器同源多应用缓存升级留待发布环境验证（不重新打开全部缓存测试）。K03 关闭。

## K32 收尾登记 · 2026-12-27

阶段 A（Timeline Overview 坐标与恢复）与阶段 B（Studio 单一 camera writer、事务恢复）已分别完成并通过真实 Edge 回归；用户完成最终审阅并原则上通过交付，任务最终为 `completed`，仅 K32-A/K32-B 已验收范围标记 `STABLE`。工作树未提交、未推送，`commits:[]` 的完成依据是用户明确要求不提交的 `user-approved-uncommitted-delivery`（见 AGENTS/CURRENT_STATE）。以下未关闭/未验证事项全部保留，不得被任务 completed 或范围 STABLE 掩盖，也不得据此将其他模块自动标为 STABLE。

| 编号 / 状态 | 已确认事实与影响 | 下一步 / 不做什么 |
|---|---|---|
| K32-U1 · 已确认 · 未修 | 移动端共用 `.canvas-mode-bar` 右侧“退出全览/退出演示”初始部分裁切。`scripts/studio-modes-browser-smoke.cjs` 实测 390×844 模式按钮高度 ≥44px、栏可横向滚动，fit/退出功能本身通过；Timeline/Studio 实看截图仍见边缘裁剪。Studio 额外的 `[data-studio-mode-switch]` 第二行（top:62px）是为直接切模式临时复用样式，未与主条合并。 | 若要完整美观的移动单手操作，单独做共享模式条响应式/换行/溢出提示及 Studio 两行布局设计评审；必须重跑两真实浏览器脚本和 390×844 实看截图。不要在本阶段为了视觉删退出按钮、减触控尺寸或只改一个画布。 |
| K32-U2 / K09 · 旧 timeline navigation browser smoke 间歇失败 · 根因未确认 | 阶段 A 后运行既有 `scripts/timeline-navigation-browser-smoke.cjs`：一次在纵向→横向日期交接失败，断言 `horizontal switch keeps nearby visible date (2026-12-28 → 2027-01-18)`，exit 1；未改该模块后原样重跑 exit 0。K09 已登记更大范围浏览器间歇失败/等待竞态未关闭。Stage B 新脚本与 Stage A 新脚本最终通过，不等于修复旧 flake。 | 独立测试可靠性任务为 CDP 截图、滚动 settle、focus/帧调度分阶段计时，优先条件等待/取消旧锚定，不删断言、不用无条件重试冒充通过、不改已验收的 K29 导航算法来“消除”测试噪声。 |
| K32-U3 · 已确认行为变化 · 暂不实现动画 | 为解决相机多 writer、DOM 插值测量和定时补偿，阶段 B 移除了 Studio 非编辑模式 CSS transform 过渡（原 320ms）、rAF mode fit、70/330ms 延迟；现在模式切换立即到最终态。Timeline Overview fit 也改为 layout effect 一次提交。 | 已向用户报告并获接受遗留；当前不做动画。未来若做须为不写权威 camera 的纯视觉层（如 WAAPI），有取消/快速切换/重绘与 reduced-motion 验证，不能恢复旧 timer 方案。 |
| K32-U4 · 已确认范围限制 · 未修 | Timeline Overview 的自动自由比例 fit 仅用于横向；纵向继续只收 chrome + 原生上下滚动 + 提示“纵向时间线可上下滑动浏览”，不会把完整纵向列表压缩到一屏。 | 作为独立产品/交互任务评估纵向是否要整表 fit、分页或只读浏览策略，不改当前横向纯数学和已验收业务。文档不得写“所有布局完整 fit”。 |
| K32-U5 · 实际视觉观察 · 非相机缺陷 | 默认 Studio 种子画板的多张卡在既有 Edit 位置就是重叠簇；Overview 截图只明显看见上层卡。Stage B 真实 DOM 核对全部卡片命中边界、fit camera、可交互/可导航；没有自动避让重排。 | 若要全览每张卡同时可辨，需单独设计布局/避让/聚簇展开，可能改变用户已排位置，必须单独确认。不要称当前全览已解决内容重叠。 |
| K32-V1 · 未验证，不是已证缺陷 | 自动化是桌面 Edge + 390×844 CDP 触控模拟；没有实体 Android/平板、真实手指惯性、软键盘或跨设备性能。K04/K06/K08 原发布/跨端/大媒体未验仍保留。 | 实机阶段按 TESTING 矩阵补验；现阶段只可按模拟范围陈述，不宣称真机验收。 |
| K32-V2 · 代码路径有覆盖，缺专项浏览器证据 | Studio“非编辑模式持续期间外部窗口变更尺寸，退出按快照 viewport 与新 stage 差值一次补偿”的实现已在 layout effect；Stage B 自动矩阵实测普通 Edit resize 为 1440→1280→1440、1160×780、390×844 及退出后的 ResizeObserver，但没有单列“在 Overview 保持打开时连续改窗口再退出”的完整用例。处于模式时直接刷新也不是本阶段通过用例，代码上模式为内存态会回 Edit。 | 后续如要关闭 V2，新增真实浏览器专项：Overview/Presentation 保持时改 desktop→mobile→desktop、退出 camera/UI/data 断言；模式中刷新回归 Edit 且已保存数据完整。不得写成已验证。 |
| K31-OBS / K09 · 最终收尾的补充浏览器复跑异常 · 根因未确认 | 最终收尾额外复核旧成果：K30 `presentation-mode-browser-smoke.cjs` 通过 `PRESENTATION_MODE_BROWSER_CHECK_PASSED`。K31 `journal-calendar-browser-smoke.cjs` 的此次收尾补充复跑连续两次 exit 1，日志先输出 INITIAL 后报 `Error: CDP timeout Input.dispatchTouchEvent`（`journal-calendar-browser-smoke.cjs:23` 的 45 秒 CDP 计时）；最终只读核对无该脚本遗留 msedge/temp profile，收尾期间未改 K31 任何代码，上一交付轮该脚本曾通过且 `npm test` 的 calendar 回归仍通过。 | 暂按测试/浏览器环境间歇问题登记，不能据此断言 K31 产品回归或根除；也不把历史通过与纯函数通过写成“最终浏览器全绿”。独立可靠性任务需复现 CDP touch dispatch 挂起、分阶段日志/进程排查后处理；不在 K32 收尾扩大修改 K31/测试逻辑。 |

既有 K01（旧脚本合同漂移）、K04（跨端窄屏/粗指针）、K06（发布环境）、K08（媒体容量/兼容）、K09（浏览器回归间歇）等仍保持原状态；K32 不关闭它们。已关闭的 K02/K03/K05/K07/K10–K31 记录保留。测试修复/新增仅覆盖 K32 新路径，没有把“一次通过”当作旧 flake 根除。


## K33 · 艺术轴方案复用 · 2026-12-27

艺术轴以独立沉浸层播放，关闭后恢复普通展示。当前没有持久位置绑定、固定历史版本、引用统计、收藏标签或统一删除管理。跨场景不带照片及个别节点设置，未验证真机和复杂跨栏目数据。创作空间按节点顺序播放，不保留原画布空间布局。


## K34 · 首页 · 2026-12-27

K34 尚未实测实体设备相册、系统文件选择器及软键盘；Edge 模拟只覆盖布局和页面内操作。

## K35 · 资料库 · 2026-12-27

现有普通记录没有独立日记标识。收藏不跨设备同步。实体触屏、系统文件选择器及大规模视频库性能待验证。

## K36 Explore 预览边界 · 2026-12-27

| 项 | 状态与证据 | 处理 |
|---|---|---|
| K36-PREVIEW · 主题与成员关系不持久化 | **明确原型范围，不是已实现持久主题。** ExplorePage 模块内存按栏目持有主题，SPA导航保留，整页刷新重置为从真实记录生成的初始建议。未改 Dexie/D1/同步/备份/回收站；`commits`不含此任务，waiting_review。 | 若产品批准正式主题，先按前置报告做 schema/备份/同步/删除恢复评审；不得以当前内存主题当作持久能力。 |
| K36-V1 · 环境与未覆盖面 | 实测桌面Edge+390/320/820/844 CDP触控模拟，无实体设备/真实软键盘；暗色只沿语义变量实现未列截图验收；新profile无上传资产，直接asset相册/资料库跳转未用真实上传文件动态覆盖，事件/计划/Studio作品路径已覆盖。 | 实机、暗色视觉、真实上传素材及大数据量性能由后续验收补；不据此宣称所有阵型生产就绪。 |
| K36-V2 / K09 · 新冒烟截图偶发超时 | 新Explore浏览器脚本一次在 `Page.captureScreenshot` 30秒CDP超时exit1，未改产品/脚本逻辑后完整重跑通过；之前K09等旧间歇仍开放。 | 独立测试可靠性任务分阶段计时；不将一次通过写成彻底修复。 |

## K38 Explore 本地持久化边界 · 2026-12-27

| 项 | 现状/证据 | 后续边界 |
|---|---|---|
| K38-LOCAL-ONLY · 仅本地 | K38 明确只新增 Dexie v11 两表；云同步 allowlist/Worker/D1 未改，主题/关联不会跨设备同步，不同步失败不存在冲突处理。 | K39+/K37 第三阶段经授权再做 capability 与同步；不得称已同步。 |
| K38-BACKUP-V6 · 未备份 | 备份仍 v5，createBackup 不导出 Explore；旧 replace 不清理新表；merge不会映射。已在页面提示“云端同步与备份 v6 尚未接入”。 | 后续独立备份 v6 实现和验收前，保持本地试验边界，不把 K38 当作完整备份安全。 |
| K38-NO-ORIGINAL-RESTORE · 原件硬删除 | 主题恢复仅恢复主题及 active 成员关系；原件仍由既有机制硬删，事件/计划/作品失联显示明确 invalid，不重建。图片来源失效可能回退自然色封面。 | 全局原件回收站/Studio迁移恢复是独立阶段，不在 K38。 |
| K38-ASSET-GUARD · 素材引用保护有边界 | 仅主题有效直接 asset 成员及封面进入现有用途检查；被删事件内间接附件不落直接关系（事件无效后不另保附件），未使用的主题外素材按原逻辑。同步写入绕过本地 store 守卫属于未改同步范围。 | 未来全局回收/同步删除处理另行设计；不得用本保护承诺防止所有外部写删。 |
| K38-TOMBSTONE · 墓碑不物理回收 | purge 是普通本地记录更新为最小脱敏主题/成员行，不调用同步 deleted=1；工作空间丢失的主题保留隐藏，尚无 UI 清理。 | 后续同步阶段按K37处理晚到成员/墓碑门禁。 |
| K38-TEST · Edge/CDP 模拟 | 桌面1440×900、粗指针390×844/320×568/820×1180/844×390，真实 IndexedDB + 合成 v10 升级；非实体设备/真软键盘。浏览器脚本对已知 Page.captureScreenshot 30秒超时最多重试3次后通过。 | K09 自动化间歇仍开放，不称根除；实体/暗色独立验收未覆盖。 |

## K40 · 测试体系与 CI/CD 的真实边界 · 2026-12-27

| 项 | 现状/证据 | 后续边界 |
|---|---|---|
| K40-CI-REMOTE · 远端未验证 | 新增 .github/workflows/ci.yml 本地YAML解析通过；无gh/act，未commit/push，公共API审查时Actions0/workflows、无Pages/environments。npm ci/ubuntu/windows runner/受管Vite启动关闭/delivery job未在远端执行。 | 用户明确授权提交推送后再观察首次真实CI；失败按TESTING A-D分类，不宣称已成功。 |
| K40-RUNNER-MANAGED · 本地只实测复用路径 | runner typecheck/test/context/build/media-fixture/browser-explore-persistence exit0；本机5173已有用户Vite，浏览器报告server.mode=reused-existing-app-server。空闲时自启/关闭自有Vite路径未本机动态覆盖；CI预期走该分支。 | 若远端Windows runner证明环境差异，按D环境修复runner；不杀未知进程。 |
| K40-FRAMEWORK-GAPS · 测试能力有限 | 无Vitest/Playwright/组件测试/ESLint/coverage阈值/完整E2E/Android CI/真实Worker-D1多设备自动化；既有大量cjs/ps1 harness未逐一重跑；报告counts按命令步骤，非断言数。 | 逐步迁移高风险模块到runner/JSONL；引入新框架另立任务评估依赖成本，不用“已有CI”等同全覆盖。 |
| K38.1-POLISH-A · 真实产品CSS回归（已修复，待验收） | K40时实测createH=44：后置粗指针通用44px规则覆盖主按钮48px。K41/K38.1-R1仅在explore.css增加更具体Explore作用域规则恢复min-height48px；新测量390/320/820浅/暗均实际48px、中心偏移0，手机/桌面/768组通过。原exit1报告保留。 | 修复无全局面板依赖；new browser report仍整体exit1另因下方B类1024断言，不把局部修复写成polish全绿。待人工验收K41。 |
| K38.1-POLISH-B · 1024横屏布局断言假设冲突（B类，已校准待验收） | R1重跑暴露：脚本原统一要求768/1024详情单列；真实1024×768触摸横屏为952px内容区，主列644px+26px间隙+282px sticky档案，页面scrollWidth=innerWidth=1024，主要操作44px且hit-test可达，截图无溢出，设计合理。K42/K41.1仅校准测试：768一列档案下移；1024两栏宽度/并排/间隙/sticky/自身无溢出/主列不挤压；另补320×568真实覆盖。最终browser-explore-polish exit0，原失败报告/日志保留。 | 保留两栏产品CSS不动；待人工验收K42。若未来设计更改，按实际布局重新校准并保留真实缺陷测试，不强制产品迎合旧断言。 |
| K40-CD · 没有部署 | 只输出web-delivery-candidate artifact（CI构建下载+metadata+sha），无云凭据/环境/回滚流程，未启用Pages，不发Release。 | 由用户选部署目标、审批/密钥/回滚；在此之前仅人工下载候选包，不称Continuous Deployment。 |

## K33 · 艺术轴展示方案整合 · 2026-12-27

scripts/project-state-regression.cjs:31 的重复认领检查以固定 2026-12-27 01:00 UTC 建立四小时租约，却用系统时间重试。运行时已过期，npm test 断言失败。隔离进程设为同日 01:05 UTC 后原断言及过期接管均通过。本轮未改无关任务工具或降低测试标准。

## K33 · 艺术轴应用回退 · 2026-12-27

已复现并修复。彩虹方案下选择人生列车后直接点完成，原操作只关闭对话框并清空草稿。现由应用按钮等待写入成功后关闭，390×844 模拟窗口中按钮完整可见且刷新保留艺术效果。

## K43 · 沉浸式时间轴展示 · 2026-12-27

未验真机全屏权限、移动端视频解码及大量真实媒体性能。万条测试仅覆盖投影聚合与可见范围筛选。艺术轴在新布局复用配色和节点等视觉参数，路径由布局决定。npm test 仍受 K33 所述固定时钟用例影响，隔离进程以 01:05 UTC 验证原任务断言通过，其他套件独立通过。

## K44 · 自动回忆播放当前边界 · 2026-12-27

- 播放照片沿用ArtDesk现有事件主图解析（封面或mockImage），一个事件在当前播放计划中只贡献一个主图；同一事件在图库中的多张附加图片不会各自成为独立帧。按周拼贴包含该周每个有主图的事件照片；重要事项无图则保留文字。
- 按周按周一到周日的日历键分组，未标注/无效日期的条目不出现在有日期的周中，按原输入顺序作为独立未定帧；换周/换模式会从新计划起点暂停，拖动会暂停当前播放，需继续再启动。
- 当前只在无头Edge 1440×900与390×844触控模拟中验证，未验证实体手机、系统休眠/后台限制下长时间精度或声音解说（本功能未新增声音）。旧presentation-mode-browser-smoke.cjs因动态import取到HMR后独立store实例Timeout，未改旧harness；新聚焦真实浏览器验证通过。npm test既有project-state租约用例失败仍见K33/K40记录，与播放逻辑无关。

## K45 · 展示模式自动回忆 · 2026-12-27

新播放器只保留会话偏好。视频在自动播放中静音、按分配时间播放，点击可单独查看。未验证真机全屏权限、不同设备的视频编解码和大量真实影像的性能。既有 npm test 任务时钟问题仍在。旧导航与展示脚本需注意 Vite 热更新下 store 模块 URL 差异，K45 使用实际加载模块与重载就绪等待在同一 5173 端口复核，未改旧脚本。

## K46 · 2026-12-27 · 绳索自动回忆

沿用 K45 的历史日期过滤。浏览布局中可选的未定日期素材不会被赋予虚构日期参与自动回忆。真机视频、全屏与大量真实影像的长期性能待验收。在 task/K46 工作树一次无头 Edge 多绳视频等待超时（replay-1798376288871），另一次切单位时记录到页面 hidden（replay-1798376476990）。前者未捕获可见性，不能断言同一根因。前台测试显式启用焦点模拟后通过（replay-1798376530318）。不改产品的后台暂停。主工作区 5173 浏览器复测通过，完整 npm test 仍受原有租约时间断言影响。

## K47 · 2026-12-27 · 已解决任务租约回归随系统时间失败

原测试第 31 行首次认领用固定时刻，重复认领却读取系统时间。系统时间超过租约到期点后，正常接管被误判为失败。测试已统一使用显式时刻，补测到期前后和续租保护。K47 未改生产认领逻辑。此前失败记录保留，修复前日志见 `artifacts/lease-test-before-20261227.log`。

## K48 · 并行开发边界

本机任务池只协调同一 Git common dir。旧工作树的脚本没有新保护，只作为历史保存；K33、K34、K35、K43、K45 仍缺少文件清单，涉及这些任务时查实际差异和交接。工具约束 CLI 认领、提交交接和集成，不阻止直接文件写入。计划外崩溃后先保护现场，核对锁拥有者和待恢复记录，按 [恢复流程](PARALLEL_DEVELOPMENT.md) 处理。旧 PowerShell 冒烟仍需要显式传入任务 URL。
