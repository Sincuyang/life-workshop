# 数据合同与迁移检查

## 2026-12-31 · 资料库与相册增强

沿用现有 Dexie 表、原件 ID 和 v7 备份。无 `Album.rule` 是普通相册。`smart` 按媒体类型、拍摄日起止、素材标签及分类筛选，`timeline` 指向同空间时间线。自动成员只在读时计算，`automatic` 不得写入备份。手动固定用已有成员；`removedAt + excluded` 表示该相册排除，`ruleOnly` 标识从未授权访问的规则记录。恢复跟随清除排除标记，由规则重新判断。读取回忆仍核对工作空间和事件权限。

追加恢复只对跟随来源补时间线 ID 映射，工作空间明确但无栏目的旧事件保持无栏目。批量整理复核选择快照并在同一事务内更新资产元数据、相册及成员，不复制 Blob。没有新增数据库版本或云协议。

本机提醒使用 localStorage 的 lifeWorkshop.deviceReminders.v1，按 important 或 event 前缀、原 ID 和创建时间识别来源，保存时间、提前分钟和启用时间。lifeWorkshop.reminderDelivery.v1 用于短时去重。仅跟踪已开启提醒的记录，读取失败不能当作删除。Android 原生队列放入 noBackupFilesDir。设备提醒偏好不随整库备份和云同步迁移，截止事项原有 specialConfig.reminderMinutes 仍保留，0 代表不提醒。

K71 隔离候选为 **Dexie v12**（库名 life-workshop，src/db.ts）和 **备份 v7**（src/backup.ts）。K69 联验版以 portableWorkspace 包含工作流、时间编排和 Explore，支持读取 v1–6。v12 增量表与 v7 恢复规则见 [M2](MEMORY_M2.md)，新增记忆数据仅限本地。K38 的 v5 说明为历史状态，扩展云同步默认关闭。下列为关系摘要，字段可选性以 src/types.ts 为准。两套版本号和蓝图版本独立。

| 数据域 | 记录与关联 |
|---|---|
| 容器 | workspaces → collections.workspaceId → events.collectionId。事件也有 workspaceId，旧记录部分键可选。store 删除栏目会处理其事件，不能假定是软删除。 |
| 时间与显示 | events 包含 date、x/y、width/height、contentType、eventType、specialConfig 等。activityIntervals.eventId 表示起止时间。importantEvents 有自己的起止日期和优先级。presentations、timelineViews 保存样式与视图，不能和事件内容混用。 |
| 图片与文件 | assets 是元数据，blobs 以对应 id 存二进制，assetRefs 关联素材与事件或目标，coverAssetId 指定封面。assetUrls 是临时对象地址，不写入长期文件。contentRelations 描述事件与目标的关系。 |
| 分类与模板 | eventCategories、eventTemplates、templateVersions、templateNodes。模板引用草稿和发布版本，节点以 templateVersionId、parentId、order 成树。创建实例看 buildTemplateInstanceNodes 与 eventContentNodes。contentBlocks 是另一组内容记录，contentLibraryItems 管组和选项。不要通过修改草稿反向更新既有实例。 |
| 设置 | settings 按 key 存 value。时间线相机 timelineCameraV3、方向和竖向滚动位置等各自持久化。按栏目区分 studio.v1.<id>、people:<id>、profile:<id>；life.market.v1 保存本地安装记录和收藏。分类与模板表本身不按栏目分表。 |

素材引用有两类来源：事件的 `assetRefs`，以及 settings 内 `studio.v1.*` 卡片 `source.type="asset"`/`fileIds` 和 `axis.art.v1.*` 的 `photo`/`node.asset`/`overrides[].asset`。后者不写入 `assetRefs`（它面向事件），由 `findSettingsAssetUsage` 从当前设置派生；`deleteAsset` 与 `deleteEvent` 的孤立素材清理都在事务内检查它，图库用 `liveQuery` 展示并禁用删除（D09）。

`studio.v1.*` 是单条并发写入单元（K14）：Studio 用 Dexie `liveQuery` 监听本栏目行，外部/同步写入与已保存快照不同时重载内存并清空旧 undo；本地保存串行化，在读写事务内比较实际存储与保存前快照，不一致时拒绝覆盖并重载最新值。该保护不改变行结构或同步冲突协议。

栏目归属设置的删除遵循 D11：删除栏目时移除该 ID 的 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*`；删除工作空间时清理其下所有栏目的这些键。素材库和全局模板/分类/偏好不在此清理范围，素材仍按图库引用规则管理（K07/K13）。

StudioBox 的独立事件副本只写画布可承载的快照字段（标题、字形、正文、日期、结构化字段、图片封面 data URL），不保留 event/source 绑定或事件专属元数据（D12）；源事件仍是普通事件记录，画布卡片中的内嵌图片与图库 Blob 是两份数据。

## 导出与传输

- 完整备份格式 life-workshop.full-backup。inspectBackupText 检查版本 1–5、必要数组、附件和校验和；缺少的部分旧表补空。replace 会清表并恢复原 ID 与 settings；merge 为工作空间/栏目/事件/素材/人物/重要事件等创建新 ID（画布 ID 仅栏目内使用故保留）并重映射引用。merge 将每个恢复栏目的 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*` 复制到新栏目键：卡片 `source`、`fileIds`、事件 `personId`/`studioId`、艺术方案 `photo`/节点 `asset`/`overrides` 指向恢复副本；失效的个人引用不保留旧 ID。`life.market.v1` 追加为安装副本并重映射分类/模板/图标引用，收藏按名称去重；`lifeBirthday` 仅在当前库没有时采用备份值；主题、相机等设备偏好不导入。详见 [D07](DECISIONS.md) 与 [K02](KNOWN_ISSUES.md)。校验不等于加密，备份可能含照片和私人资料。
- 素材与画布蓝图 schema 为 life-workshop、schemaVersion 为 1。lib/blueprint.decode 支持 pack/category/icon/material/eventTemplate 等输入并规范化；lib/studio.readBoard 验证 canvas、样式、卡片、父节点与循环。lib/assistant.draft 处理简化的助手回复。三者不互换。分享前检查内嵌图片、标题与文字。
- localStorage 的 life.box.*、life.timeline.todaySpan、lw.axis.style 与同步配置/基线不在 Dexie 全库导出的表里。不要把浏览器配置、同步令牌或完整本机存储复制进交接记录。
- 云同步对单条记录（settings 行也按一条记录计）有 5,000,000 UTF-16 字符的负载上限；`src/sync/payload.ts` 与 Worker 的校验保持一致。主题画布一个栏目的全部作品同在 `studio.v1.<collectionId>` 一条设置里，超限会阻断该行及所在批次，因此 Studio 在保存前拒绝使正常数据增长为超限的改动，并允许旧超限数据逐步精简；`runSync` 也先于联网拒绝超限本机变更（K11、D06）。这是同步负载限制，不是蓝图导出限制，也不是加密或隐私边界。
- 同步按 src/sync/cloudflare.ts 的 SYNC_COLLECTIONS 读取，跳过 DEVICE_LOCAL_SETTINGS，媒体另走 Blob 路径。Worker 端对照 src/index.js 与 schema.sql（均在 cloudflare-sync）。双方变化未指定解决方式时暂停覆盖。配置后可能自动同步，测试只用隔离库和模拟端点。

## 主题画布可选字段 · 2026-12-26

- 作品仍在当前栏目 `studio.v1.<collectionId>` 的作品数组。Board 可带 topic、start、end、axisLabel、ticks、background 和 wires。无值沿用旧布局，刻度默认显示。自定义轴沿用数组顺序，图层顺序独立。单幅最多 500 个元素，手动连线最多 2000 条，只允许同幅作品内两个不同的有效节点。删除节点移除其手动连线，子节点重新挂到仍保留的上级。
- Card 新增可选的 kind、rotation、opacity、layer、locked、group、crop、video、points 和 color。旧卡默认无旋转、不透明、未锁定。裁剪存四边百分比，照片和背景写入缩放后的图片数据，视频内嵌 MP4、WebM 或 Ogg，单个上限 8 MiB。画布蓝图沿用 v1 和 24,000,000 字节上限，分享前检查隐私。旧客户端可能忽略新属性或不识别自定义轴。整幅复制、导入、助手另存均生成新作品 ID，剪贴板副本重映射组、父子及内部连线。
- 通过 store.createEvent 生成普通时间线摘要，事件可选 studioId 指向同一栏目作品，摘要标题和内容是放置时的快照。同一栏目的一幅作品最多有一个摘要入口：`linkStudioEvent` 事务内拒绝第二入口，`duplicateEvent` 复制的普通事件会移除 studioId 而保持独立。页面使用 `/timeline?studioCard=<事件ID>` 定位，`/studio?board=<作品ID>` 打开，均受当前栏目约束。删除摘要不删除作品，删除作品不级联删除事件，缺失时提示并回到事件详情。StudioBox 仍复制部分信息。
- 不改 Dexie 表、备份版本和同步协议。设置仍随全量备份与现有同步路径传输。追加恢复可能缺少作品，详见 K02。相关跨设备恢复未验，不能依赖时间线摘要恢复画布。

## 任何持久化变更前

列出读写者、默认值、旧数据形态、唯一键、跨栏目隔离和删除策略。依次核对类型、Dexie 新版本与升级、store 初始化及刷新、备份两种恢复、同步双方集合及冲突、蓝图、搜索与分析。新增设置明确设备本地还是随库迁移。用合成旧库和新库做往返、重复导入、孤立引用和失败回滚测试。不在真实库试迁移。

## 个性化时间轴展示方案（K30，schema-compatible extension）

- 复用既有 Dexie `presentations`（`PresentationRecord`）表，不新建事件副本表、不 bump DB version。Dexie 表无固定列约束；旧记录无需数据迁移。旧记录没有 `display` 时，普通编辑画布仍保持原有表现；展示模式/预览通过 `src/lib/presentationSchemes.ts` 的纯 `normalizePresentation(record, fallbackLayout)` 懒解析默认值，首次显式保存后写回完整 v1 配置。
- `PresentationRecord` 保留原有 `id/name/builtIn/theme/cardStyle/accentColor/fontFamily/density/radius/shadow/createdAt/updatedAt`；新增可选 `display?: PresentationDisplayConfig`、`collectionId?: string`、`timelineViewId?: string`。
- `display.version: 1`：`preset`（modern/magazine/album/journal/custom）、`layout`（horizontal/vertical）；`background`（theme/solid/gradient/imageAssetId+overlay）；`axis`（color/thickness/nodeStyle/tickStyle/todayStyle）；`card`（background/border/gap/density/radius/shadow）；`image`（ratio/size/fit/radius/density）；`content`（categoryMode+categoryIds、eventMode+eventIds、showDescription/showDate/showImages）。缺省/非法颜色、数值、枚举均由纯归一化修复并钳制。
- 关联：新方案写入当前 `activeCollectionId` 与 `activeTimelineViewId`；内置/旧无 scope 方案保持全局，非内置方案按存在的 collectionId/timelineViewId 过滤。默认方案存 Dexie settings `timelinePresentationDefaults.v1`，值为 `{ [collectionId]: presentationId }`；仍保留原全局 `activePresentationId` 作为当前选择。删除方案只操作 `presentations`，并清理指向它的默认映射，不碰 `events/assets/assetRefs/blobs`。背景图片用已有 `AssetRecord.id` + `assetUrls` 读取，缺图回退主题背景，不复制/删除素材。

## K38 Explore 本地持久化（Dexie v11）

- **新增表（无原件回填）**：`exploreThemes` 索引 `id, workspaceId, updatedAt, archivedAt, deletedAt, sortKey`；`exploreMemberships` 索引 `id, &relationKey, themeId, workspaceId, targetType, targetId, updatedAt, removedAt, [themeId+sortKey]`。`relationKey` 唯一。v10→v11 只建空表，不播种主题，不修改已有 events/assets/settings/栏目。
- **主题**：`ExploreThemeRecord`（`src/types.ts`）记录 schemaVersion1、id、必填不可变的 workspaceId、name、description、纯引用 cover、createdAt/updatedAt、sortKey、archivedAt/deletedAt/purgedAt。永久清理存最小 `ExploreThemeTombstone`（id/workspaceId/purgedAt/updatedAt），不再保留名称/介绍/封面。状态由时间字段推导：purged > deleted > archived > active。
- **直接成员**：`ExploreMembershipRecord` 一份关系一行，含稳定 hash ID、relationKey、themeId、所属 workspaceId、targetType/targetId、仅 work 使用的 targetCollectionId、加入时的 accessScope/sourceWorkspaceId、sortKey、addedAt/updatedAt、origin、removedAt/removedReason/purgedAt。哈希 ID 使多设备/重试幂等；移除不物理删行，重入清 removedAt。只存真实对象 ID 和来源证据，不复制标题、照片、Body 或作品。
- **四类稳定身份**：event=事件 ID，由 collection→workspace 核当前归属并记录 workspace/sourceWorkspaceId；work=workspaceId+collectionId+Board.id，作品仍在 `studio.v1.<collectionId>`，不另存；asset 与 importantEvents 是现有全局资源，只有用户显式选择才写 accessScope global 且不伪造 sourceWorkspaceId。global 是来源标记，不是权限；每次读取重新解析归属和可读性。目标缺失/越权只显示失效占位，不算正常计数、不重建原件、不自动删关系。
- **Repository/投影**：`src/lib/exploreRepository.ts` 是写/校验入口；`src/features/explore/useExploreCatalog.ts` 只读 liveQuery。K36 `ExplorePage.tsx` 不再有 exploreMemory，按当前 workspace 展示主题和有效内容。Archive/softDelete/restore 只改主题自己的时间；软删保留关系及归档状态；restore 清 deletedAt。purge 仅限已软删主题，同一 Dexie 事务把主题和所有成员改成脱敏墓碑。删除/归档/恢复/移出绝不调用原件删除，原件的既有硬删除语义未重构。
- **引用保护**：`findExploreAssetUsage` 把未永久清理主题的有效直接 asset 成员与封面视为用途；`deleteAsset` 拒绝删除，`deleteEvent` 的孤立素材清理与工作空间/栏目删除经它跳过被保护 asset/blob。移出最后关联或永久清理主题后，原流程可再删除未用素材。仅追加引用判据，不新增原件软删除或作品回收。
- **不变的范围**：SYNC_COLLECTIONS/LOCAL_TABLES、Worker、D1、BackupPayload/BACKUP_VERSION/备份 v5 代码均未改。新表只在当前浏览器 IndexedDB 本地持久化，不同步、不被 v5 完整备份导出、不参与 v5 replace 的全库清空；这是第一阶段明确边界，不得宣称跨设备或已有备份保护。
- 草稿只在 React `presentationPreview` 中存在；保存当前用 `updatePresentation(patch,id)` 更新同名记录，另存/复制用 `savePresentation(name, sourceOverride)` 生成新 id，来源记录不改；内置不可覆盖/删除。内容规则只在渲染前产生新数组；展示坐标/标题/描述/日期/图片原始字段未写。

## K33 · 艺术轴展示方案整合 · 2026-12-27

PresentationDisplayConfig v1 新增可选 art 样式快照及 art 模板标识。仅记录样式和素材、事件 ID 引用，沿用 presentations 和既有默认选择设置。旧 axis.art.v1.* 保留，跨栏目导入沿用 portableArt。删除素材及清理孤立图片时检查展示背景与艺术节点引用。

## K43 · 沉浸式时间轴展示 · 2026-12-27

PresentationDisplayConfig.memory 为可选展示配置。mode、rule、group、rope、rows 等仅保存视觉偏好，未设置时使用原横纵布局。每行覆盖按分组方式和行标签匹配。相机、聚合、目录与临时切换均不写回事件。沿用原方案保存，不改库表和同步协议。

## 近期安排和回忆归档 · 已整合至 5173

TimelineEvent 和 EventInput 共享三个可选字段。没有新增表、索引或外键，沿用 Dexie v12 与完整备份 v7。新建和复制写入缺省值，复制保留原归档策略。编辑旧标题不补写事实，追加和覆盖恢复保留缺失值和显式选择。

| 字段 | 取值 | 规则 |
| --- | --- | --- |
| agendaPreference | auto / include / exclude | 默认自动。手动选择不因改期、隐藏或取消而丢失。 |
| archivePolicy | memory / ordinary / hidden | 默认回忆型。普通型过期后退出普通轴，隐藏型在管理中可查。 |
| occurrenceStatus | pending / occurred / notOccurred / cancelled | 默认待确认。未设置代表旧记录未标注，和显式待确认不同。 |

src/lib/eventPolicy.ts 计算日常可见性、首页安排和回忆资格。跨日假期按结束日，年度提醒使用下一个有效日期。展示过滤不影响引用计数与原件保护。隐藏只约束事件路径，独立媒体原件、用户主动创建的独立副本和完整备份继续存在。全局重要提醒保留原数据和显式选择入口。src/lib/eventDecisions.ts 的批量确认和撤销逐条核对版本，一条冲突即整批停止。

### 事件同步约束 · 5173 本地整合

事件仍使用原 ID、同一份 JSON 与原有增量游标。没有数据库迁移、备份格式调整或自动回填。旧记录缺省三个字段时按未标注语义传输。已写入的各策略键不可在同 ID 更新中消失，合法值之间允许显式修改。更改须匹配版本摘要，删除仍走原删除标记。保留本机冲突选择也不能清空云端已存在的策略键。

上传原件确认 ok、SHA-256 和字节数。记录每批确认接受数及累计游标，两者均为安全整数。允许重试新增 0 行，接受数不能超过本批条数，游标至少比上次增加接受数。仅在所有批次验证通过后保存本轮同步基线。
