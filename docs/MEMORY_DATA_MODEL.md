# 数字记忆数据模型与兼容策略

[系统总览](MEMORY_SYSTEM.md) · P0 复核。下文把当前表、兼容字段与后续建议分开。未执行升级、补值、合并或删除。

## 1. 现行实体

依据 [Dexie 定义](../src/db.ts)、[业务类型](../src/types.ts)、[记忆模型](../src/lib/memory/schema.ts)、[媒体时间](../src/lib/memory/import/metadata.ts) 和 [会话类型](../src/lib/memory/session.ts)。业务表以下均用字符串 `id` 作主键。`[a+b]` 表示复合索引，`&` 表示唯一。外键由 Repository 校验，索引本身不能阻止悬空引用。

| 产品概念与落点 | 关键字段、约束 | 查询与生命周期 |
| --- | --- | --- |
| MediaAsset · `assets` | 沿用 `AssetRecord` 的 `kind`、`name`、`type`、`size`、`category`、`tags[]`、`createdAt`、可选 `updatedAt/eventId`。扩展 `contentHash?`、`byteRevision?` 及下述时间信息 | 全局。索引 `kind`、`category`、`[kind+captureDay]`、`[captureDay+id]`、`[createdAt+id]`、`[contentHash+size]`、`[timeSource+id]`。内容索引不唯一。零引用也保留 |
| 原件 · `blobs` | `{id, blob}`，与素材同 ID。正常入库二者同事务 | 缺件与孤件均需报告。Blob URL、缩略图和临时 File 句柄不代表原件 |
| Album · `albums` | 容器字段、`coverAssetId?`、`sortMode: manual / capture` | 空间排序与更新时间索引，另有 `coverAssetId`。允许空相册，封面独立纳入引用检查 |
| Timeline · `timelines` | 容器字段、`defaultViewId?`、`defaultPresentationId?` | 空间排序与更新时间索引。默认视图、方案字段不决定成员。可独立回收 |
| Event · `events` | 现有 TS 类型名 `TimelineEvent`。`date/title/description/category/tags[]`、`workspaceId?/collectionId?`、`eventType?/specialConfig?`、`coverAssetId?`、模板、排版和旧编辑坐标。可选 `agendaPreference/archivePolicy/occurrenceStatus` | 索引 `date/updatedAt/workspaceId/collectionId/categoryId/templateVersionId`、`[collectionId+date+id]`、`[workspaceId+date+id]`。事件时间由用户决定，不复制拍摄时间作为后续联动字段 |
| Tag · `tags` | 版本字段、`scopeKey: global`、`displayName`、`normalizedName`、`color?`。名称去两端空白、NFC、转小写 | `&[scopeKey+normalizedName]` 全局唯一。重命名会影响同一 ID 的使用者。移除标签关联不删除目标 |
| PlaybackSession · 内存中 `SessionRequest → MemorySession` | 输入 `space/asOfDay/sources`、排除项、范围、显示许可、放置方式和顺序。结果 `space/version/asOfDay/sources/members/entries/omitted/empty?` | 按来源类型与 ID 判重，条目和媒体保留来源及版本。无 Dexie 表、持久主键或索引。过期须重验，退出释放会话持有的资源 |

相册、时间线与标签共用 `id/createdAt/updatedAt/revision/deletedAt?/purgedAt?`。两类容器再加 `workspaceId/name/description?/sortKey`，索引为 `[workspaceId+sortKey]` 与 `[workspaceId+updatedAt]`。原有事件、素材没有自动获得这套字段。允许出现同名容器，业务身份始终由 ID 决定。

媒体时间字段均可缺省。`captureDay/captureTime/captureOffset/capturePrecision/captureInstant` 分别表达当地日、时刻、偏移、精度和可确定的瞬时点。`timeSource` 区分 unknown、exif、digitized、video、manual。`orientation/captureRaw/captureOriginal/capturePrevious/captureRevision` 保留方向和修正依据。拍摄时间修订与文件字节修订独立。时间缺失项不能只靠复合日期索引找回。

## 2. 关系图和唯一性

```mermaid
erDiagram
    MediaAsset ||--|| BlobRecord : owns
    Album ||--o{ AlbumAsset : contains
    MediaAsset ||--o{ AlbumAsset : reused
    Event ||--o{ EventAsset : attaches
    MediaAsset ||--o{ EventAsset : referenced
    Timeline ||--o{ TimelineEventLink : includes
    Event ||--o{ TimelineEventLink : appears
    Timeline ||--o{ TimelineAlbum : links
    Album ||--o{ TimelineAlbum : linked
    Tag ||--o{ TagRelation : labels
```

图中 EventAsset 只画出事件直连子集。标签目标由类型和 ID 一起解释。除旧 `assetRefs` 外，下列连接表使用上述版本字段和 `removedAt?`。被移除的行仍占唯一键，再次添加应恢复或更新原关系。`active` 要求没有删除、永久清除或移除标记，读取还要检查两端存在、有效且有权访问。

| 关联 | 字段及索引 | 解除与冲突 |
| --- | --- | --- |
| AlbumAsset · `albumAssets` | `albumId/assetId/sortKey/caption?`，`&[albumId+assetId]`、`[albumId+sortKey]`、`assetId` | 同一图可进多个相册。调整标题与顺序只改当前关系，移出不删图，另查封面 |
| EventAsset · `assetRefs` | `assetId/eventId/role/createdAt/targetType?/targetId?/sortKey?/directKey?`，单列 `assetId/eventId/targetType/targetId`、`&directKey`、`[eventId+sortKey]` | 直接关联可用数组键 `[eventId,assetId]`。缺键旧行不受该唯一性保护。节点和素材箱选项有独立目标，不可合并成直连。解除时核对封面与节点所有者 |
| TimelineEvent · `timelineEvents` | TS 类型为 `TimelineEventLink`。`timelineId/eventId/sortKey`，`&[timelineId+eventId]`、`[timelineId+sortKey]`、`eventId` | 只存成员顺序，不存第二份日期或卡片坐标。移除最后一个成员得到空线，不回退到栏目 |
| TimelineAlbum · `timelineAlbums` | `timelineId/albumId/sortKey/label?`，`&[timelineId+albumId]`、`[timelineId+sortKey]`、`albumId` | 同空间绑定。解除不移除事件或相册成员 |
| TagRelation · `tagRelations` | `tagId/targetType/targetId`，`&[tagId+targetType+targetId]`、`[targetType+targetId]`、`[tagId+targetType]` | 契约支持 asset、event、timeline、album。`tagRepository.TagTarget` 与 `readShelf` 当前只管理后两种 |

**模型冲突及处理建议**

- 保留 `TimelineEvent` 作为原事件类型，业务文档称“事件成员”时指 `TimelineEventLink`。`collections` 是既有栏目，`timelineViews` 是视图。`compatibility.readTimelineEvents` 分别走栏目投影和显式成员。主题、栏目、作品、目录均不自动转为相册。
- `assets.eventId` 是旧归属线索。读时兼容直接附件、有效内容节点、封面与旧指针，按显示目的去重。写时只为直接关系生成直接键。`libraryItem` 可有空事件号。批量回填不能把不同节点上的同图压成一条。
- 标签先以名称对照生成只读差异清单，明确大小写碰撞、跨空间改名和现存标签的处理，再由用户确认迁移。旧 `tags[]` 暂时保留读路，不维持两套互相覆盖的主数据。
- 全局素材 ID 可复用，不授予反查私有事件的权限。`albumRepository.scoped` 校验当前工作空间，`usage.ts` 对不可披露的相册折叠为保护提示。其他对象的名称与数量隔离需专测。

## 3. 删除、回收和恢复

| 用户动作 | 现行写入和保护 | 恢复边界 |
| --- | --- | --- |
| 移出相册、时间线，解除绑定 | 连接行标记移除，独立实体保留 | 显式重新关联可恢复。恢复容器不能复活已主动移除的关系 |
| 回收相册、时间线 | 容器 `deletedAt`，正常读取排除。相册回收期间仍保护引用 | 恢复复查目标，跳过或解除无效关系。`purgedAt` 字段不能证明已有全局永久清除 UI |
| 删除事件或批量删除 | `store.removeEventRows` 清理事件行、所属节点及相关附件，移除相应线成员和标签关系，保留独立原件 | 事件行实际删除，不承诺像相册一样恢复。删除作品或清缓存也不应触发原件回收 |
| 资料库删除原件 | `photoRemoval.ts` 先列关联卡片，默认解除照片关联，只有明确勾选才整条删。其他受保护使用位置先解除。`usage.removeUnusedOriginal(s)` 在写事务内重扫引用与同步状态 | 通过后物理删除元数据和 Blob。存在本地云配置或基线、查询失败、仍有引用时不能放行。批量中任一项变化应回滚整批 |

[引用索引](../src/lib/memory/usage.ts) 联合 [设置与主题引用](../src/lib/assetUsage.ts) 检查直接和旧事件关联、封面、节点、素材箱、作品、展示及艺术方案、Explore、相册成员与封面、素材标签。保留未知归属和回收来源的阻断作用。显示层的过滤不能缩小删除复核范围。临时播放没有永久所有权，失效应暂停和释放 URL。

**后续建议。** 事件与素材若进入统一回收站，先引入可恢复的删除记录及关系快照，普通查询过滤、引用保护继续。恢复只还原两端有效且没有更新撤销决定的关系。永久清除需再次确认、复核版本、引用与跨端状态。墓碑保留时限及离线设备确认策略待评审。当前禁止用零引用、缓存过期或到期任务推断用户同意删除。

## 4. 旧库、备份、迁移和回滚

1. **现有 v12。** `db.ts` 在 v11 之上用 `stores` 增加七表及索引，没有借此重写全库。旧图允许缺摘要、拍摄时间和版本。旧事件无发生状态时不补成已发生。无独立成员的旧栏目继续按原入口读取。
2. **现有 v7。** [备份](../src/backup.ts) 与 [记忆归档](../src/lib/memory/archive.ts) 兼读 v1–v7。v7 保存七表、墓碑、原件与摘要，包含零引用素材。核对端点、唯一关系、直连键、长度与摘要，写前复验。缺失记忆数据的旧包不能覆盖已有记忆表。旧格式能读不等于能还原当时未导出的字段。
3. **覆盖与追加有不同含义。** 覆盖按包内标识恢复。追加为工作空间、事件、素材、相册、时间线和关系重编号，映射封面、节点、模板、方案、作品和 Explore 等外键。墓碑缺失端点用隔离 ID，重名标签追加恢复后缀，孤立 Blob 不可追加。当前追加会为相同字节再建 ID 与 Blob，正常导入的去重不覆盖这条路径。
4. **现有云端。** [Cloudflare 适配](../src/sync/cloudflare.ts) 的事件策略兼容检查独立于记忆协议。七表任一非空，包括仅有墓碑，或素材、附件行含未支持的新字段时，暂停同步。只导入一份带新字段的素材也可能触发。应提示导出 v7，不能去掉字段、清空墓碑或把缺少的云集合解释为删除。
5. **拟议演练。** 先在隔离副本运行 `compatibility.inspectOriginals`，清点缺件、孤件、悬空端点、重复直连、同内容候选和未知日期。记录各表 ID 集、字节摘要、引用图、旧栏目投影和可还原快照。重复追加先生成映射预览，仅在同大小、摘要、原始字节一致且元数据策略无冲突时复用原件。人工时间、标签或归属冲突留待选择，不自动覆盖。单独复查多旧 ID 汇聚后可能冲突的唯一键，所有消费者共用映射。
6. **确需升级时。** 先发布兼容读，评审新版本号、备份格式与同步能力。批处理按主键分段、事务外解析、事务内比对原版本，保存可续检查点。先解决冲突再加唯一约束。试恢复后比较原件与引用，断电、磁盘满和失败都必须保留上一份可用数据。暂停写入和同步后在新副本验证恢复，禁止重置用户库、强制降级或将旧包直接覆盖新库。

验收见 [T01–T06、T11–T12、T19–T22](MEMORY_TESTING.md)。本阶段没有执行上述演练。
