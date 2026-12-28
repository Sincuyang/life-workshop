# LifeWorkshop 统一数字记忆系统

**P0 · 主工作区静态审计与实施路线，待评审**

用户把一张照片放进两个相册、关联一次旅行、拿去做年度回忆，应该始终能找到同一份原件。取消相册关联或删除旅行事件后，原件仍在资料库。**首个上线条件是切断事件删除和原件销毁之间的隐式联系。**

本次范围为六份设计文档。基线为 `integration/lifeworkshop` 的 `5aef9b9` 及审计时已有的 66 个未提交文件，含未跟踪文件。下文的“已实现”表示在主区找到相应执行路径，未表示本轮实机通过。独立工作树、规划、旧交接与测试脚本均不能单独证明功能上线。未运行应用、迁移、云端操作或业务测试。

| 想确认的问题 | 阅读入口 |
| --- | --- |
| 数据放哪里，关系怎么删，旧库怎样过渡 | [数据模型与迁移](MEMORY_DATA_MODEL.md) |
| 导入、EXIF、重复文件、缩略图、手机权限 | [导入设计](MEMORY_IMPORT.md) |
| 相册怎样参与时间线，事件怎样分组和缩放 | [时间线设计](MEMORY_TIMELINE.md) |
| 临时展示怎样切换自动回忆 | [播放设计](MEMORY_PLAYBACK.md) |
| 每个阶段如何证明安全，哪里需要真机 | [验证计划](MEMORY_TESTING.md) |

## 1. 现有实现及边界

| 能力 | 现状 | 证据与缺口 |
| --- | --- | --- |
| 素材先入库 | 已实现 | [AssetLibraryPage](../src/pages/AssetLibraryPage.tsx) 的 `upload` 调 [store](../src/store.ts) 的 `importAssets`，写 `assets/blobs`，可以没有事件。首页也有仅入库入口。 |
| 一份素材多处使用 | 部分实现 | `attachAsset/setCover` 复用 ID，`assetRefs` 可关联多个事件。多处文件入口分别分配新 ID，重复选同一文件缺少统一去重。`replaceAsset` 原位替换会影响其他使用位置。 |
| 数据访问 | 部分实现 | React + TypeScript + Zustand + Dexie。[Explore Repository](../src/lib/exploreRepository.ts) 已处理范围、成员和主题生命周期。媒体、事件等仍有大量直接 `db` 读写，不能假定存在统一 Repository。 |
| 资料库和主题相册 | 部分实现 | [libraryEntries](../src/lib/libraryEntries.ts) 组织全局素材和当前栏目的记录，[ExplorePage](../src/pages/ExplorePage.tsx) 从直接素材和成员事件封面或回退图解析相册，不会展开所有附件。独立相册实体、手动排序、脱离主题的生命周期尚未实现。 |
| 事件卡片与时间线 | 部分实现 | [TimelineCanvas](../src/features/timeline/TimelineCanvas.tsx) 依栏目、视图、日期、人物、分类和方案筛选。已有卡片、日期刻度、缩放、横纵向和多种展示布局。独立时间线多对多成员、时间线与相册关系尚未实现。 |
| 标签 | 部分实现 | [types](../src/types.ts) 的事件和素材用字符串数组，视图含标签条件。未见统一标签实体或跨类型关系表。 |
| 自动回忆 | 已实现 | [MemoryPlayer](../src/features/timeline/MemoryPlayer.tsx) 和 [playbackPlan](../src/features/timeline/playbackPlan.ts) 已支持单卡、居中轴、底部轴、单绳和多绳。艺术轴 [ArtDesk](../src/components/ArtDesk.tsx) 另有逐条和按周时钟，两条路径并存。 |
| 临时混合选片 | 尚未实现 | 现有方案筛选、播放范围和未放置素材选项可复用。未见一次同时选独立相册、时间线、事件、原件并保持来源的统一会话。 |
| 采集元数据与衍生图 | 尚未实现 | 业务模型有导入时间和事件日期，未见通用拍摄时间来源、EXIF 修正记录、导入任务与可重建缩略图缓存。原图缩放显示和卡片尺寸计算已存在。 |
| 删除和恢复 | 部分实现 | [assetUsage](../src/lib/assetUsage.ts) 覆盖部分作品、方案、Explore 引用。主题有回收和墓碑。主区 `deleteEvent` 仍可能清除无其他引用的素材，未见全局原件回收站。 |
| 保存、备份与同步 | 部分实现 | [db](../src/db.ts) v11，[backup](../src/backup.ts) v5，[Cloudflare](../src/sync/cloudflare.ts) 使用集合清单及独立 Blob 路径。主区备份与同步未覆盖 Explore 两表、localStorage 中的[时间编排](../src/features/arrangement/projects.ts)和[作品模板](../src/lib/creativeRecipes.ts)。 |

**并行边界。** K68 关联图、K69 备份同步等候选不计入上表。K69 与本方案共用备份版本、引用重映射、基线和同步集合决策，由集成人先确定兼容规则。K24 的 Studio 编辑能力不作为相册前置条件。P0 不改旧任务状态，K25–K27 仍按原依赖解锁。

## 2. 规划验收场景 · 一次旅行如何流过系统

以下为目标体验，现有工程尚未打通全流程。

1. 从手机选取四个文件，其中一个与库内原件字节相同。导入结果应为三个新增、一个复用。无日期文件可见，时间线事件增加零条。
2. 将同一张照片放入「长白山」和「摄影练习」。两个相册分别保存排序和封面选择。改摄影练习的顺序不影响旅行相册。
3. 用户选择两张照片，明确确认「看天池」的事件日期、归属栏目和目标时间线。创建一个事件、两条素材关系和一条时间线成员关系。将相册关联到另一条时间线只提供浏览入口。
4. 选整条旅行时间线、摄影相册和一张散图进行展示。预览列出重复来源、无日期及失效项。启动自动回忆沿用此次选择，退出不改变原始归属。
5. 移除相册后事件仍可播放。删除事件后照片仍在库内。回收某张原件后各处显示不可用，恢复时只重新启用两端仍有效且没有主动解除的关系。

## 3. 目标架构（规划）

```text
文件选择器 → 导入任务 → MediaRepository → assets + blobs（原件）
                         ↓ 引用同一个 assetId
              AlbumAsset ← Album
              EventAsset ← Event ← TimelineEventLink ← Timeline
                           Album ← TimelineAlbum ← Timeline
              TagRelation → 上述允许标注的对象

各 Repository 的授权查询 → 来源解析、去重、时间分组 → 只读选择快照
                                                  ├→ 手动展示
                                                  └→ 播放计划 → 时钟 → 卡片 / 轴 / 绳
```

- 用户入口沿用资料库、时间线、Explore 和已有展示入口。相册可放在资料库的独立视图，不增加一级导航。Explore 的主题可同时包含计划、作品等内容，保留现有语义。
- 组件传命令和 ID，Zustand 持有选中、分页、草稿和加载状态。应用服务控制导入、关联、删除和恢复。新增访问只通过 Repository，既有 store 动作逐项转委托，保持原调用方可用。
- 实体、关系、Blob、可丢弃缓存与播放会话分层。导入任务先处理文件再开启短事务。读取时按需加载缩略图和原件，播放器不直接查询 Dexie。
- 复用 Dexie、既有测试方式和组件。不预设新依赖、数据库版本号、Worker 协议、系统权限或独立后端。存储升级、云端合同及专业编辑入口均须另行批准。

## 4. 实施顺序与写范围建议

下表为后续任务建议，尚未创建或认领。路径相对仓库根，带“拟”的文件当前无需存在。每行的验收编号见[验证计划](MEMORY_TESTING.md)。公共路径始终只给一位写入者。

| 批次和前置 | 范围及拟修改路径 | 交付与自动化验收 | 风险与并行 |
| --- | --- | --- | --- |
| M1 接口约定与原件保护，P0 通过后 | `src/lib/memory/usage.ts`、`repositories.ts`（拟），`src/lib/assetUsage.ts`、`src/store.ts` 的 `attachAsset/removePhoto/setCover/deleteAsset/deleteEvent` 及上层删除入口，`scripts/smoke.ps1` | 只读适配旧库、列全引用；先确定新旧删除断言，T01–T03 | 漏扫会误删。引用审计、夹具、播放器纯函数可分开做，store 串行。 |
| M2 增量存储与恢复，依赖 M1 和 K69 兼容规则定版 | `src/types.ts`、`src/db.ts`、`src/backup.ts`、`src/lib/mergeSettings.ts`、`src/sync/*`，必要时单独评审 `cloudflare-sync/src/index.js` | 新表和只读回退、备份往返、同步能力协商，T04–T06。未通过前禁止新增数据正式写入 | 唯一索引、旧端清空、误上传。模型、版本和合并映射由主控串行发布。 |
| M3A 媒体，依赖 M2 | `src/lib/memory/import/*`、`src/lib/memory/mediaRepository.ts`（拟），`src/pages/{AssetLibraryPage,DashboardPage,JournalPage}.tsx`、`src/components/EventDialog.tsx`、`src/features/timeline/EventInspector.tsx` | 文件复用、仅入库、时间修正、移动端和可恢复队列，T07–T10 | 配额和并发。队列、时间解析、衍生图可并行，入口切换由一人负责。 |
| M3B 相册、标签及关联，依赖 M2 | `src/lib/memory/{album,tag,timeline}Repository.ts`、`src/features/albums/*`（拟） | 自由建册、排序、移除、恢复、显式绑定时间线，T11–T12 | 可与 M3A 并行。资料库挂载点归 M3A，M3B 提供子组件。 |
| M4 时间线，依赖 M3A/B | `src/features/timeline/{TimelineCanvas.tsx,MemoryTimeline.tsx,eventMedia.ts}`，拟在该目录新增 `memoryGrouping.ts` | 按范围取数、时间建议、事件主卡与缩放，T13–T14 | 保留原编辑相机和坐标。分组算法可先用夹具验证。 |
| M5 临时展示与回忆，依赖 M3A/B 的查询接口，M4 后接入 | `src/lib/memory/session.ts`（拟），`src/features/timeline/{MemoryPlayer.tsx,playbackPlan.ts,PlaybackStage.tsx}`、`src/components/ArtDesk.tsx` | 同源选择和计划、两种播放、五布局、旧艺术轴回归，T15–T17 | 会话解析可与 M4 并行。TimelineCanvas 入口由 M4 所有者串接，艺术轴最后适配。 |
| M6 发布前验证，依赖全部前置 | `scripts/*memory*`、导入和恢复夹具（拟），既有回归与浏览器脚本 | T01–T18 重跑、真机与大库报告、回退演练 | 未通过只回退读写开关，保留新增数据、故障现场与旧读路。 |

**优先级。** 先证明原件不会被连删、旧库能安全读取和恢复，再开放新写入。可先用内存夹具并行验证相册、分组与播放。迁移、全局组件、数据库、协议和部署均不在本次范围内。

**建议评审时先确认三条产品边界。** 资料库维持全局，独立相册和时间线限定工作空间。绑定相册只提供浏览入口，选片后由用户确认建事件。首次开放回收时默认不允许永久清除，待跨设备保护机制验证后再开放。
