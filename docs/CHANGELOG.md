# 交付变更

## 2026-12-31 · [Android 0.4.3](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.3) · K111 相册内选图与时间线展示

相册支持从手机图库或电脑多选照片，资料库共用原件。导入默认不创建事件。可在导入结果或单张预览中选择新建记录、关联已有记录，或按拍摄日分组到独立时间线。更新应用内下载入口并保留旧版安装包。

## 2026-12-31 · 资料库与相册增强（已整合 5173）

批次内复用去重索引，按月份查看本批素材，多个相册、标签和分类可一起整理。新增条件收录、跟随独立时间线、单相册排除与恢复、分页和跨页排序。修正追加恢复时无栏目旧事件的跨空间错绑。已通过 5282 人工验收，随 [Android 0.4.2](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.2) 发布。README 与应用下载页均指向新版 APK。

## 2026-12-30 · Android 0.4.1（4）

时间线编辑与展示共用右侧导航和全屏按钮，竖屏纵向编辑的新增、素材箱和滑块排在同一列。长屏手机、平板旋转时保留单侧工具区。应用内下载改指 0.4.1，原 GitHub Release 保留旧包。

## 2026-12-30 · 竖屏展示与全屏浏览

竖屏展示去掉上下两排工具和固定底栏。右列保留导航、全屏、返回、回忆、布局、方案、更多和纵轴滑块。横屏编辑与展示支持全屏和原地退出。

## 2026-12-30 · 本地体验

手机记录页移除独立标题栏和整行空周。横屏时间线改为右侧单列工具栏，收起页面导航与位置滑块，Android 手机短横屏进入时间线时临时隐藏系统栏。

## 2026-12-30 · Android v0.4.0 追加体验包

GitHub Release 已更新精简工具栏、日历、沉浸回忆、横屏操作与提醒的下载说明。追加 compact-actions 调试 APK 和校验文件，保留原标签、源码及历史安装包。

## 2026-12-30 · 精简工具栏

手机展示栏从两行收为一行，390×844 下由 103px 降至 53px。触控横轴编辑和素材箱收起次要工具，记录编辑按需展开心情、活动速记和特殊事件。未改变存储或同步。

## 2026-12-30 · 界面切换

页面、时间线布局、日历与卡片、资料库、素材箱和常用弹窗增加短过渡。启用系统减少动态效果后跳过本批动效。

## 2026-12-30 · 横屏空间

横屏素材箱与画布并排，进入触屏展示时收起素材箱。经典展示滑块收细，底部时间轴和绳墙在短手机横屏或宽平板横屏共用一行日期和位置控制。

## 2026-12-30 · 时间线

去掉重复的关键倒计时浮窗，修复进入展示后导航消失的问题。素材箱增加最近、收藏快捷入口和可调面板，区分拖放、滚动与点选放置。

## 2026-12-30 · 自动回忆

播放时自动收起控制栏，支持手动展开。放大单卡和短横屏绳墙里的照片，优化竖屏拼贴。单卡收起时可切换「看全 / 铺满」。保留事件状态、原图查看、播放范围和展示方案。

## 2026-12-30 · 导航与字体

更新移动底栏和侧栏图标、设置列表和记录快捷按钮，添加可离线使用的常用界面字体子集。保留日历照片日期样式、已有手势和用户内容字体。

## 2026-12-30 · 事项提醒

重要事项和近期安排支持设定本机提醒。添加网页到时弹窗、安卓系统通知与重启重排逻辑，支持改期、关闭和删除后取消旧提醒。

## 2026-12-30 · 移动导航

首页收起重复顶栏，资料库、搜索和外观切换统一从侧栏进入。底部时间线打开展示，侧栏时间线保留编辑。

## 2026-12-29 · 日历顶部操作

缩小多选和快捷记录按钮并移至岁数卡旁，给月历留出更多可见空间。

## 2026-12-29 · 展示模式滑行

修正底部轴、单绳、多绳墙在首帧时间差为零时提前结束滑行的问题。按住刹停不再误开详情。新增卡片和图形触摸反馈，保留自定义样式、日期位置和自动回忆播放逻辑。

## 2026-12-29 · 记录页照片与普通保存

多事件长按预览支持拼贴、摘要与翻页。新增拍照和资料库关联，日历和卡片可直接保存。编辑时可选的已有素材 ID 与照片导入、事件修改在同一事务提交。Android 新增外部相机意图查询，未新增相机权限。

## 2026-12-29 · 触控与短横屏

收窄订阅，缩放与拖动合帧，减少坐标写回和离屏渲染。补充可中断的惯性、日历和图片复用、横屏方案与播放设置可达性及[性能回归检查](PERFORMANCE.md)。

## 2026-12-29 · 交互审查后续与手机横屏

- 横屏收起底栏，导航抽屉分栏，筛选、创作工具、事件操作与播放控制尽量侧置。旋转保留原内容和交互状态。
- 完善搜索与探索返回、计划直达、备份提示、资料库多选确认、记录返回、工作流导入引导、空间管理、洞察范围及本地验收包提示。未改数据结构、同步协议、相机算法或正式发布配置。

## 2026-12-29 · 设置归并与手机横屏

- 侧栏将云同步、备份恢复与应用下载统一到设置，支持切换外观及从子页返回，三个旧链接保持可访问。导航抽屉的栏目与菜单合并滚动，设置常驻底部。
- 时间线合并浏览与展示的入口，编辑手势由编辑和完成切换。手机横屏把工具和定位放到画布两侧，展示中的底部轴、照片绳、照片墙与自由画布同步适配，时间滑块保留水平方向。未调整时间坐标、记录、数据库或同步协议。
- 见[交互审查](INTERACTION_REVIEW.md)。本地 APK 单独命名为 LifeWorkshop-0.4.0-settings-debug.apk，未公开发布。

## 2026-12-29 · 本地时间线和资料库交互

- 触控时间线把日期和记录定位移到底部。横轴的工具面板按筛选、外观、编辑与管理分组。展示方案增加设置跳转，回忆布局选择适配窄屏。
- 资料库多选栏新增删除入口。先展示受影响的记录、原件和保留项，确认后批量处理。

## 2026-12-28 · 本地提交与正式队列

已保存 5173 整合成果，保留 K102、K103、K105 分支历史并同步任务镜像。未发布。

## 2026-12-28 · 岁数卡、重要事件与照片排布

- 岁数卡可按周岁或年份查找、只看有记录的年龄，返回时定位原卡。数量、封面和详情遵循日常时间轴可见性。
- 重要事件弹窗支持手机横竖屏，切换或关闭时确认是否放弃未保存的编辑。
- 均匀排列新增「多看几张」「均衡」「突出照片」，保留手动调整。同步补齐分类、触控、媒体容量与关系网络回归。仅在本地主区集成。

## 2026-12-28 · 云同步 v2 已整合至 5173，未部署

- 5271 验收通过。新端每轮检查服务能力和旧接口封锁状态，保护近期安排、归档策略及发生状态。v2 Worker 拒绝旧版读取、写入、查询冲突及访问媒体。旧记录不回填。
- 经追加授权修复上传途中服务降级导致的误报。原件或记录批次的回执不可信时停止提交后续批次。保留上次同步位置，重试可识别已写入的行。

## 2026-12-28 · 近期安排和回忆归档（5251 验收通过，已整合至 5173）

- 首页可查看全部安排，处理过期事件及批量撤销。新建、改期、快速记录和分组建事件区分计划与事实，用户手动排除后改期保持排除。
- 事件管理可找回隐藏、普通及未标注记录，保留工作空间范围、原件与多线关系。搜索、资料库和作品在普通轴无法定位时改为打开记录详情。
- 回忆、艺术轴和作品引用使用同一资格规则。补充备份往返、混合版本暂停保护、日期组合及浏览器回归。详见 [数据合同](DATA_MODEL.md)。

## 2026-12-28 · 统一数字记忆主区整合（本地未提交）

5239 通过人工验收后整合至 5173。资料库支持独立原件、导入整理、相册和独立时间线，支持按拍摄日分组、混合选片与自动回忆。纳入 K69 备份与同步保护、K99 旧库选片兼容及 K104 追加恢复的人物与图谱快照映射。保留首页分色、日历和既有展示布局。详见 [当前状态](CURRENT_STATE.md)。

## 2026-12-28 · 主控自主调度规范（本地未提交）

从 [AGENTS](../AGENTS.md) 接入任务分级、依赖调度、工作树接管和三级验证。沿用本机共享任务池，以[看板](TASK_BOARD.md)解释交付阶段，保留 CLI 原状态与权限边界。未改变业务功能、任务工具和数据库。

## 2026-12-28 · K56（本地未提交）

横向编辑时间线增加密集记录收纳，聚合卡为右下缩放栏预留空间。

## 2026-12-28 · K54、K55（本地未提交）

- 整合底部轴、单绳、多绳墙的图形显示和均匀排列优化，保留原始记录和严格时间比例。

## 2026-12-28 · 人生素材箱与工作流（主工作区，未发布）

合并导航并保留内容库旧链接。共享选项可用于时间线、编排和创作空间。作品可以保存为模板、导入导出或用于 AI 助手生成独立作品。整库备份合并恢复补齐画布素材编号映射，备份格式不变。

仅记录可定位的变化和兼容性，不复制功能清单。目录结构以 [协作入口](../AGENTS.md) 为准。尚未发布的工作注明工作树状态。

> 2026-12-26 的模型交接快照 `1d4c440` 已收存下文当时标为“未提交/工作树未提交”的内容；旧标题保留以反映当时状态，后续以本文件和 [当前状态](CURRENT_STATE.md) 为准。

## 2026-12-26 · 协作基线 · 未提交

- 新增项目说明、当前状态、专题记忆与七项仓库技能；新增按需读取、静态审查、文档一致性检查和 SVG 连线回归。
- 不改业务 UI、数据、依赖、构建命令和已存在的云部署说明。基线前已有图标与壳文件工作树差异，未打包或提交。
- 发现旧脚本与当前选择器、线宽约定不一致，追踪 K01。测试执行结果见 [当前状态](CURRENT_STATE.md)。

## 基线前的 Git 线索

来源为提交标题，需追溯时使用 git show 对照具体差异，不等于发布记录。

| 提交 | 主题 |
|---|---|
| 4d259b8 | Android 更新与旧 Service Worker 缓存 |
| a1c60e9 | 创作空间与日常功能 |
| 8a653e0 | 时间分析和自我洞察 |

## 2026-12-26 · 主题画布 · 工作树未提交

- 在原创作空间中增加 12 类主题创建、预设与空白选择、无日期自定义轴，扩展原时间轴及自由画布。新增手绘、媒体、装饰、组合、图层、吸附与连线工具，修正曲线节点位置和窄屏首站阅读比例。
- 总时间线沿用事件创建和定位，摘要按栏目打开原作品。保持 Dexie v10、备份 v5、画布蓝图 v1，新增可选数据见 [数据合同](DATA_MODEL.md)。K02、K08 影响作品迁移和大媒体，未实测旧版回存。
- 逻辑、类型、构建、主轴连线、隔离 Edge 代表场景通过，验证范围见 [测试手册](TESTING.md) 与 [交接](CURRENT_STATE.md)。未发包、未同步线上、未改全局视觉。

## 2026-12-26 · DeepSeek 接管基线、备份与交接文档 · dev/deepseek

- 检查 GPT 中断时的工作树：34 个既有文件修改、37 个新增文件；未发现硬编码密钥、环境变量文件或私人照片，补全 `.gitignore` 并验证忽略样例；把 0 字节残留 `.git/index.lock` 移出索引竞争路径并保留副本。没有删除、覆盖或回滚 GPT 的源码与资源。
- 在原 `main` 上创建并推送交接快照 `1d4c440b4284a1a6eef627881b9d5adf9bff633a`（快进 `4d259b8..1d4c440`，未强推）；从该快照创建并推送 `dev/deepseek`。GitHub 远程为既有公开仓库 `Sincuyang/life-workshop`，登录账号有 admin/push 权限。快照提交说明标记 GPT 额度耗尽、开发中断、可能含未完成功能。
- 在新分支完成接管文档：新增 `docs/HANDOFF.md`，重写 `docs/CURRENT_STATE.md`，扩充 `docs/KNOWN_ISSUES.md` 与 `docs/TESTING.md`，并把 HANDOFF 纳入 `AGENTS.md` 入口与 `scripts/context.cjs` 检查。没有业务代码修复或行为改动；没有改全局 UI、数据协议或发布。
- 基线验证：`npm test`、`node scripts/timeline-contracts.cjs`、`npm run typecheck`、隔离 `npm run build -- --outDir artifacts/context/deepseek-baseline`、`node scripts/context.cjs check`、`node scripts/context.cjs audit`、标准 `studio-smoke` 均退出 0。扩展 `studio-smoke spaces` 第一次因 CDP 截图超时退出 1，第二次通过，记为 K09；记录 K01–K19（其中 K11–K19 为对快照的只读静态复核，未复现修复）。没有 Android/真机、生产同步/部署或真实库恢复验证。未刷新 `dist/` 或发布任何产物。详见 [交接摘要](HANDOFF.md) 与 [当前状态](CURRENT_STATE.md)。

## 2026-12-26 · K11 大画布同步上限防护 · dev/deepseek

- 先复现：mock Worker 按真实硬限拒绝超过 5,000,000 字符的单条变更时，旧 `runSync` 抛 `invalid_changes`，基线不前进。根因是主题画布整个栏目存成一条 `studio.v1.*` settings，内嵌媒体后容易超过 Worker 的单条负载上限并阻断后续同步。
- 新增 `src/sync/payload.ts` 共享稳定序列化和单条上限；`src/sync/cloudflare.ts` 复用并在联网前拒绝超限本机变更，不拉取/上传任何改动、不推进基线，报出具体记录及压缩媒体提示。
- `src/pages/Studio.tsx` 保存前校验完整 settings 行：阻止正常数据增长到上限外并明确提示“未保存”，保留上次已保存状态；旧超限数据加载时提示，只允许严格变小以删除/压缩媒体逐步恢复。同步修正插入、粘贴、拖动/更新、附件、撤销等入口对失败结果的后续副作用。
- 回归：`scripts/regression.cjs` 增加 5,000,000 恰好允许、+1 拒绝、旧超限仅严格变小允许及 mock Worker 预检测试；`scripts/studio-smoke.cjs` 在隔离合成 IndexedDB 验证超长标题被拒、提示出现、输入恢复、数据库长度不变。实测 `npm test`、`npm run typecheck`、隔离 `npm run build -- --outDir artifacts/context/k11-build` 退出 0。标准浏览器脚本有一次合成 WebM 等待超时，重跑通过；`spaces` 继续出现 K09 间歇失败，诊断重跑通过，不能当稳定。
- 同步更新 [已知问题](KNOWN_ISSUES.md) K09/K11、[数据合同](DATA_MODEL.md)、[交互](INTERACTION.md)、[能力](FEATURES.md)、[测试](TESTING.md)、[决策 D06](DECISIONS.md)、[当前状态](CURRENT_STATE.md) 与 [交接](HANDOFF.md)。K11 状态为**客户端防护已实现，待真实 Worker/设备端到端复验，未关闭**；未改 Worker/D1 协议、Dexie schema、备份版本或媒体存储架构，未部署或发布新构建。

## 2026-12-26 · K02 追加恢复保留画布、人物、档案与安装历史 · dev/deepseek

- 先失败回归：新增 `scripts/restore-regression.cjs` 并纳入 `npm test`；在修复前 `backup.ts` 上失败于“merge 必须把人物设置复制到新栏目键”。根因是 merge 只写入活动设置，且复制事件保留旧 `studioId`/`personId`，新栏目缺少对应画布、艺术方案、人物、档案和市场安装/收藏。
- 新增 `src/lib/mergeSettings.ts`；`src/backup.ts` 的 merge 把恢复栏目的 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*` 复制到新栏目键，重映射事件、素材、人物、重要事件引用及附件/照片/override 关联；市场安装生成新 ID并映射分类、模板、图标，收藏去重追加，现有设置保留；生日仅目标缺失时带入，设备偏好不导入。保留栏目内画布/方案 ID，失效的跨记录引用不沿用旧 ID。详见 D07。
- 回归：`npm test`（原 `regression.cjs` + 新 `restore-regression.cjs`）退出 0，`npm run typecheck` 退出 0，隔离 `npm run build -- --outDir artifacts/context/k02-build` 退出 0（1833 模块，主 JS 1,158.62 kB / gzip 363.53 kB，CSS 108.44 kB，仅 >500 kB 警告）。新回归覆盖 merge/replace、现有数据保留、完整引用映射、安装历史、生日优先级与孤儿设置不落库。
- 真实隔离浏览器补充验证：新增 `scripts/restore-browser-smoke.cjs`，在临时 Edge profile 的真实 IndexedDB 上执行 merge，起始 1 栏目/6 事件恢复为 2 栏目/7 事件，画布 2 幅、引用/艺术方案/人物/市场副本正确；实际打开恢复画布渲染 6 张卡且无运行时异常，输出 `REAL_BROWSER_RESTORE_CHECK_PASSED`。`restore-regression.cjs` 导出合成数据供其复用。
- 同步更新 [已知问题](KNOWN_ISSUES.md) K02、[数据合同](DATA_MODEL.md)、[交互](INTERACTION.md)、[能力](FEATURES.md)、[测试](TESTING.md)、[决策 D07](DECISIONS.md)、[当前状态](CURRENT_STATE.md) 与 [交接](HANDOFF.md)。**K02 已修复并验证**；仍待非阻断的补充覆盖（含真实 Blob 的导出文件从备份页导入、连续两次 merge、大数据/中断）。未改备份 v5、Dexie schema、导出逻辑或 Worker，未部署/发布。

## 2026-12-26 · K12 主题画布摘要入口唯一性 · dev/deepseek

- 新增纯逻辑 `src/lib/studioLinks.ts` 与浏览器回归 `scripts/studio-links-smoke.cjs`；`src/store.ts` 的 `duplicateEvent` 复制时移除 `studioId` 得到独立事件，`linkStudioEvent` 在事务内同栏目/同画板发现其它入口即拒绝，解除仍允许。保持 PinBoard 原有单入口交互；无新依赖、无界面样式修改、无数据结构/表/备份/同步协议变更。
- 验证：`npm test` 通过并新增摘要链接纯逻辑断言；`npm run typecheck` 通过；真实隔离 Edge profile 的 `STUDIO_LINKS_BROWSER_CHECK_PASSED` 证明副本/数据库无 `studioId`、原摘要仍关联、第二入口被拒、解除后可重新关联且最终仅一条。更新 K12 状态/修复记录、DATA_MODEL、INTERACTION、FEATURES、TESTING、CURRENT_STATE、HANDOFF；K12 关闭。历史重复入口未自动迁移，仍由 PinBoard 逐条解除；不擅动用户数据。

## 2026-12-26 · K13 统一画布/艺术素材引用保护 · dev/deepseek

- 新增纯逻辑 `src/lib/assetUsage.ts`，统一扫描 `studio.v1.*` 图库卡片 `source`/`fileIds` 与 `axis.art.v1.*` 的 `photo`/`node.asset`/`overrides[].asset`；store 删除素材/删除事件清理孤立素材前在事务内使用同一规则，图库用现有 `liveQuery` 展示引用来源并禁用被引用素材删除，复用既有样式未做视觉改造。D09 记录派生扫描而非写入 `assetRefs` 的取舍。
- 严格风险验证：`npm test`（原回归、restore 回归与新增引用扫描断言）通过，`npm run typecheck` 通过；定向真实隔离浏览器 `studio-links-smoke.cjs` 通过并输出 `ASSET_USAGE_BROWSER_CHECK_PASSED`：画布/附件/艺术引用阻止删除、资产与 Blob 保留、无引用可删、删事件只清理无 settings 引用的孤立素材、图库页按钮禁用并列出位置。按新增风险分级规则，本任务未改构建产物/其他页面，不重复全套 build/studio/restore 浏览器检查。
- 回写 K13 状态/记录、DATA_MODEL、INTERACTION、FEATURES、TESTING、DECISIONS D09、CURRENT_STATE、HANDOFF 与 AGENTS 的快速/标准/严格开发模式；无数据库 schema、备份格式、同步协议或依赖变更。K13 关闭。

## 2026-12-26 · K15–K19 Studio 低风险批量修复 · dev/deepseek

- 按标准模式合并同模块五个局部问题：K15 PinBoard 日期夹到 2000–2100；K16 人生树父级候选只允许节点；K17 动态色彩下禁用无效的全局节点颜色输入并说明用“当前事件”覆盖；K18 自由塑形复制时同步平移 `branch.manual`；K19 只拖装饰物不再写手动坐标或切自由塑形。逻辑提取为 `pinDateValue`、`parentsFor` 过滤、`usesDynamicNodeColors`、`movesTreeNode` 等纯函数供 UI/回归复用。
- 修改文件：`src/lib/studio.ts`、`src/lib/lifeTree.ts`、`src/lib/axisArt.ts`、`src/components/ArtScene.tsx`、`src/components/ArtDesk.tsx`、`src/pages/Studio.tsx`、`src/pages/StudioTools.tsx`、`scripts/regression.cjs` 及交接文档。无 schema/备份/同步/依赖变化。
- 验证：`npm test` 与 `npm run typecheck` 退出 0，新增纯逻辑断言覆盖日期边界、父级过滤、动态色阈值、manual 平移与树拖动判断；按效率规则不重复全量构建、整套浏览器或真实拖动/视觉验证。K15–K19 关闭，真实复杂拖动、触控与视觉优化仍留高级模型。

## 2026-12-26 · K14 Studio 外部更新刷新与保存冲突防护 · dev/deepseek

- `src/pages/Studio.tsx` 用现有 Dexie `liveQuery` 监听当前栏目 `studio.v1.*`，检测外部/同步写入后重载最新作品、清空过期 undo/选择并提示；本地 `save` 经 `pending` 串行，在读写事务内比较实际存储与保存前快照，过期则拒绝覆盖并重载最新值、提示本次未保存。保留 K11 上限校验和 K13 素材规则，不改 Worker、同步协议、schema、依赖或视觉。
- 新增 `scripts/studio-sync-smoke.cjs`（临时 Edge profile、真实 IndexedDB）；严格模式验证 `npm test`、`npm run typecheck`、隔离构建 `artifacts/context/k14-build`（1835 模块，主 JS 1,163.37 kB / gzip 365.16 kB，仅 >500 kB 警告）、标准 `studio-smoke` 及新检查 `STUDIO_SYNC_REFRESH_CHECK_PASSED` 全部通过。定向场景证实外部改名/新增卡后自动刷新并提示，随后本地编辑保存仍保留远端新卡。
- 回写 K14 状态/记录、K09 未关闭、DATA_MODEL、INTERACTION、FEATURES、TESTING、CURRENT_STATE、HANDOFF。K14 关闭；未真实连接生产 Worker 或两台真机，K04/K06、K09/K10 与 K11 端到端验证仍保留。

## 2026-12-26 · K07 删除栏目/工作空间清理归属设置 · dev/deepseek

- 新增纯 `src/lib/collectionSettings.ts`；`src/store.ts` 的 `deleteCollection` 与 `deleteWorkspace` 在既有删除事务中同步移除被删栏目的 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*`，保留其它栏目与全局素材/模板/分类/市场/偏好（D11）。修复孤立设置残留并继续备份/同步的问题；不新增素材自动清理策略。
- 验证：`npm test` 新增四类键断言并通过，`npm run typecheck` 通过；真实隔离浏览器 `studio-links-smoke.cjs` 追加 `COLLECTION_DELETE_BROWSER_CHECK_PASSED`，证实删栏目/工作空间后四类 settings、对应事件/容器消失，原栏目 `studio.v1.*` 保留，K12/K13 断言仍通过。未重复构建/Studio 全流程/备份浏览器（不影响）。K07 关闭；未使用素材保留策略按 D11，后续可由产品另定清理流程。

## 2026-12-26 · K05 素材箱事件独立副本快照补全 · dev/deepseek

- 新增纯 `src/lib/eventSnapshot.ts`；`StudioBox.tsx` 在副本模式预加载当前栏目图库图片封面（经已有 `readMedia` 压缩成 data URL），独立副本快照标题、图标、完整正文、日期、`specialConfig.fields` 与封面；不保留 `source`/事件 ID/标签等绑定或事件专属数据，加载中禁用该副本并标注“封面加载中”（D12）。
- 验证：`npm test` 新增快照纯逻辑断言并通过，`npm run typecheck` 通过；真实隔离浏览器 `studio-links-smoke.cjs` 追加 `EVENT_SNAPSHOT_BROWSER_CHECK_PASSED`，用合成 PNG 图库封面事件在 UI 切到独立副本并加入画布，确认落库卡片无 `source`、`photo` 为 `data:image/webp;base64,...`、正文与结构化字段正确且 DOM 显示。K12/K13/K07 既有检查继续通过；未重复构建/整套 Studio 回归。K05 关闭；不复制画布无法承载的视频/标签/心情等事件属性，需求引用更新时用原引用模式。

## 2026-12-26 · 测试可靠性 K10/K09 · dev/deepseek

- K10：`scripts/creative-checks.cjs` 加直接运行防护，输出正确入口提示并退出 2，不再空跑返回 0；`spaces` require 路径不变。
- K09 增强（不关闭）：播放回忆固定 3600ms 等待改为条件等待 `.art-controls` 出现 `2 /`；`studio-smoke.cjs` 拖动 press 增加短让帧；截图失败信息带名称/耗时，便于定位。仅测试脚本变更。
- 验证：直接运行 `creative-checks.cjs` 退出 2；修改后 `spaces` 首次退出 0、`Creative checks passed`。K10 关闭；K09 仍开放观察，未通过无条件重试/删断言宣称修复。更新 KNOWN_ISSUES、TESTING、CURRENT_STATE、HANDOFF、CHANGELOG。

## 2026-12-26 · K03 Service Worker 缓存清理范围 · dev/deepseek

- `public/service-worker.js` 的 activate 清理改为仅删除 `life-workshop-` 前缀下过时缓存，保留其它同源应用缓存；与原生清理前缀一致，不改缓存名称、安装清单或 fetch 策略。
- 验证：`npm test` 新增 Node VM 以真实 service-worker 代码执行 activate，模拟当前本应用缓存、旧本应用缓存、无关同源缓存，输出 `Service worker only removes obsolete life-workshop caches and preserves same-origin other apps`，全部测试通过。未部署/真机/全套缓存升级验证（发布环境 K06 仍开放）；按标准模式不重跑构建/浏览器等无关检查。K03 关闭。

## 2026-12-26 · v0.4.0 Android APK 正式发行 · dev/deepseek

- 将 Android `versionCode` 提升至 3、`versionName` 至 `0.4.0`；下载中心的 Android 入口更新为 v0.4.0 发行包并标明调试签名版。提交 `0879454c9da859143cbc81e54cda688d44cf3124` 已推送并打附注标签 `v0.4.0`。
- 用 `npm run android:debug` 从最新源码实际构建：Vite 1837 模块、Capacitor 同步、Gradle `assembleDebug` 成功。APK 5,580,375 字节（约 5.32 MiB），`aapt2` 确认包名 `com.sincuyang.lifeworkshop`、versionCode 3 / versionName 0.4.0、minSdk 23、target/compile SDK 35；`apksigner` 验证 v1/v2 签名通过，签名证书为 Android Debug（SHA-256 `38685473…6ad2ba`），不用于应用商店。
- 校验值：APK SHA-256 `56fb948f050da93fbbff0ac2565ade4b4931165c53c0526ec94b65d23c44ba66`。APK 内嵌 Web 资源为最新 `assets/public/assets/index-C95nzUvM.js` 与 `index-LtcdMFjh.css`，并确认包含 v0.4.0 下载 URL；`npm test` 在 version bump/下载入口修改后退出 0。
- GitHub 发行：<https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0>，release id `498517248`，非草稿/非预发布；GitHub API `/releases/latest` 已核对为 v0.4.0。上传资产 `life-workshop-android-v0.4.0-debug.apk`（5,580,375 字节，API digest 与本地 SHA-256 一致）及 `.sha256`（105 字节）。本地副本在忽略目录 `dist/android/`。
- 未连接 ADB 设备，未执行真机安装、旧版覆盖升级或离线启动；也无法下载 v0.3.0 旧资产核对签名证书是否相同（网络失败），因此旧版升级兼容性未证实。Release notes 已提示签名不一致时先完整备份再卸载重装。K06 真机/升级/离线验收仍未关闭。

## 2026-12-26 · 自主项目管理与多模型协作机制 · dev/deepseek

- 复用现有 docs/scripts，不新增第二套平行文档：新增唯一机器可读状态源 `docs/project-state.json`（10 项功能地图、12 个模块导航、K01–K19 统一任务/风险/依赖/验收/真实提交、D01–D13 决策索引、当前焦点/下一步、v0.4.0 发行）；说明/证据/历史仍在原专题文档。
- 扩展 `scripts/context.cjs` 增加 `status`、`tasks`、`task <ID>`、`features`、`feature <ID>`、`lookup <关键词...>`、`claim <ID> <model> [branch]`、`release <ID> [model]`，后两者使用新库 `scripts/project-state.cjs`。认领拒绝已完成/已认领/模型不匹配及重复进行中任务；check 同时验证 JSON 结构、文件/模块/任务/提交/决策引用与 AGENTS 索引。
- `AGENTS.md` 整合自主需求处理协议、重复工作防护、认领/释放/并行 worktree 边界、模型分工与最少用户介入；D13 记录单一状态源与轻量非分布式认领取舍，不引入 RAG/MCP/多智能体框架/依赖。
- 验证：`node scripts/context.cjs check`、`status`、`lookup backup`、`task K11` 均运行正常；新增 `scripts/project-state-regression.cjs` 并纳入 `npm test`，验证校验/查询/重复认领拦截/模型路由/释放恢复/临时副本 claim-release CLI。输出 `Project-state validation, lookup, duplicate-claim guard, model routing, release and temp-file claim CLI passed`。仅管理文档/工具，不改业务代码/数据/协议，不重复业务类型检查/构建/浏览器测试。D13/CHANGELOG/CURRENT_STATE/HANDOFF/TESTING 同步。

## 2026-12-26 · 跨会话、跨模型与并行协作体系 v2 · dev/deepseek

- 项目状态升级 schema 2：任务状态统一为 pending_analysis/pending_claim/in_progress/blocked/waiting_review/waiting_merge/completed/paused；K11 → waiting_review，K04/K08 → paused（等待 GPT），K06 blocked，其余保留真实完成证据；加入 complexity/lease/branch/worktree/progress/events 字段。
- 可靠并发：共享运行状态放 Git common dir `.git/lifeworkshop/state.json`，所有写操作用原子 mkdir 锁 + 临时文件 rename，锁残留 30 秒可恢复；`docs/project-state.json` 为提交镜像。认领带 4h 租约（`LW_LOCK_TTL_MS` 可调）、heartbeat、progress、`message/events`、过期接管保留进度；claim 检查依赖 completed、模型推荐、in_progress 文件重叠。旧 D13 的仅 JSON 单进行中限制由 D14 替代；跨机器/不同克隆的分布式锁仍未实现，需 Git 推送/人工协调。
- 并行/合并：`worktree <ID> <model>` 原子认领并创建 `.worktrees/<ID>` + `task/<ID>` 分支（.gitignore）；`transition` 执行 waiting_review → waiting_merge → completed 审核/合并流转，完成需 commit；`message` 支持 interface.changed/conflict.warning/dependency.completed/task.handoff/review.requested 等事件；`reassign`/`--override` 供动态模型调整且保留原因。新增 lw-takeover、lw-claim、lw-review-merge Skills（复用原 lw-workflow/lw-handoff）；AGENTS 新增用户五类自然语言指令和 v2 开工协议。D15 评估后暂不引入 MCP/RAG/多智能体服务，Node CLI 为共享接口，不可执行脚本客户端再考虑 MCP。
- `intake "<需求>"` 自动预览相似功能/任务、按分号拆分、风险/复杂度/推荐模型/验收草案；`--add` 写入 pending_analysis，疑似重复拒绝（确需新建 --force）。
- 验证：`npm test`（含 v2 管理回归）通过；在临时目录用 4 个真实 Node 子进程同时 claim 同一任务仅 1 成功，验证临时共享锁。真实仓库 CLI smoke：并发认领 K09/K01 均成功、progress 写入 gitHead、heartbeat 续租、events 可读、release 恢复；实际 worktree 创建/清理成功；测试后恢复无锁基线，不污染任务历史。未改业务源码/数据/发布资产，不重复业务类型检查/构建/浏览器检查。最终 check/audit 见 CURRENT_STATE。

## 2026-12-26 · 模块化架构与多版本构建审查提案（仅审查，未实施）

- 新增 [MODULARIZATION_PROPOSAL.md](MODULARIZATION_PROPOSAL.md)：记录当前 React/Vite/Capacitor/Zustand/Dexie 架构证据、静态全量 import/AppShell 固定导航/1897 行 store/统一 schema 备份同步/全局 Tailwind/单包构建等耦合点；提出 core + journal/timeline/insights/library/materials/studio/spaces/assistant/sync/download 目标边界与依赖、构建时模块清单 + Vite 静态裁包 + Android flavor、运行时布局、备份/同步/包名签名策略、P1–P5 成本风险及待用户决策。
- 任务池录入 `K20`（pending_analysis，推荐 GPT，risk/complexity high），记录需求/提案交接事件；功能地图新增 `F-VARIANTS` 状态 **unimplemented**，明确仅完成提案，没有变体构建、代码剔除、运行时布局或签名变更。修实 `intake --add` CLI 返回 state 的 bug（此前状态校验失败会拒绝写入，已实际录入 K20 验证）。
- 未改业务源码、vite/Capacitor/Android 配置、DB/备份/同步或发布资产；未运行构建/浏览器/typecheck。仅文档/管理状态，按严格风险先等用户确认后才能进入 P1/P2。当前版本仍为 v0.4.0 APK。

## 2026-12-26 · 完整版内聚第一步：统一模块注册与导航元数据（K21）

- 用户确认暂缓多变体，先做完整版并尽量低耦合、高内聚。新增 `src/modules/registry.json`（13 个页面模块的路由/标题/副标题/图标名/导航文案/桌面与手机顺序/主入口/计数类型）与 `src/modules/registry.ts`（唯一页面组件组合根，类型约束注册表）。
- `src/App.tsx` 由注册表生成全部页面路由，仅保留两个旧路径重定向；`src/components/AppShell.tsx` 删除固定标题表、桌面链接数组、手机底部主入口数组与手机菜单二维数组，改为从同一注册表派生；桌面顺序/文案、手机底部四项、手机菜单顺序（含“全局搜索”）、事件详情标题全部保持原样。完整版仍静态加载所有模块、单一 bundle；无运行时隐藏、无多变体构建、未拆 store/DB。
- 验证：新增 `scripts/module-registry-regression.cjs`（唯一 id/路由、13 模块完整元数据、桌面与手机顺序/文案、四主入口、注册表消费者检查），纳入 `npm test`；`npm run typecheck` 通过；`npm run build` 通过（1839 模块，单 JS 1,164.83 kB/gzip 365.91 kB，CSS 108.46 kB）；临时 Vite + 真实 Edge `studio-smoke.cjs baseline` 通过。另修复 `transition` 无 `--commit` 时参数过滤 bug，管理回归对真实活跃 claim 隔离，避免合法进行中任务导致测试误报。最终 check/audit 见 CURRENT_STATE。D16 记录取舍。

## 2026-12-26 · AI 创作助手容错导入（K22）

- 新增纯解析器 `src/lib/aiImport.ts`：优先标准 `JSON.parse`（包括 Markdown JSON 代码块/回复中提取的成对对象），标准失败后仅最小修复 Markdown 多余反斜杠、注释、字符串内原始换行/控制字符、尾逗号，合法转义及正文保留；BOM/首尾空白、多代码块选择数据块、前后说明文字兼容；旧 YAML 继续作为显式/后置兼容。失败返回中文说明、原文行列/字符位置、详情、可修复项，不修改/丢弃原文。
- `assistant.ts` 抽出 `draftFromData`，新增显式 `validateCardGraph`（cards 为对象数组、唯一 ID、parent 必须存在、自环/循环给出链路），继续经 `readBoard` 校验完整蓝图/日期/主题/连线，原 `extract`/`draft` 入口与旅程轴数据不变。`Assistant.tsx` 点击解析先标准语义，失败显示中文错误/位置，有“一键修复并预览”；修复失败保留 textarea 原文，修复成功后保留原文并显示处理项与预览，可创建画布/安装；小 CSS 调整错误区域可读性。
- 测试：新增 `scripts/assistant-import-regression.cjs` 并纳入 npm test，覆盖标准/围栏/多代码块/正文、ChatGPT/DeepSeek/豆包/Gemini 代表格式、BOM/CRLF、合法转义不破坏、尾逗号/注释/字符串换行、截断错误位置/原文保留、cards 结构/重复 ID/parent/自环/多节点循环、原作品更新保留父级和旧入口 extract；输出 `AI assistant import formats, safe JSON repair, Chinese diagnostics/positions, card graph validation and legacy extraction passed`。真实临时 Edge `assistant-browser-smoke.cjs` 验证失败保留、修复预览及落库正文，输出 `AI_IMPORT_BROWSER_CHECK_PASSED`。`npm test`、`typecheck`、`build`（1840 模块、JS1,174.00kB/gzip368.99kB、CSS108.63kB）通过。无 DB/备份/同步/发布变更，未重发 APK。D17/FEATURES/TESTING/CURRENT_STATE/HANDOFF/项目状态同步。
- 提交：`792ab208f7df448fdef9fe55e9b4927a1d3c9647`（K22 completed；自查，无独立第二模型审查）。未改 Studio 数据模型/DB/云同步/Android。

## 2026-12-26 · 人生树与 AI 创作升级阶段一（K23）

- **局部 AI 创作：** 既有 AI 助手在已选人生树节点时显示六种动作（扩展分支/完善当前/拆解目标/学习路线/优化结构/补充说明）；`selectedContext` 自动携带选中节点、祖先路径、直接子节点，正文/日期/字段值仅在用户勾选隐私后才进入提示词。默认提示词改为要求独立 json 围栏代码块并只返回增量 cards；明确写“删除/移除”才可 remove。
- **安全增量：** `draftFromData(...scopeRootId)` 强制新增/修改/删除只能位于选中节点子树，禁止经 AI 删除当前选中根；`placeNewNodes` 同模式只将新增节点放在父节点附近、不移动原节点，自由塑形给新节点写 manual；跨模式/新作品保留原 layout。返回 `stats{added,modified,removed,removedCards}` 与差异；预览显示新增/修改/删除数量，删除需确认，取消不改数据。`Assistant` 新增 apply 到当前作品，保留另存副本。
- **撤销/重做：** Studio 新增未来栈/重做按钮，Ctrl+Shift+Z/Ctrl+Y；新编辑清空 redo，外部更新、保存冲突、切换作品清空 undo/redo；保存/刷新/重开从最终结果恢复。历史是当前打开期间内存，不持久化。无 DB/schema/备份/同步/发布修改。
- **测试：** `assistant-import-regression.cjs` 追加 selectedContext、局部统计、只布局新增、旧坐标保持/输入不变、scope 越界拒绝、删除确认数据展示；`npm test` 通过。真实 Edge `life-tree-ai-browser-smoke.cjs` 通过：模板创建→选节点→六动作/提示词→局部新增两层→预览→应用→撤销/重做→刷新保持→删除确认取消/确认→撤销恢复，输出 `LIFE_TREE_AI_BROWSER_CHECK_PASSED`。`typecheck` 与全量构建（1840 模块，JS1,181.06kB/gzip371.67kB，CSS109.47kB）通过。阶段二至五任务 K24–K27 仅登记，未声称实现。D18。
- 提交：`d5e3fab0a459174cdb9a5560697b214d200b8dc4`（K23 completed；自查，无独立第二模型审查）。K24–K27 仍 pending_analysis，未实现。

## 2026-12-26 · 统一画布结构配置与跨场景 AI 公开能力（K28，补充要求）

- 审查确认现有8种 mode：时间轴、人生树、旅程轴、自由画布、星系图、故事册、成长路线、自定义轴；藤蔓生长是主题表现而非结构。现有 Studio 公共编辑/选择/拖动/缩放/保存/素材/history、readBoard、AI 容错已是共享底座；没有新增未来思维导图/知识关系图等类型，也不声称统一聚焦/折叠/语义缩放/智能布局/进度已实现。
- 新增 `src/lib/canvasProfiles.ts`：配置每个结构 kind/summary/scope（树 subtree 其余 selection）、promptRules、example、actions 和 `nodeOnly`。Assistant 根据当前 mode 动态生成提示词/示例/动作：树保留六动作与子树强制归属；时间轴/旅程轴/故事册/成长路线/自定义轴/自由/星图只限制既有节点修改/删除在选中项，允许新增相关内容且不强制 parent、唯一根或单一顺序语义；完善/说明类通用动作不限为树专属。`draftFromData` 增加 scopeStrategy selection 模式，新节点可无 parent，仍由 readBoard 校验原字段/日期/位置，所有示例有效。修正 D18 树专属动作假设（D19）。
- K24–K27 统一改为画布级任务范围（按结构启用聚焦/折叠/语义缩放、跨结构智能布局/移动、可选进度/模板、多结构性能），均仍在任务池 pending_analysis 未实现。
- 验证：`assistant-import-regression.cjs` 遍历8 profiles/examples/scope/nodeOnly动作，中文树原有断言保留；新增时间轴/自由选择范围新增与越界修改/删除拒绝。`npm test`、`typecheck`、`build` 通过；真实 Edge `life-tree-ai-browser-smoke.cjs` 与 `canvas-ai-browser-smoke.cjs` 均通过（后者验证时间轴显示3动作、动态提示无树单根规则、无 parent 新增、统计/应用/旧位置保持），输出 `CANVAS_AI_BROWSER_CHECK_PASSED`。未改 DB/主题渲染/schema/发布。D19/FEATURES/ARCHITECTURE/TESTING/HANDOFF/state 同步。
- 提交：`ed07b0e0255595b6b6a12ca546295a3c44a7bf7b`（K28 completed；自查，无独立第二模型审查）。K24–K27 仍 pending_analysis，未实现。

## 2026-12-27 · 时间轴双向导航与今天定位系统（K29）

- 新增 `timelineNavigation.ts` 统一模型（横向真实 camera AXIS 世界坐标、纵向原生 scrollHeight/clientHeight/scrollTop）与共享 `TimelineNavigator.tsx`/CSS：仅在内容超出视口显示；可拖动/点击/键盘 track thumb、左右或上下方向箭头，单步/按住连续/松开/取消停止/边界禁用，桌面/触控尺寸与按压缩放，不改写事件。
- 横向导航连接 camera `panX/setCamera/persistCamera`，fixedCardZoom 继续 reproject；卡片、刻度、图片、连线同相机同步。纵向 `ElementTimelineNavigator` 独立监听真实 scroll 不驱动事件列表全重渲，滚动持久化沿用。TodayControl 原按钮复用，方向切换以横向中心日期/纵向可见日期互相锚定，纵向锚点多帧稳定且用户交互即取消自动定位；导航 footer/rail 占布局，不遮盖内容；导航显隐的纯高度变化不再中断今天动画。
- 今天标记：`TodayMarkerHorizontal` 用真实 `camera.panX+dateToAxisX(today)*zoom` 绘细线在卡片后和独立屏幕空间胶囊标签，范围外贴边；`TodayMarkerVertical` 在日期列表倒序中插入独立“今天”行（无当天事件也可定位，不遮盖卡片）。两方向用 `useTodayKey` 按真 localDateKey 每分钟/焦点/可见性刷新；真实日期变化模拟验证。D20/FEATURES/ARCHITECTURE/TESTING/HANDOFF/project-state 同步。
- 验证：`npm test` 全通过，新增 `timeline-navigation-regression.cjs`；`typecheck`、`build`（1844模块、JS1,198.66kB/gzip376.80kB、CSS113.94kB）通过。真实 Edge `timeline-navigation-browser-smoke.cjs` 通过：空余隐藏、今天居中/标记坐标/时区换日、缩放 thumb、横纵拖拽实时/释放稳定、卡片+刻度同步、单步/按住/停止/边界、纵横方向日期锚点、原生滚动、窗口 resize、390px模拟触控按钮/轨道尺寸与不遮挡。未做真机/上千事件性能；未发布 APK。
- 提交：`697df4db057324672440e1ca818c91cdf72f7814`（K29 completed；自查，无独立第二模型审查）。未改事件/DB/主题数据，未重发 APK。

## 2026-12-27 · 个性化时间轴展示模式与展示方案（K30）

- 复用现有 PresentationRecord/presentations 表与原始时间轴：新增可选版本化 `display` 配置（五风格模板、横向/纵向布局、主题/纯色/渐变/图片背景、轴颜色/粗细/节点/刻度/今天样式、卡片底色/圆角/阴影/边框/密度/纵向间距、图片比例/尺寸/覆盖方式/圆角/密度、分类/事件展示白黑名单、描述/日期/图片显隐）和 collectionId/timelineViewId 作用域、旧记录默认修复、每 collection 默认 settings。原始 events/assets/assetRefs/blobs 与 DB version 未改；删除方案不删业务数据，修改视觉不写原始事件，展示视图读取同一事件源。
- TimelineCanvas 增加独立 `mode=showcase` 分支，桌面和手机有展示模式入口/返回；展示中隐藏编辑工具、检查器、纵向增改按钮，保留缩放/导航/今天与方案栏。PresentationDialog 重做为草稿式工作室：新建/实时预览/保存当前/另存为/复制/重命名/删除/切换/设默认；保存当前只更新对应自定义方案，另存/复制生成新独立 id，内置不可覆盖；未保存关闭回退含方向恢复。新增现有预设 Modern/Magazine/Album/Journal/Custom 与卡片/图片/轴/内容桥接；纵向 gap、NormalEventCard 描述/日期、图片适配等实际渲染，保持原编辑选中/拖拽/横纵组件。
- 测试：新增 `presentation-schemes-regression.cjs` 并入 npm test；`presentation-mode-browser-smoke.cjs` 实测编辑模式兼容、独立模式、草稿预览/取消、A/B 独立配置、保存/另存/复制/改名/删除/切换/默认、共享事件更新、原事件快照不变、重载恢复、390×844 移动布局和返回编辑。`npm test`、typecheck、build（1845模块，JS1,233.34kB/gzip385.78kB，CSS115.90kB）通过。限制见 HANDOFF §32
- 提交：`21270527a8caadfdce7f0970a0171c85d4931956`（K30 completed；同模型自查，无独立第二模型审查）。未改 DB version/原事件表，未重发 APK。。
## 2026-12-27 · 事件记录日期选择器升级为纵向连续滚动日历（K31）

- 记录页主日历移除左右箭头/横向滑动手势，新增 `src/features/journal/JournalCalendar.tsx` 与 `calendar.ts` 固定虚拟月轴纯函数：真实 overflow-y 原生滚动（鼠标滚轮/触控惯性/滚动条），2000-01至2100-12连续排列，仅挂载视窗附近少量月份；顶部正在浏览月份随阅读线 rAF 同步；尾部空间可定位最后月份。今天/年月跳转不改变已选日期；点击日期仍走原 Journal `show(date)` 记录表单流程。日期计算沿用 `monthCells` 本地年月逻辑，2028闰日等准确。
- `JournalPage` 的旧左右月按钮/type=month/单月横滑删除，studio照片查询覆盖全部可视月份；外页 overflow hidden、内滚动 overscroll contain/touch-action pan-y；更新样式与提示。未改事件存储/编辑通用对话框/数据表。
- 验证：新增 `scripts/calendar-regression.cjs` 并入 `npm test`；真实Edge `journal-calendar-browser-smoke.cjs` 验证跨年标题、鼠标滚轮双方向、年月跳转、2028-02-29新建及同日再编辑、今天快捷不误选、显式今天点击打开表单、390×844真实touch上下滑与外层不滚。`npm test/typecheck/build`通过（1846模块，JS1,238.13kB/gzip387.58kB，CSS117.04kB）。临时Vite已停，未重发APK
- 提交：`c33a1472b35c8d54e8cece28c026ea90a3d86c0c`（K31 completed；同模型自查，无独立第二模型审查）。未重发 APK。。

## 2026-12-27 · K32 全览/演示双模式与相机恢复（阶段 A+B 已完成并验收，范围 STABLE，未提交）

- **问题与范围：** K32 早期未提交增量出现两独立缺陷：Timeline Overview 将 fixedCardZoom 的固定屏幕偏移误当可缩放世界坐标，导致 fit pan 把卡片/轴推出视口；Studio 退出后 ResizeObserver 把全屏→编辑的尺寸差加到刚恢复相机，旧 rAF/70ms/330ms 恢复互相覆盖。仅修这两条相机/坐标链并统一 K32 双模式，不改 K30 展示方案/K31 日历，不改数据库/schema、原事件与 Studio Project 数据结构。
- **Timeline 阶段 A：** 新增 `src/features/timeline/timelineOverview.ts`、`scripts/timeline-overview-regression.cjs`、`scripts/timeline-overview-browser-smoke.cjs`；修改 `TimelineCanvas.tsx`、`package.json`（新纯回归加入 npm test）。free/fixed 纯投影与实际渲染公式一致，fixed 保持日期锚点屏幕偏移不变量；Overview 临时 free-scale、按全部实际可见卡+完整轴安全边界求 `.08..1` 最大 fit并居中，不可容纳时保下限+提示。进入不改/持久 fixed 偏好、不重投影/不写临时 camera/事件；退出恢复原 edit camera/panel/selection/quick-create/viewport。effective 模式覆盖 renderer、wheel/pinch、拖动/时间调整边界、zoom/fit、Quick Create、导航 commit；普通 Edit 固定卡 reproject/保存保留。横向 Overview 隐藏 footer 防 fit 改变 viewport，纵向仅滚动非完整自动 fit。
- **Studio 阶段 B：** 仅修改 `src/pages/Studio.tsx` 生产代码，新增 `scripts/studio-modes-browser-smoke.cjs`。相机权威 `camRef.current` 由唯一 `commitCamera` 同步更新再镜像 React，所有 pan/pinch/wheel/zoom/fit/拖后机位/resize/退出均通过它；viewMode 也由唯一 commit 同步 ref/state。`modeTransactionRef` 单调 token；Edit 外首次进入保存 camera/viewport/panel/ids/multi/tool/ai，Overview↔Presentation 保留原 Edit 快照，退出同步恢复并由 layout effect 记录最终 stage，旧 token 不提交。删除 pendingCameraRestore/postExitCamera/modeTransitionTimer/animateModeCamera/modeTransition、70/330ms、旧 rAF fit、320ms CSS transform；ResizeObserver 只记录尺寸，仅普通 Edit 无恢复事务时做一次半差补偿。Studio.tsx 内加 `[data-studio-mode-switch]` 第二行复用共享样式以实际支持直接互切。Overview 可正常拖卡；Presentation 拖卡只是 pan、Delete/编辑不生效。未改 CanvasModeBar/index.css。
- **验证：** 纯回归新增 Timeline 模型并保留 public Canvas modes。真实 Edge 输出 `TIMELINE_OVERVIEW_STAGE_A_BROWSER_PASSED`（1440×900+390×844 fit、实际 DOM/相机公式、zoom/pan/Fit、偏好/数据不改、退出恢复、normal edit fixed reprojection）及 `STUDIO_MODES_STAGE_B_BROWSER_PASSED: 67 checks`（Edit↔Overview/Presentation、直接互切、快速同任务/连续事务、退出即 pan/zoom/拖卡、撤销重做自动保存、panel/selection/tool、普通 resize、ResizeObserver、Presentation只读、移动触控）。最终 `npm test/typecheck/build`、两新浏览器回归、既有 `studio-smoke.cjs` 宽回归（含分组/连线/Blueprint/媒体/触控）、`git diff --check`、`context.cjs check` 均通过；构建 JS 1,247.47 kB/gzip391.06 kB。补充复核 K30 展示浏览器通过；K31 日历浏览器收尾复跑两次在 `Input.dispatchTouchEvent` CDP 45 秒超时，K31 代码未改且纯 calendar 回归通过，该测试环境异常按 K31-OBS/K09 登记，不写最终全绿。自动范围桌面 Edge+CDP 390×844 模拟，非实体真机；旧 navigation smoke 一次日期交接失败后原样重跑通过，根因未确认，不关闭 K09。
- **收尾文档/状态：** AGENTS.md 已补长期验收规范；ARCHITECTURE、DESIGN_SYSTEM、INTERACTION、TESTING、FEATURES、DECISIONS(D23)、KNOWN_ISSUES、HANDOFF §34、CURRENT_STATE、结构化状态同步。最终用户审阅原则上通过交付并明确要求将 K32 置 `completed`、已验收范围置 `STABLE` 且不 commit/push：任务状态现为 `completed`，`engineeringState:"STABLE"` 仅列 `acceptedStableScopes` 的 **K32-A Timeline Overview** 与 **K32-B Studio 模式相机恢复/ResizeObserver 事务**；其他模块不自动 STABLE。正常完成必须有真实 commit，本次经用户明确批准未提交交付，任务 `commits:[]` 保留真实事实并记录 `completionEvidence.kind="user-approved-uncommitted-delivery"`；为支持该窄例外仅调整 scripts/project-state.cjs 完成校验并同步 AGENTS 规则，不改业务/样式/测试逻辑。收口后语法检查、project-state regression、npm test、context check、diff check通过；对照 waiting_review 备份其他任务/features/modules/decisions 均未变。HEAD a2581c0，无 commit/push，不将 completed/STABLE 写成已有交付提交或发布。已知遗留完整保留 KNOWN_ISSUES：移动共享条右侧按钮裁剪、旧 Timeline navigation smoke 间歇、Studio 模式动画暂缓、纵向 Timeline 不自动 fit、种子卡片重叠、实体机未验、非编辑持续 resize/模式中刷新缺专项证据、K31 补充浏览器 touch timeout；原 K01/K04/K06/K08/K09 等不关闭。旧未通过 WIP `overview-modes-browser-smoke.cjs` 已删除并由两新专项脚本替代，原件保存在快照；K32 未提交增量/快照不是提交历史。


## K33 · 艺术轴方案复用 · 2026-12-27

时间轴设计新增保存并展示，展示模式可按栏目检索已保存艺术轴，创作空间演示可复用其样式播放本画布节点。

## 2026-12-27 · K36 Explore 探索空间（预览，待验收，未提交）

- 新增 `/explore`：注册到模块表/桌面侧栏，移动保留原五入口，探索放入完整抽屉；应用青绿 Creative 大厅、真实封面主题卡、名称/描述/数量、搜索、三种排序、创建/编辑、确认移除、无结果/空态。详情六视图概览/时间/相册/内容/计划/画布；桌面/平板/手机响应式，移动六tab 3×2可见、创建与内容选择为底部sheet。
- 只读复用来真实内容：当前栏目事件、全局素材/assetUrls/assetRefs、重要计划、现栏目Studio作品。事件用原EventDialog、素材/作品定位原入口；相册按显式资产ID去重、无内容保持空。初始建议主题仅由现存ID构成且界面标明预览。
- **主题/编辑/关联均为内存预览，不入库、不备份、不同步、刷新重置；不改/复制/删除原件，不调用栏目删除，不新增数据库/依赖。** 实现文件：新增 src/lib/explore.ts、src/pages/ExplorePage.tsx、src/pages/explore.css、scripts/explore-regression.cjs、scripts/explore-browser-smoke.cjs；修改 registry.json/registry.ts 与 module-registry-regression.cjs（14模块，旧五项primary不变）、package.json（Explore纯回归入npm test）；同步 docs/ARCHITECTURE/DESIGN_SYSTEM/INTERACTION/FEATURES/TESTING/KNOWN_ISSUES/DECISIONS(D24)/HANDOFF/CURRENT_STATE/project-state。没有修改Timeline/Studio/Library/Home生产逻辑或K34/K35成果，既有未提交修改保留。
- 验证：npm test、npm run typecheck、npm run build exit0（1856模块，CSS169.04kB/gzip33.59kB，JS1,304.06kB/gzip408.16kB，仅既有大chunk提示）；真实Edge Explore回归通过桌面1440×900、粗指针390×844/320×568/820×1180/844×390：搜索/无结果/排序/创建校验/六视图/暂存取消去重确认/移出/编辑/删除安全/真实Studio作品打开/空态刷新重置/原业务表不变/旧五入口导航。一次CDP截图超时后原样重跑全通过，按K36-V2/K09记录。任务K36 waiting_review未提交未推送，不写持久化/STABLE。

## 2026-12-27 · K38 Explore 本地持久化（待验收，未提交）

- Dexie v10→v11 只增 exploreThemes/exploreMemberships（唯一 relationKey 索引），不回填。新增 Explore Repository、纯记录规则、liveQuery catalog hook；K36 ExplorePage 去掉内存 Map 与自动建议播种，提供本地主题/已归档/回收站书架、真实创建编辑、独立归档、软删/恢复、仅回收站的永久脱敏墓碑。按 workspace 展示，跨栏目事件/作品打开前定位原栏目。
- 成员只存四类原件稳定 ID 与来源：event/work 当前同空间校验，asset/plan 仅显式 global；确定性 SHA-256 关系 ID、幂等添加、多主题各自独立、移出保留行、重入复用 ID。失效原记录保留并明确显示不计正常内容，主题恢复绝不恢复原件。
- 追加 findExploreAssetUsage 至 deleteAsset 拒绝与 deleteEvent 孤立清理检查、素材库用途提示；仅必要引用保护。未改同步 allowlist/Worker/D1、备份、Studio 存储或原件生命周期。
- 文件：src/db.ts/types.ts/lib/exploreRecords.ts/lib/exploreRepository.ts/features/explore/useExploreCatalog.ts/lib/assetUsage.ts/store.ts/pages/ExplorePage.tsx/explore.css/pages/AssetLibraryPage.tsx；package 加纯回归；新增 persistence pure/browser scripts，旧 Explore browser smoke 转为新验收入口；docs/DATA_MODEL 等同步。
- 验证：纯 persistence regression；真实 Edge 完整链路（归档/软删恢复/purge最小墓碑/多主题去重/移除重入/失效事件计划作品/素材保护/第二空间显式global/删空间保留全局素材及原主题/合成v10升级）通过，桌面与390/320/820/844布局；最终 npm test/typecheck/build 见 TESTING/CURRENT。K38 waiting_review未提交；仅本地、不宣称同步/备份v6/原件恢复。

## 2026-12-27 · K40 测试体系与CI/CD工程规范（未提交）

- 重写 docs/TESTING.md 为十部分权威规范（目录职责、六类测试、数据/环境管理、实测命令、A-D故障、验收矩阵、报告、CI/CD边界），原有模块历史明细保留附录。
- 新增 scripts/run-verified-check.cjs：无依赖、顺序命令、完整日志、统一JSON报告、复用/自启Vite、自身资源清理；package新增 test:types/context/report/explore/fixture/build/browser:explore/browser:explore:polish 薄别名。实际验证 typecheck/test/context/build/media-fixture/browser-explore-persistence exit0，browser-explore-polish exit1真实产品回归，报告artifacts/test-results。
- 新增 .github/workflows/ci.yml：push main/devdeepseek、PR main、dispatch/call；ubuntu verify与windows浏览器Explore持久化回归、报告 artifacts保留14天，非PR且验证通过后的delivery-package只生成人工下载候选web包/SHA，不部署。YAML本地解析通过；无GitHub远端触发/部署，不冒充CI绿。
- 更新 AGENTS/TESTING/ARCHITECTURE/FEATURES/KNOWN_ISSUES/DECISIONS D26/CURRENT_STATE/project-state。未改正式产品代码/依赖/发布；此前K38.1修复/未提交工作与失败证据保留。

## 2026-12-27 · K38.1-R1 Explore手机触控尺寸修复（待验收，未提交）

- 仅src/pages/explore.css在粗指针媒体内恢复Explore hero创建按钮min-height48，解决通用44规则后置覆盖。390×844/320×568/820×1180浅暗实测48px、文字居中，无Sheet/布局回归。
- 新runner：browser-explore-polish exit1（原移动A类已消失，余1024横屏B类断言要求单列与当前舒适两栏设计冲突，本次未改断言）；browser-explore-persistence、typecheck、Explore纯回归、build exit0；原K40失败报告/截图保留。详见CURRENT/KNOWN/TESTING。

## 2026-12-27 · K41.1 Explore 1024px横屏响应式断言校准（待验收，未提交）

- 只改scripts/explore-polish-browser-smoke.cjs：保留合理的1024触摸横屏两栏（644主内容+282档案+26间隙，952内容区，无溢出）；768/820保持单列档案下移。真正DOM测量在结构化info；不修改产品CSS、数据/Repository、K40 runner/CI或旧触控标准。
- 拆分viewports断言并增强主/档案宽度、并排、间隙、sticky、列内无溢出、操作命中与不重叠检查；补small-320×568真实coverage（浅暗主按钮48px、暗Sheet16px字段/44px底部按钮、6tabs/4操作44px、无溢出）不删除既有步骤。
- 最终browser-explore-polish exit0（六组通过、161 events/0 errors）；typecheck、Explore纯回归、build通过。旧K40/K41失败报告与日志保留。

## K33 · 艺术轴展示方案整合 · 2026-12-27

时间轴新增艺术轴展示模板，统一预览、参数、保存与切换，兼容旧版艺术轴及创作空间，保护展示素材。

## K33 · 艺术轴应用回退 · 2026-12-27

修复艺术轴预览后直接完成导致画布恢复旧方案的问题。手机弹窗为底部操作预留空间。

## K43 · 沉浸式时间轴展示 · 2026-12-27

新增展示专用底部轴、单绳与多绳墙，接入方案管理和独立相机，增加日期投影、聚合、保存恢复及浏览器交互回归。未提交、未发布。

## 2026-12-27 · K44 自动回忆播放统一时钟与按周拼贴（待验收，未提交）

- ArtDesk原setInterval序号轮播改requestAnimationFrame连续时钟；进度条、日期、照片/标题/计数同源，暂停继续上下项拖动定位结束停止与重播。
- 新增纯memoryPlayback计划：逐条保持同日事件顺序与日期锚点；按周聚合同周主图作响应式拼贴并覆盖周一至周日日期；空/非法日期独立不丢。无数据模型变更/新依赖。
- 新纯回归与真实Edge测试通过，手机390无溢出；typecheck/build相关展示回归通过。旧npm test租约与旧presentation browser harness限制真实记录，详见CURRENT/KNOWN。

## K45 · 展示模式自动回忆 · 2026-12-27

接续 K44，在时间轴展示模式新增自动回忆。三种布局共享六种播放单位、只读关联影像和本地播放进度。增加时钟与浏览器专项回归。未提交、未发布。

## K46 · 2026-12-27 · 自动回忆扩展

在 K45 播放器中加入单绳和多绳，复用同一时钟、日历分组、媒体和播放控制，补充绳索挂卡、换行、手势及回归用例。没有新增持久化字段或改动编辑相机。 用户验收后已整合至主工作区，在 5173 上验证，未提交。

## K47 · 2026-12-27 · 任务租约回归已验收

修复重复认领测试混用模拟时间与系统时间的问题。新增到期边界、续租保护、接管事件顺序和进度保留断言，保留四进程原子认领验证。修复已包含在 `9b31295`。

## 2026-12-27 · K48–K50 并行开发基础

固化本地开发基线，加入自然语言分配、同模型多会话身份校验、文件范围与公共路径冲突检查、任务端口、审查和集成恢复。并发回归纳入 npm test。CI 验证使用完整 Git 历史以检查提交证据，集成分支不产生自动发布。
