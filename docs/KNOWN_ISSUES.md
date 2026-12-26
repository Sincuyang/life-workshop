# 问题与验证队列

“代码确认”只说明静态事实；“风险”需要复现；“未验”不等同故障。修复时保留编号，写复现、修复依据、通过命令及日期，不能靠删除记录结案。

| 编号 / 状态 | 证据和可能影响 | 下一步与验收 |
|---|---|---|
| K01 高 · 测试合同漂移，代码确认 | scripts/smoke.ps1 查 data-tick；当前 Overlay 用 data-screen-tick。zoom-visibility-smoke.ps1 依赖旧的今天 title、六条线和 ≤1.8 的线宽，当前 TodayControl 提供 data-today-button，CardLinks 用屏幕像素。旧报告不能直接判定当前产品回归。 | 隔离数据复现后只改脚本；按可见 singles、屏幕线宽、定位跨度和真实触点检查，不能删掉断言换通过。 |
| K02 高 · 恢复完整性风险 | backup.restoreBackup 的 merge 分支只 bulkPut 少数活动设置。studio.v1.*、people:*、profile:*、life.market.v1 均存 settings。不能承诺追加恢复含作品和安装历史。 | 用两个空临时用户目录测试导出、merge、replace，比对栏目 ID 映射、作品、素材、媒体和原库；明确预期再修，不在用户库覆盖。 |
| K03 中 · 缓存清理范围，代码确认 | public/service-worker.js 的 activate 删除所有非当前名缓存；若同源有其他应用可能误删。原生 main.tsx 的缓存清理有前缀限制，两者不同。 | 隔离同源放无关测试缓存与旧壳，升级后核保留范围。变更需发布范围授权。 |
| K04 中 · 跨端风险 | AppShell 与 TimelineCanvas 对窄屏判断不同。窄窗口非触控、宽屏触控及旋转后工具条遮挡未实机验证。 | 按测试手册覆盖 767/768 两侧、粗指针和横屏，记录工具可达性与焦点。 |
| K05 中 · 草稿与副本边界 | StudioBox.convert 提取模板字段名；已有事件仅复制部分属性，coverAssetId 指向的本地图库照片没有经该路径自动复制。 | 产品若要求完整复制，先明确快照与绑定、隐私与体积，再用图库封面、内嵌图两类验收。 |
| K06 未验 · 发布环境 | 本地 Web 构建不能证明 APK 资源、Worker 部署和缓存更新有效。 | 需要时分别验证旧版升级、冷启动、离线再入、模拟双端冲突。禁止默认连接生产。 |
| K07 中 · 删除残留风险 | store.deleteCollection 删除事件、栏目与部分关系，未见同步删除对应 studio.v1.*、people:*、profile:* 的步骤。 | 用临时栏目新增作品后删除，检查设置、备份、同步残留。先确认保留策略，禁止直接清理用户库。 |
| K08 中 · 主题媒体容量与兼容性 | 主题画布使用内嵌媒体，单段视频 8 MiB，蓝图 24 MB。大量复制可能超过导出上限。部分编码在不同浏览器无法播放。旧客户端不能可靠保留新字段。大媒体对同步的独立硬限见 K11。 | 保存大量媒体前先做完整备份，导出超限时在作品副本上精简媒体。后续用接近上限的合成数据核对播放、导入、内存、同步和恢复，追加恢复风险同时见 K02。 |

主题画布轮次没有关闭 K01–K07。K02 也可能导致追加恢复后只有时间线摘要，作品缺失时摘要仍可查看。主轴测试脚本漂移与创作空间浏览器脚本分别跟踪。

## DeepSeek 接管基线补充 · 2026-12-26

以下为在 `1d4c440` 上做的只读静态审查及接管运行记录；除 K09 的运行现象外未做运行时复现。保留原编号与原文，不把静态确认说成已实测修复。

| 编号 / 状态 | 证据和可能影响 | 下一步与验收 |
|---|---|---|
| K09 中 · 浏览器回归偶发超时（现象确认，根因未知） | 接管首次运行 `node --experimental-websocket scripts/studio-smoke.cjs spaces` 退出 1：艺术视图保存方案后 `Page.captureScreenshot` 75 秒超时；同一 DOM 仍显示 13 主题、两套方案与“方案已保存”，未收集到 JS 运行时异常。紧接重跑退出 0 并输出 `Creative checks passed`。GPT 留下的 `studio-spaces` 旧目录也已有 `failure.png`。首个失败工件另存 `artifacts/visual/studio-spaces-deepseek-failed-run1`，重跑日志 `artifacts/context/creative-smoke-run2.log`（忽略目录）。根因未知，不能证明业务代码无问题或已修复。 | 再跑复现并给各阶段耗时；判断是 CDP/Edge 截图阻塞、动画/渲染过重还是其它。保留失败原件；只有连续稳定通过才关闭。不要以无条件重试或删掉截图断言冒充修复。 |
| K10 低 · 测试入口可能假通过（代码确认） | `scripts/creative-checks.cjs` 只导出异步函数，直接 `node scripts/creative-checks.cjs` 没有执行断言却退出 0。实际执行入口是 `node --experimental-websocket scripts/studio-smoke.cjs spaces`；旧 TESTING 只写了标准入口。 | 在脚本加“仅可被 require 或必须显式 --run”的 CLI 防护并在 TESTING 写正确命令；不得把空跑的退出码当覆盖证明。 |
| K11 高 · 大画布可阻断整库云同步（代码确认，未对真实 Worker 实测） | `Studio.tsx:35,98-101` 把一个栏目全部作品存为单条 settings `studio.v1.<id>`；`StudioTools.tsx:56-70` 允许 8 MiB 内嵌视频和 data URL 图片。`cloudflare.ts:203-215` 把整行稳定序列化后分批上传，`cloudflare-sync/src/index.js:69,114` 拒绝 `payload.length > 5_000_000` 的变更并令整批 400 `invalid_changes`；`cloudflare.ts:379-403,465-487` 抛错时基线不前进，`CloudSyncRuntime.tsx:15` 每 60 秒重试。约 3.75 MiB 视频的 base64 或十余张较大图片即可让该栏目甚至整库同步持续失败，手动 local/cloud 解决不了“仅本地超限且无冲突”的记录。 | 用隔离 IndexedDB + mock Worker 造一个 >5,000,000 字符的合法画布，记录请求/响应与后续重试。先明确是保存前校验并提示、将媒体移到 assets/blob 通道，还是 Worker 支持分块；属于 K08 的同步子风险，改协议前记录 DECISIONS。 |
| K12 中 · 同一作品可有两个摘要入口（代码确认） | `store.ts:892-901` 的 `duplicateEvent` 用 `...source` 保留 `studioId`；`linkStudioEvent` 只拒绝“已指向其它作品”，不拒绝同一画板已有另一事件。`StudioTools.tsx:12-13,28` 用 `find` 取第一条已关联事件并把它从 available 排除。复制 PinBoard 摘要后两张卡都指向同一作品，PinBoard 只认其中一条，另一条无法从该面板解除。 | 明确“一幅作品一个时间线入口”还是允许多入口；前者复制时清除 `studioId` 并保留正文，后者为每条关联提供一致的管理/解除，并写回归用例。 |
| K13 中 · 删除图库素材可令新引用静默断裂（代码确认） | `store.ts:806-814` 与 `AssetLibraryPage.tsx:53,109` 只按 `assetRefs` 阻止删除/显示引用；但 `CreativeSpaces.tsx:62-65` 的画布照片引用（`source.type="asset"`）和 `ArtDesk.tsx:151,189` 指定的背景/节点照片只保存素材 ID 到 settings，不写 `assetRefs`。删除后卡片/艺术背景才变“原内容已移除”/失效。 | 为两类引用补引用登记或删除前扫描 settings 中引用并阻止，提示具体位置；用合成图库图执行“引用→删除→刷新”。与 K07/K11 一起检查同步/备份影响。 |
| K14 中高 · 双端同步时 Studio 旧快照可能覆盖新内容（机制确认，待双端复现） | `Studio.tsx:54-58` 只在挂载（或 key 改变）读一次 `studio.v1.*` 到 state，`save`（98-101）整体回写该数组；`CloudSyncRuntime.tsx:14-18` 自动同步，`cloudflare.ts:507-508` 拉到变化只调用 store `initialize()`，不更新 Studio 的内存。若 B 停在 Studio，A 修改并同步，B 自动拉到后不刷新旧 state，再在 B 任意编辑会整库写回旧数组；基线已指向 A 的版本，下一次同步可能把旧版当新变更推上去。此加载方式至少可追溯到 `4d259b8`，本轮新增媒体/字段扩大后果，尚未双端实测。 | 用两个隔离浏览器 profile + mock/临时后端记录顺序和最终值；修法方向为 Studio 订阅 settings 变更/与同步协调或保存前版本校验。属核心同步/画布状态，须任务明确覆盖并回归冲突流程。 |
| K15 低 · PinBoard 默认日期可超出输入范围（代码确认） | `TopicCreator.tsx:75-76` 允许 0001–9999 的起止日期；`StudioTools.tsx:17` 以 `board.start` 作为默认 `date`，而 50 行日期输入固定 `min=2000-01-01`/`max=2100-12-31`。时间轴主题从 1990 年开始时，“放回人生时间线”默认值 rangeUnderflow，表单校验阻止提交，需手改日期。 | 将默认日期夹到 2000–2100 或按真实主轴范围统一约束；用日期范围边界（1990、1999-12-31、2000-01-01、2100-12-31、2101）做表单测试。 |
| K16 中低 · 人生树节点可被挂到非节点导致孤立（代码确认） | `LifeTree.tsx:74-75` 的“连接到”候选来自 `parentsFor(board.cards,card)`；`lib/lifeTree.ts:59-67` 只排自身与后代，没有过滤 `isNode`。而 `Studio.tsx:174,182,232,390` 与 `lib/lifeTree.ts:37-58` 的树绘制/自动生长仅处理 `isNode` 卡片。先插贴纸/文本/手绘，再把它设为节点上级，该节点及后代就从树 limb 消失；自动/自由切换也不恢复。 | 让候选列表/`parentsFor` 只返回 `isNode`，或在设置时拒绝非节点；用插贴纸→连接→切换模式→刷新→生成分叉的隔离用例。 |
| K17 中低 · 动态配色下“节点颜色”控件无效（代码确认） | `ArtDesk.tsx:183-190` 的全局“所有节点→节点颜色”只写 `art.node.fill`；`ArtScene.tsx:130` 在 `art.palette>=5`（年龄、阶段、季节、心情、事件类型、密度、背景照片）优先用 `colors[i].color`，无视 `node.fill`。选这些色彩模式后调节点颜色预览不变，控件没有禁用或解释；逐事件 override 才可能生效。 | 明确交互：要么动态模式下禁用/标注全局填充，要么让动态色只作用于轴线而节点遵循填充。补一条选择动态配色后改填色的 DOM/逻辑断言。 |
| K18 中 · 自由塑形树枝复制后仍用原手动坐标（代码确认） | `lib/studio.ts:60-67` 的 `duplicateSelection` 只平移 `x/y`，原样继承 `branch.manual`。`Studio.tsx:258-265` 的粘贴用该函数；`lib/lifeTree.ts:52-56` 在自由塑形时优先 `branch.manual`。拖过或生成的带手动坐标节点复制到新位置后，下一次自动生长/自由塑形切换/生成分叉等重排会把副本拉回原位置，与原节点重叠。 | 复制时同步平移或清空副本的手动坐标（保留父引用重映射），用“自由塑形拖动→复制粘贴→切自动再切自由/刷新→位置不重叠”的场景验证。 |
| K19 低 · 拖动树中装饰物会误切自由塑形（代码确认） | `Studio.tsx:362-366` 在人生树拖动任意选中项时写 `branch.manual`，`396-397` 结束拖动无条件设 `treeMode:"自由塑形"`，未判断被拖项是否 `isNode`。在自动生长树里只拖动贴纸/文本/手绘，布局结构不变却切到自由塑形，后续新枝不再自动排布。 | 仅在拖动集合含树节点时改手动坐标/模式；补“自动树拖动装饰元素后模式仍为自动”的用例。 |

DeepSeek 接管基线未关闭 K01–K19 中任何既有问题。K11–K19 是对中断前新增代码/既有同步机制的只读审查结果，不是本轮修复；在实现修复前仍以代码证据为准并保留未知标记。`creative-checks.cjs:79` 以固定 3600 ms 等待 3200 ms 轮播，只余 400 ms，可能是潜在抖动放大因素，尚未证实，先记技术债务。
