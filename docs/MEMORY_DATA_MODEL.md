# 数字记忆数据模型与迁移边界

[返回系统审计](MEMORY_SYSTEM.md) · P0 设计稿。下文区分现存物理表和拟议逻辑实体。没有执行建表、回填、索引变更或版本升级。

## 1. 现有结构与冲突

| 当前主区 | 兼容决定 |
| --- | --- |
| [types.ts](../src/types.ts) 的 `AssetRecord` 与 `BlobRecord` 以同一 ID 对应，文件存 `blobs.blob`。素材缺少工作空间字段。 | 将 `MediaAsset` 作为既有 `assets` 的领域名称。继续一份原件对应一个 ID，访问维持当前资料库范围，不按工作空间复制。 |
| `TimelineEvent` 已是事件实体，含 `date`、`collectionId`、`workspaceId`、几何、`coverAssetId`、`tags`、模板和特殊配置。 | 目标 `Event` 映射现有 `events`。需求中的关系 `TimelineEvent` 在实现层取名 `TimelineEventLink`，避免同名冲突和批量重命名。 |
| `collections` 既有不同栏目类型。`timelineViews` 存类型、分类、标签等筛选条件。`presentations` 有方案、栏目和视图关系。 | 保留归属、筛选和外观。独立 `Timeline` 决定任意成员集合。既有 `view_all`、收藏、最近访问、默认方案和路线不重编号。 |
| `AssetReference` 有 `eventId`、`role`、可选 `targetType/targetId`，可指向事件、内容节点、素材箱选项。`AssetRecord.eventId` 是旧字段。 | `EventAsset` 是直接事件关系的适配名，优先复用 `assetRefs`。节点附件保留自己的来源；`libraryItem` 可有空 `eventId`，禁止据此判孤儿。 |
| `contentRelations` 的目标是事件或栏目。`exploreMemberships` 拥有主题、来源范围、唯一 `relationKey` 和移除状态。 | 两者均不承担相册或时间线成员。Explore 主题相册仍是投影，用户可显式把可见素材另存为独立相册，写入 ID 关系。 |
| `importantEvents`、`activityIntervals`、`contentBlocks`、`eventContentNodes`、模板版本及 Studio 作品有各自所有者。 | 不批量转成新事件。重要事项参与展示需独立开关。Studio 的 `settings` 作品按栏目和作品 ID 联合解析，保留内嵌旧蓝图。 |

[db.ts](../src/db.ts) v11 中 `assets` 只索引 `id, kind, category`，`events` 索引日期、栏目、工作空间、分类及模板版本等，`assetRefs` 各字段为普通索引。当前没有覆盖以下全部关系的唯一索引。唯一关系键和墓碑可参考 [exploreRecords](../src/lib/exploreRecords.ts) 及 [exploreRepository](../src/lib/exploreRepository.ts)。

## 2. 拟议实体与字段约定

本节只定义逻辑字段与查询要求。`?` 表示可缺省，`[a+b]` 表示复合索引，`&` 表示唯一。持久实体公共字段为 `id`、`createdAt`、`updatedAt`、`revision`。支持回收的实体另带 `deletedAt?`、`purgedAt?`。时间戳用于审计，业务日期使用日历键。旧行缺字段按只读默认值解释。实体名均可重名，只有标签另有归一化约束。

| 实体与存储 | 专有字段 | 唯一性与查询索引 | 生命周期 |
| --- | --- | --- | --- |
| MediaAsset → `assets` + `blobs` | 沿用 `kind,name,type,size,category,tags`；拟加 `contentHash?, byteRevision, captureRaw?, capturedLocal?, offsetMinutes?, captureDay?, timeSource, correction?, width?, height?, durationMs?, availability` | `&id`，`blobs.id=assetId`。缺日期项用明确的 `timeSource=unknown` 配合 `[timeSource+id]` 检索。按 `[kind+captureDay]`、`[captureDay+id]`、`[createdAt+id]` 和 `[contentHash+size]` 查询。旧重复项存在时不对全表骤加唯一哈希 | 回收时保留原件、封面及关系证据。彻底清除见第 5 节。缩略图可重建。 |
| Album → 拟 `albums` | `workspaceId,name,description?,coverAssetId?,sortMode,sortKey` | `&id`、`[workspaceId+sortKey]`、`[workspaceId+updatedAt]`、`coverAssetId` | 可以为空，无需栏目或时间线。封面只从有效成员选择。删除相册不删除照片。 |
| Timeline → 拟 `timelines` | `workspaceId,name,description?,sortKey,defaultViewId?,defaultPresentationId?` | `&id`、`[workspaceId+sortKey]`。可选引用必须有效且适用 | 可以为空。删除时间线不删除事件、相册、栏目和方案。 |
| Event → `events` | 沿用 `date,workspaceId?,collectionId?,title,description,coverAssetId?,eventType?,categoryId?,templateVersionId?,tags` 和原布局等字段。拟加 `startLocal?,offsetMinutes?` | `&id`、保留旧索引；按需增 `[collectionId+date+id]` 和 `[workspaceId+date+id]` | 新事件有业务日和一个归属栏目。可不加入任何自建时间线。保留历史字段填写值。 |
| Tag → 拟 `tags` | `scopeKey,displayName,normalizedName,color?` | `&id`、`&[scopeKey+normalizedName]`。同范围去首尾空白、Unicode NFC、统一大小写，保留显示名。旧标签不据此自动合并 | 首期沿用资料库全局词表，按目标授权过滤使用数。删除仅停用标签关系。 |
| PlaybackSession → 内存 | `sessionId,scope,sourceRefs,selectionOrder,filters,asOfDay,revisionMap,layout,schemeRef?,unit,order,gap,rate,cursor,state,excluded` | 会话内 `sessionId` 唯一，按 `kind+id` 查来源，`frameKey` 和累计时长查进度，无 Dexie 索引 | 退出释放租用 URL 和临时状态，不写播放记录、方案或同步。重新进入重新解析。 |

素材内容去重另设拟议的 `contentClaims`，只登记已确认的规范原件。唯一键为 `[digestAlgorithm+contentHash+size]`，值为 `assetId` 和字节版本，覆盖当前同一资料库内的所有入口。历史相同字节多 ID 先作为候选组展示，保护原有引用和元数据。碰撞、替换、回收与并发见[导入方案](MEMORY_IMPORT.md)。

## 3. 关系与唯一约束

```text
Album     1 ── * AlbumAsset         * ── 1 MediaAsset
Event     1 ── * EventAsset         * ── 1 MediaAsset
Timeline  1 ── * TimelineEventLink  * ── 1 Event
Timeline  1 ── * TimelineAlbum       * ── 1 Album
Tag       1 ── * TagRelation        * ── 1 有类型的目标
```

新增关系公共字段为 `id,createdAt,updatedAt,revision,removedAt?`，必要时附 `removedReason,purgedAt`。用类型化端点生成稳定关系键，同一对端点重复加入返回原关系或显式恢复，不新建第二条。新表的 ID 与复合唯一索引共同约束。下表的顺序和注释只属于这段关系。

| 逻辑关系 | 端点及局部字段 | 唯一性及索引 | 解除后的行为 |
| --- | --- | --- | --- |
| AlbumAsset | `albumId,assetId,sortKey,caption?` | `&[albumId+assetId]`、`[albumId+sortKey]`、`assetId` | 仅移除该成员。手动移除封面时清除选择，读取时回退到首个有效成员。 |
| EventAsset | `eventId,assetId,role,sortKey?,targetType?,targetId?` | 旧 `assetRefs.id` 不改。新直接引用唯一 `directKey=[eventId,assetId]`，按 `eventId,assetId,[eventId+sortKey]` 查。仅对具备规范键的直接引用约束唯一 | 仅解绑对应直接关系。节点附件保留，封面回退。不得调用按事件和素材清掉所有来源的宽泛删除。 |
| TimelineEvent（实现名 `TimelineEventLink`） | `timelineId,eventId,sortKey,layoutOverride?`，可维护可重建的 `dayKey` 日期投影 | `&[timelineId+eventId]`、`eventId`、`[timelineId+dayKey+eventId]`。日期投影由事件决定，事务更新，有校验和重建途径 | 移出这条线。不得修改事件原日期、原布局或其他线。 |
| TimelineAlbum | `timelineId,albumId,sortKey,label?` | `&[timelineId+albumId]`、`albumId`、`[timelineId+sortKey]` | 取消浏览入口，无事件增删，也不清除已经手动加入的事件。 |
| TagRelation | `tagId,targetType,targetId`，类型限 `asset/album/timeline/event` | `&[tagId+targetType+targetId]`、`[targetType+targetId]`、`[tagId+targetType]` | 仅移除标注，不改目标。旧 `tags[]` 由兼容层投影。 |

**直接引用归一化。** 旧 `targetType` 缺省且有合法 `eventId` 的行可作为直接引用。显式 `event` 的两端标识冲突时列异常。节点引用按节点保留，不强行填 `directKey`。封面只有 ID 且没有对应直接关系时，先作为只读来源显示，待用户确认修复。既有重复直接引用按 ID 折叠显示，不自动删行。跨端合并只在映射后重建关系键。

**范围。** 相册和时间线限定工作空间。时间线可引用同空间不同栏目事件，只有归属栏目拥有原事件的编辑权限。当前全局资料库的素材可被多个空间引用；关系不能反向泄露无权查看的上下文。相册、时间线之间禁止静默跨空间绑定。播放与导出对每个端点重新核对可见性。

## 4. Repository 及一致性

- 拟议 `MediaRepository` 提供 `findByContent, importOne, getMetadata, acquirePreview, replaceBytes`。`AlbumRepository` 和 `TimelineRepository` 提供分页、成员增删、排序与范围查询。`EventRepository` 维护事件、封面、附件和事件日期变更。`TagRepository` 统一标注及兼容读。`UsageRepository` 汇总直接、间接、失效、回收、可恢复和不可见引用的数量。
- 由应用服务在同一 Dexie 事务协调多个 Repository，事务内重读双方、检查 revision 与使用范围、比对唯一键、写入及修正封面。先在事务外完成文件读取、校验、解码与联网。取消或失败不得返回虚假成功。排序相同时用 ID 确定顺序。
- 正式切换前保留旧 store 对外动作。新 UI、播放器、导入器、备份和同步均经相应 Repository 或同一校验适配层。底层兼容查询只读旧记录，旧调用方不得各自补写关系。每个字段只有一个写入所有者。
- 旧标签先按字符串读取。新关系启用后由同一事务向旧读者投影兼容字符串，显式移除优先，禁止把旧数组再次当新增导入。模板默认值、历史实例和用户覆盖不随显示名变化而重建。

## 5. 删除、恢复与清除

| 动作 | 提议策略 |
| --- | --- |
| 从相册、事件、时间线移除 | 只标记对应的关系。其他容器、原件以及其他类型的同源关系保持有效。 |
| 回收事件、相册或时间线 | 记录实体删除时间，保留成员及顺序。所有经过该来源的间接路径不可用；独立直接路径继续可见。 |
| 回收素材 | 显示引用影响后确认。保留文件和引用，卡片使用占位或其他有效封面。回收站之外禁止访问原图。 |
| 恢复 | 沿原 ID 恢复，检查两端均有效、范围未变、关系未主动移除。父容器或原栏目缺失时要求选择或保留待处理，禁止按同名重接。 |
| 永久清除 | 独立高风险操作。先核查可恢复关系、隐藏引用、作品、艺术轴、方案、Explore、内容节点、其他历史引用及同步状态。不完整或冲突时阻止清除。有依赖先明确解绑。确认所有保护条件、已知设备删除传播及回退策略后，方可清原件和缓存，保留必要墓碑。主区的同步游标与摘要不能证明所有设备已确认删除。在设备确认、墓碑保留和过期设备重新接入机制通过验证前，禁用永久清除和自动清理。 |

主区 `store.ts` 的 `deleteEvent` 会删孤立的 `assets/blobs`，`deleteCollection/deleteWorkspace` 还会间接调用。`attachAsset/removePhoto/setCover` 现按事件和素材 ID 判断，未充分区分内容节点与直接引用，`removePhoto` 可能一次解除多个来源。`deleteAsset` 在事务外依赖 store 的关系快照，事务中未重查 `assetRefs` 和仅存于事件的封面。后续须先将全部入口纳入事务内核查。并发编辑或无法扫描的本机引用应阻止永久删除，不能因查不到而视为无人使用。

## 6. 迁移与备份设计（未执行）

1. **盘点与演练。** 在副本上统计各表 ID、Blob 字节与校验值、外键缺失、同内容多 ID、重复关系、空栏目和旧字段。现有 v5 整库包不含所有本机数据，先验证额外数据的保全途径及独立恢复能力。无可还原副本不得执行。
2. **先兼容读。** 为旧栏目提供只读的“栏目全部事件”投影，保留旧 `view_all` 与筛选。显式创建的新时间线只读成员表。旧主题、目录、日期分组、标签均不自动转换为相册。旧素材无拍摄时间则留空。
3. **增量升级。** 按正式接入时最新 Dexie 版本另行分配新版本。新表和可选字段先行，升级回调内不计算整库哈希、不解码、不物理去重。按主键游标、版本和批次保存检查点，回填中断可续，写前比对原 revision。冲突隔离并报告。先消解重复再评审唯一约束。
4. **备份往返。** 新格式版本与 K69 统一分配，不能沿用会被旧端误读的格式。列出实体、关系、墓碑、原件清单和哈希，一份文件只打包一次。排除缩略图、播放会话、设备令牌和未完成文件句柄。新端兼容旧包，旧包缺表不表示主动清空。覆盖前明确清单差异，无保全路径则禁止覆盖，允许追加。
5. **合并恢复。** 先生成空间、栏目、事件、素材、相册、时间线和标签的 ID 映射，再处理封面、关系、模板和作品引用。验证相同字节才建议复用原件，保留原本机元数据，不按文件名或旧编号直接合并。特别核对 `backup.ts` 中 `assetRefs` 按事件过滤可能漏掉空事件号的素材箱参考图，及模板字段、版本、`libraryGroupId`、覆盖值和 Studio 设置。失效目标隔离，不得退到首个版本。最后对账，失败整体回退或维持未激活暂存。Dexie 与 localStorage 不能共享同一原子事务。如同时涉及编排和工作流，须记录待应用清单和前值版本，启动时核对操作 ID，继续应用或按版本比较后补偿。遇并发修改则停止并请求核对，不得用旧快照覆盖新内容。
6. **跨端。** 主区 [createLocalChanges](../src/sync/cloudflare.ts) 会为基线中存在而当前快照缺失的键生成删除操作。部分加载、临时过滤或版本不认识的集合都不能当作完整快照。新实体必须先协商客户端、Worker、备份和删除语义。旧端缺集合不能生成删除。按目标隔离基线，覆盖恢复后暂停自动同步，核实本地与远端差异再确认。新纳入媒体和私人作品的自动首传须先告知范围并获得确认。并发删除和修改保留冲突副本或待处理元数据，禁止静默复活和最后写入覆盖。
7. **切换与回退。** 只在旧投影与新读结果对齐、引用和文件校验通过后分批开写。失败先停新增写入和同步，在同版本切回兼容读，保留增量和错误日志。降级旧程序直接打开高版本库不可作为回滚。仅在隔离副本中验证还原，再另行批准正式恢复。

## M1 的本地保护范围

事件直接附件与同一事件封面按一个引用对象计，内容节点、素材箱选项、作品卡片、展示位置与主题关系分别核对。解除最后一处引用仍须保留原 ID 和原件。无法完整查询、存在未解决引用或无法确认同步状态时禁止删除。当前仅保留资料库对明确本地、零引用原件的二次确认删除入口。不能把本机查无引用视作其他设备的删除授权。上述跨端永久清除、回收及墓碑规则仍属后续规划。
