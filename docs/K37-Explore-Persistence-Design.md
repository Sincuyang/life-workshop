# K37 · Explore 主题持久化技术方案

> 实施状态（K38）：第一阶段仅本地持久化已实施、待人工验收；其余阶段仍未实施。以下保留原完整设计。
> 状态：设计稿第 2 版，后续阶段尚未实施。本文不表示新表、同步字段、回收站或任何迁移已经存在。
> 本次修订缩小第一期承诺：只做 Explore 自身生命周期，不重构原件删除；明确工作空间访问规则与 Studio 作品引用生命周期；实施压缩为四个阶段。

## 1. 现有架构中必须沿用的事实

- **Dexie v10**：资料按本地表保存。`events` 用全局事件 ID，归 `collectionId`，并可能带 `workspaceId`；旧事件可能缺后者。`assets`/`blobs` 用素材 ID，`assetRefs` 指向事件或其他内容；`importantEvents` 是无 `workspaceId` 的全局记录。Studio 作品没有独立表，而是当前栏目 `settings["studio.v1.<collectionId>"]` 数组里的 `Board & {id}`，作品 ID 只在该栏目上下文内可靠。
- **删除现状**：`deleteEvent` 同时清附件引用、内容节点、活动区间和可能孤立的素材/Blob；`deleteCollection` 删除其事件和栏目设置；`deleteWorkspace` 清栏目、事件、设置。`deleteAsset` 依据 `assetRefs` 和设置内引用保护文件。这些都是硬删除/级联，不是单个对象的可恢复回收站。
- **D1**：不存业务专表。`records(collection,id,payload,content_hash,deleted,updated_at,blob_hash)` 保存通用行，`changes(seq,…)` 是增量日志。客户端 `SYNC_COLLECTIONS` 决定读取/推送范围，Worker 的 `COLLECTIONS` 决定允许范围；图片/视频二进制只对 `assets` 走 Blob 通道。
- **同步冲突**：按 `(collection,id)` 建基线 hash。同一条记录两端同时变化时 Worker 返回 409，客户端暂停并要求选本机或云端整行；不同 ID 各自接受。删除在 Worker 是 `deleted=1`，没有可恢复原件的协议级垃圾桶。单条 payload 上限 5,000,000 UTF-16 字符。
- **备份**：当前完整备份 v5，payload 显式列各 Dexie 表数组并整体校验 SHA-256。replace 保留原 ID；merge 为工作空间、栏目、事件、素材、重要计划等创建新 ID 并重映射引用。`studio.v1.*` 由 `mergeSettings` 搬到新栏目并保留栏目内作品 ID。它不会自动搬运未知 settings 的新语义。
- **K36**：`src/lib/explore.ts` 的 `ExploreTheme`、成员 ref、排序/搜索纯函数可以作为视图模型；`ExplorePage.tsx` 目前把所有主题放在模块内存，刷新恢复按真实内容 ID 生成的初始建议。初始建议不能直接变成云端正式数据，否则每台设备会重复播种且用户无法真正删除。
- **现有 Studio 行为**：`Studio.tsx` 的创建/复制使用新 `createId("board")`，修改在原数组对象上更新并保存整条 `studio.v1.<collectionId>`；删除是从该数组过滤整幅作品，没有作品级回收站。`updateCollection` 只更新 `name/type`，不改变栏目 ID，也没有已支持的栏目迁移命令或工作空间移动命令。Explore 必须按这些真实行为设计，不假设存在独立作品表。
- **访问现状**：工作空间是同一个本地资料库内的组织范围；当前没有用户、角色、ACL 或服务端按工作空间授权。现有同步配置是一个账号级令牌，同步会拉取同一 D1 命名空间下的全部集合。故工作空间隔离是单所有者应用内的逻辑可见性规则，不是防止同账号其他客户端或本地脚本越权读取的安全边界；真正的多用户共享必须有服务端授权，本文不把 `global` 当权限。

## 2. 推荐模型：主题一行，直接成员一行

### 2.1 为什么不把成员数组塞进 Theme

成员嵌入 Theme 会让“给一个主题加内容”重写整个主题 payload；大主题接近单条上限，两端给同一主题加不同内容也必然整行冲突。推荐 **主题元数据与成员关系分表、各关系一条记录**：不同主题/不同成员独立增量同步；同一关系的并发由稳定 ID 判定为等价操作；原件表完全不因加主题而改写。

成员只存**直接关系**。成员日记得来的照片、作品中的卡片 source 是由原件计算的展示，不落成额外关系。

### 2.2 ExploreTheme（`exploreThemes`）

```ts
type ExploreThemeRecord = {
  schemaVersion: 1;             // 本行 payload 演进版本
  id: string;                   // 全局唯一，创建时生成；永不复用
  workspaceId: string;          // 必填、创建后不可改；主题默认只在此空间内
  name: string;                 // trim 后 1..40 字符；允许同名
  description: string;          // 0..180 字符
  cover?: ExploreTargetRef;     // 只引用原件，不存 URL/dataURL/文件副本
  createdAt: string;            // ISO UTC，创建时间审计
  updatedAt: string;            // 任何元数据/封面/生命周期变化更新
  sortKey: string;              // 工作空间内手动排序，ASCII fractional key
  archivedAt?: string;          // 归档：保留内容、关系和正常解析，只移出活跃列表
  deletedAt?: string;           // 软删除/回收站：隐藏，可恢复
  purgedAt?: string;            // 永久移除后的最小墓碑；payload 已脱敏
};
```

- 状态由时间派生：`purgedAt` > `deletedAt` > `archivedAt` > active，避免再存一个会漂移的 status。归档和删除可同时留痕，恢复删除后仍回到归档区，而不是无条件出现在大厅。
- `cover` 与成员独立；允许选择未直接加入主题的真实事件/素材作为封面。被移除成员不会强制清空封面；封面目标失效时正常回退 CSS 封面，不把失效 URL 写回来。K36 当前“移除成员同时清相应封面”的预览规则可在接入时继续用于每次显式操作，但封面不是级联所有权的依据。
- 工作空间内主题重名允许，靠封面/创建时间辅助识别。`workspaceId` 不允许原地修改；需要搬到其他空间时显式“创建副本”生成新身份，避免旧设备仍写到旧归属。

### 2.3 ExploreMembership（`exploreMemberships`）

```ts
type ExploreTargetType = "event" | "asset" | "plan" | "work";
type ExploreTargetRef = {
  targetType: ExploreTargetType;
  targetId: string;             // 原始记录 ID，不复制任何业务字段
  targetCollectionId?: string;  // 仅 work 必填；其他类型不参与关系身份
  accessScope: "workspace" | "global"; // 由适配层判定，不能由调用方指定成授权
  sourceWorkspaceId?: string;   // workspace scope 必填，记录加入时原件确属哪个空间
};

type ExploreMembershipRecord = {
  schemaVersion: 1;
  id: string;                   // 由 relationKey 派生的稳定 ID
  relationKey: string;          // 唯一关系键，见下
  themeId: string;
  workspaceId: string;          // 必填，恒等于主题 workspaceId；关系归属/可见范围
  ...ExploreTargetRef;
  sortKey: string;              // 主题内成员顺序
  addedAt: string;              // 最近一次有效加入
  updatedAt: string;
  origin: "picker" | "created_in_theme" | "created_in_work" | "backup_merge" | "migration";
  removedAt?: string;           // 移出 = 关系软移除；不删除原件
  removedReason?: "user" | "theme_purged";
  purgedAt?: string;            // 随主题永久清理后的脱敏关系墓碑；仍走同步更新
};
```

- 上面是**未永久清理**的完整形态。`purge` 后不复用完整类型假装还有名称/封面：主题降为 `ExploreThemeTombstone = { schemaVersion:1; id; workspaceId; purgedAt; updatedAt }`，成员降为 `ExploreMembershipTombstone = { schemaVersion:1; id; themeId; workspaceId; purgedAt; updatedAt }`。读取校验用可识别的最小墓碑形态，绝不把已脱敏记录补默认名恢复成 active。
- `contextKey = targetType === "work" ? targetCollectionId : ""`；`relationKey = themeId + "\u001f" + targetType + "\u001f" + contextKey + "\u001f" + targetId`。`id = "eme_" + SHA-256(relationKey) 前32位hex`；本地同时建唯一索引 `&relationKey`。相同主题、相同对象、相同栏目作品上下文最多一行，不靠数组去重碰运气。事件的 `targetCollectionId` 不写入关系键，避免事件正常换栏目定位资料时把同一对象变成第二条关系。
- 同一事件可属任意多主题（不同 `themeId` → 不同行/ID）；同一全局素材也可由用户显式直接加入多个空间的各自主题，这些是不同 `themeId` 的关系。`workspaceId` 是关系的访问域（主题所属空间），`sourceWorkspaceId` 才是加入时原件所属空间，两者不可混用；`accessScope:"global"` 的资产/计划没有伪造的 `sourceWorkspaceId`。
- 移除写 `removedAt` 而不是物理删行；再次加入清 `removedAt`、更新 `addedAt/sortKey/updatedAt`，沿用原 ID。这样离线设备重试、重复点击与同步基线仍指向同一身份。永久清理是单独动作，不能与普通移出混用。
- `origin` 只描述“怎么成为直接成员”，不参与身份/去重。照片/视频/文档的细类由当前 `AssetRecord.kind` 推导，不把可变 kind 写进目标类型，否则同一素材转 kind 就会产生第二条关系。
- `accessScope/sourceWorkspaceId` 是**加入时适配层观察并记录的来源证据**，不是永久的读授权。每次读取仍按当前原件归属重新判定；权限或归属变化时旧证据不能让失效对象继续可见。

### 2.4 封面不复制媒体

`cover` 使用与成员相同的 `ExploreTargetRef`，例如某事件的真实封面照片或某份图片 asset。展示时通过现有 `resolveEventMedia` / `assetUrls` 读取；不保存 Blob、data URL、路径字符串或旧对象 URL。工作作品可暂只作为成员预览，若封面允许引用作品，也只能引用作品 ID 并在原作品加载后取其本地已授权图片。

## 3. Dexie 与 D1 对应

### 3.1 Dexie 后续版本建议

在 Dexie **v11** 增加两张表，现有 v10 表定义不改；升级只建空索引，不回填/不播种主题：

```text
exploreThemes:
  id, workspaceId, updatedAt, sortKey, archivedAt, deletedAt

exploreMemberships:
  id, relationKey, themeId, workspaceId, targetType, targetId,
  updatedAt, removedAt, [themeId+sortKey], [workspaceId+removedAt]
  &relationKey 是唯一索引
```

上述是逻辑索引清单；实际 Dexie schema 语法仍需实现阶段验证。无新 Blob 表。普通列表按 `workspaceId` 取主题再用纯函数过滤；关系按 `themeId`/workspace 取，禁止每张卡单独再查一次成员。

### 3.2 D1 不新增业务表

沿用现有 `records` / `changes` 两个表。新增两个逻辑 collection 名，与 Dexie 表同名：

| 逻辑实体 | Dexie | 同步 collection | D1 存储 | 主键 |
|---|---|---|---|---|
| 主题 | `exploreThemes` | `"exploreThemes"` | `records(collection,id,payload)` JSON | `id` |
| 直接成员 | `exploreMemberships` | `"exploreMemberships"` | 同上，row-per-relation | `id`，唯一关系由客户端保证 |

不增加 SQL 列、外键或触发器；D1 不需要理解成员关系。主题和成员都不属于 `assets`，不触发 Blob 上传。

后续代码需同步扩展三处 allowlist：`src/sync/cloudflare.ts` 的 `SYNC_COLLECTIONS`/`LOCAL_TABLES`，`cloudflare-sync/src/index.js` 的 `COLLECTIONS`。Worker 继续复用 hash/409/分页 `changes.seq`。这只是允许既有通用集合，不是新同步协议。

## 4. 内容类型适配：只持久化稳定身份

由一个**内容适配层**负责 resolve/校验/标题/日期/图像/打开入口；Theme UI 不直接拼表名。

| 逻辑类型 | 实际记录与身份 | 归属/关联守卫 | 在六视图中的派生 |
|---|---|---|---|
| `event` | `events.id` | 事件是空间所属对象。当前归属由 `collectionId → collections.workspaceId` 求，旧 `workspaceId` 只辅助核实；加入时记 `accessScope:"workspace", sourceWorkspaceId`。必须是主题 workspace 的当前可读事件。日记、普通事件、特殊事件和未来事件同属一种稳定身份，显示细类看 `eventType/contentType`。 | 时间、内容、概览；有图时进相册；特殊/未来事件可进计划。 |
| `asset` | `assets.id` + 原 `blobs.id` | 当前素材表没有 workspaceId，素材库本来就是跨空间的全局资料池；适配层明确归类 `accessScope:"global"`。只有当前资料库可读且用户显式选择才建关系；不把 `global` 当授权，也不因它被某空间事件引用就改认所属。 | image/video 进相册；document/attachment 进内容；不能在主题里复制文件。 |
| `plan` | `importantEvents.id` | 当前表是应用级全局重要计划、无 workspaceId；适配层明确归类 `accessScope:"global"`。用户显式从当前可见计划选择，不按日期/同名自动纳入正式成员。 | 按原 start/end 与 kind 分组；不写 completed、不生成重复事件。 |
| `work` | `workspaceId + targetCollectionId + Board.id` | 作品位于某栏目 `settings["studio.v1.<collectionId>"]` 数组，必须带 `targetCollectionId`。加入时适配层由 `collections.workspaceId` 核实并记 `accessScope:"workspace", sourceWorkspaceId`；栏目必须存在且当前属于主题 workspace。仅直接关联作品，不递归加入卡片 source。 | 画布视图；打开 `/studio?board=<id>`。生命周期见 4.2，Explore 不写作品/设置。 |

照片/视频如果是事件附件，**不自动成为直接 asset 成员**：相册从已加入的事件取一层附件并按 assetId 去重，这层是派生结果。只有用户在素材选择器里直接选择 asset 才新增 `asset` 关系；两者同时存在时相册只显示一次并保留两个来源，移出直接 asset 后仍可经事件出现。

### 4.1 推荐的跨工作空间访问规则

1. **主题有且只有一个所有者。** `theme.workspaceId` 必填且创建后不变；不存在“全局主题”“无工作空间主题”。列表、回收站、搜索和创建均在明确 workspace 上下文执行，服务端不根据成员反推主题归属。
2. **空间所属对象只进同空间主题。** `event/work` 加入时必须由适配层解析当前归属，等于主题 `workspaceId`；并写入 `accessScope:"workspace", sourceWorkspaceId`。不能凭客户端传入的 workspace ID 或历史快照通过校验；旧事件归属仍以栏目关系求。`sourceWorkspaceId` 仅记录加入时来源，不是后续读权限。
3. **全局素材/计划可显式加入任意当前空间的主题。** 当前 `assets`、`importantEvents` 没有也不应为了 Explore 强加 workspaceId 外键；它们由原领域声明为全局可见资源。用户从当前可见选择器勾选后才产生关系，写 `accessScope:"global"` 且不伪造 `sourceWorkspaceId`。自动建议、导入原件的内部附件、同名匹配都不能直接落为正式 global 成员。是关系访问说明，不是可伪造的“通行证”。
4. **`global` 不是权限判断。** 写命令只接受适配层给的类型与 `accessScope`，忽略/拒绝调用方自带覆盖值。读取每次都调用原领域的 `canRead`/归属解析：素材/计划若未来增加空间归属或访问限制，旧关系不会因写着 global 绕过；事件/作品若移动归属，立即按 `out_of_scope` 处理，不展示其标题、缩略图或编辑入口。
5. **当前隔离是逻辑隔离，不是多租户安全认证。** 单用户自管多空间时，所有空间和全局内容都属同一本地用户；不把主题切到别的工作空间、不在当前空间列表显示其他空间主题，即满足本产品范围。若将来支持共享工作空间/多用户，现有整库同步令牌不能授权到空间级，必须另立项增加认证主体与服务端授权/密钥范围；在此之前不得宣称“已做权限隔离”，也不得把该需求当作加一个 `global` 字段就能解决。
6. **切换工作空间清理视图上下文。** catalog/repository 每次以 `workspaceId` 为参数和 liveQuery 键；切空间取消旧搜索、选中主题、暂存 picks 和失败操作，不把上一空间主题缓存当当前数据。事件候选为该空间各栏目的可读事件，作品候选为这些栏目的作品；素材/计划候选仅含适配层报告当前可读的全局项，并明确标注“全局素材/全局计划”。绝不能把当前空间主题带过去或通过复制关系行复制权限。
7. **保留原领域删除保护。** 「删除工作空间不得连带删除其他空间或全局素材」不意味着给素材虚构归属。第一阶段仅在现有素材用途检查中**追加只读的主题引用判据**：任何未永久清理（含仅归档/在回收站）的主题，只要仍有未移出的直接成员或封面指向某 asset，该素材就视为被引用；`deleteWorkspace/deleteCollection/deleteEvent` 的孤立素材清理必须跳过它，直接 `deleteAsset` 沿用既有保护拒绝，直到用户先移出/永久清理相关主题或改封面（或未来有显式全局回收流程）。这是接入引用保护，不重构原件软删除。主题/关系自身不因容器删除被级联清除：所属空间不存在的主题保留但不可见/不可操作，其他空间与全局资料不受影响。

### 4.2 Studio 作品引用生命周期

**唯一推荐身份是 `(workspaceId, targetCollectionId, workId)`。** 关系已以 `themeId` 固定所有者，记录 `sourceWorkspaceId + targetCollectionId + targetId=workId`；不能只凭 `workId` 跨栏目查找，更不把作品标题、卡片或内嵌照片复制进主题。读取使用现 K36 相同的 `studio.v1.<collectionId>` 实时数组查找，不缓存可脱离原件的展示。

| 事件 | 对 Explore 引用的结果 | 必须执行/禁止 |
|---|---|---|
| 栏目改名 | 栏目 ID 不变，作品 locator 不变，引用保持有效；界面解析当前名称 | 不把栏目名写进 key；`updateCollection` 改名不触发关系改写。 |
| 修改原作品名称/内容/卡片/封面 | 同一 collection/id，关系稳定，预览与打开读取最新原作品 | Explore 只读 liveQuery，不保存标题/图像快照，不写 settings。 |
| 独立复制作品（含现有“复制”或备份 merge 的副本） | 复制品由原 Studio 生成新 `Board.id`，与原关系无绑定 | 只有用户明确对新作品再次添加才建新关系；复制原作品不复制成员。 |
| 删除作品（现有 Studio 从 settings 数组过滤） | 关系行原样保留；resolver 返回 `invalid/work_missing`，不计正常数量、不显示为正常作品 | 不自动新建替代、不自动删除关系、不把时间线摘要当作品恢复。其他有效成员照常显示。 |
| 改名/删除后新建同名作品 | 新名称不具身份；新作品新 ID | 不按名称重绑旧关系；仅同 collection 同原 ID 才能原位解析。 |
| 删除栏目或所属工作空间 | 栏目/设置行被现有硬删，关系仍是原 locator；报 `invalid/collection_missing` 或 `workspace_missing`，主题不级联删除 | 不重建栏目/作品，不把它们当正常内容；如通过完整备份 replace 原 ID 一并恢复，关系才可重新解析。仅凭删除后的关系不能“恢复”作品。 |
| 将来栏目内作品迁移（当前无此命令） | 不假设仅保留 workId 足够；locator 的 collection 随迁移改变 | Studio 迁移动作必须产出 old→new locator 映射；Explore 在同一明确迁移命令中把受影响关系改为新 `targetCollectionId`、重算 relationKey/id，保留加入时间，旧引用不悬挂、不误指新栏目偶然同 ID 对象。此能力不纳入第一阶段。 |
| 将来跨工作空间移动/复制 | 当前不支持集合跨空间移动；即使未来支持也不自动继承旧主题关系 | 视为新授权范围：不把旧 `sourceWorkspaceId` 改为新空间后直接激活。需显式导出/采用或另建副本和关系，重新做目标归属校验；第一阶段不实现。 |

**并发边界：** 作品与同栏目其他作品同在一条 settings 行，Studio 已用“读存储快照比较 + 串行保存 + 失败重载”保护整行；云端并发编辑该行仍由现有整行 409 决定。Explore 加/移成员只写自己的关系行，不改 settings，故不会因为给作品加主题就重写整条作品行或制造 Studio 写冲突；但另一设备改作品后，Explore 预览需随 liveQuery 更新。若作品被删除，关系同步成功不代表可恢复作品；第一阶段无作品回收站，不提供跨模型事务或凭关系重建。未来作品回收/迁移属于独立 Studio 能力，不阻断只读引用的本地持久化。

## 5. 删除、归档、恢复与永久清理：第一期只负责 Explore 自身

### 5.1 第一期的承诺与不做的事

**承诺：** 主题可真实保存、归档/取消归档、移入回收站/恢复；恢复主题时，原先有效且未移出的直接成员关系随主题恢复。删除/移出主题关系不删除任何原始内容；永久删除主题留下可同步的脱敏墓碑，阻止离线旧设备复活。

**明确不做：** 不重构日记、普通事件、素材/Blob、重要计划、Studio 作品、栏目、工作空间的删除机制；不新增它们的 `deletedAt`/回收站，不做全局原件恢复，不更改作品数组格式或把 Explore 关系写进原件。当前硬删除发生后，Explore 无法凭引用恢复它，也不尝试重建。除 4.1 所必需的无效直接删除/孤立清理保护外，第一阶段不改变原领域删除语义。

**失效不是可恢复状态：** 第一阶段 resolver 只区分 `active`、`invalid`（细分 `source_missing/collection_missing/workspace_missing/out_of_scope`）。不把底层硬删除误报为 `trashed`，不提供“恢复原件”按钮，不因失效自动移除关系，因为如果用户之后通过完整备份 replace 等合法方式让同 ID 原件重新存在，原关系可自然再次解析。该现象来自原件恢复，不是主题恢复创造了原件。未来独立全局原件回收站可另加 `trashed` 状态与 purge 通知，不纳入本次。

### 5.2 操作规则

| 操作 | Theme | Membership | 原始内容/其他模块 |
|---|---|---|---|
| 归档主题 | `archivedAt=now`；移出活跃大厅与默认搜索，保留归档列表 | 不变，仍可按归档上下文查询 | 无影响；其他主题/原件正常。取消归档清 `archivedAt`，不涉及删除/恢复。 |
| 删除主题（进回收站） | 设置 `deletedAt=now`，不设 `purgedAt`；从正常列表/计数/搜索隐藏，trash 可见 | **不批量删关系**；保留 active 与已 removed 各自状态 | 不删、不改、不移动任何原件、作品或栏目。 |
| 恢复主题 | 仅未 `purgedAt` 者：清 `deletedAt`，保留原 `archivedAt`（之前已归档则仍归档）与原 ID；仍归原工作空间 | 原先未移出的 active 关系恢复可见；之前主动移出的保持 removed。有效成员照常显示，失效成员显示独立占位 | 不重建/恢复任何原件。有效原件立即解析；已硬删除者保持 invalid，不影响其他有效内容。 |
| 移出成员 | 可按当前 UI 规则清理指向该对象的封面展示引用，不删主题 | `removedAt=now, removedReason:"user"`；关系行保留。重新加入清 removedAt、更新 addedAt | 原件和其他主题完全不受影响；取消归档/恢复主题不会复活主动移出的成员。 |
| 永久删除主题（仅 trash，可确认） | 写 `purgedAt=now` 并把名称、描述、封面、排序等脱敏为最小墓碑；保留 id/workspaceId/版本/时间 | 同事务对所有对应关系写 `removedAt`（若空）、`removedReason:"theme_purged"`、`purgedAt=now`，脱敏为最小关系墓碑 | 原件、其他主题零影响。不可恢复该主题；不会删除/改写原件。 |
| 原始内容被现有机制删除 | 不自动删除/归档/移动主题 | **保留关系行**，不伪造 `removedAt`；resolver 返回 invalid/source_missing，不能计作正常数量或展示标题/图像 | 由原领域按现有硬删除规则处理。不要调用 Explore 重建；其他有效成员不受影响。 |
| 永久删除原始内容 | 同上，不改主题元数据 | 同上，关系保留为失效引用；只有未来有可验证的永久清理协议才可标记 removedReason，本阶段不新增 `source_purged` 流程 | 仍由原所有者执行并处理原有其他引用；不能从主题行恢复。 |
| 删除栏目 | 不删主题 | work/该栏目事件关系保留但 invalid；其他栏目成员、全局素材/计划关系仍有效 | 现有实现硬删栏目/事件/设置；Explore 只识别 missing。栏目若以后经 replace 原 ID 恢复，同 ID 引用可重新解析。 |
| 删除工作空间 | **不级联删除主题或关系**；保留数据但该空间不存在时整空间内容不展示、主题不可操作，无“所属空间”无法恢复 | 关系行保留；归属失效。其他空间和全局素材/计划不删除 | 现有实现会硬删该空间设置/事件。4.1 的素材引用保护必须让被主题引用的全局资产不随事件/工作空间清理被误删；这不等于阻止用户原领域其他删除。 |

恢复主题只清主题的可见性标记，不触碰原件。没有原件恢复保证时，不能把“成员关系回来了”宣传为“照片/作品回来了”。备份 replace 可回滚到导出时间点，这是整个数据库备份的能力，不是主题回收站。

### 5.3 永久删除的主题与成员墓碑

同步没有跨记录事务。A 删除主题时只更新 Theme 行；B 同时新增成员是另一 Membership 行，无 409，两个都会到云端。推荐语义是：**删除不级联成员；晚到新增进入“父主题已删除”的休眠状态，不自动让主题复活，也不无声丢掉 B 的操作。** 主题从回收站恢复后这个新成员才可见；若它后来被移出则保持 removed。

永久清理必须先在本地事务完成父/成员软清理再同步普通 payload 更新，不能只对父行调用物理删除：现有 Worker 对不存在的父记录没有外键检查，且会继续接受其他设备的新增子行。保留脱敏父墓碑 `purgedAt`；任何客户端看到父 `purgedAt` 时，对晚到的 active 子行只隐藏/可重写为关系墓碑，永不显示、恢复或让主题复活。主题 ID 永不复用；成员行也保留最小墓碑 `id/themeId/workspaceId/schemaVersion/purgedAt/updatedAt`，不再保留名称、封面、排序或对象隐私数据。第一阶段不把墓碑从同步集合物理清掉；未来若做收集器，需能证明所有可能离线设备都已越过清理点，不能只凭本机时间。

## 6. 云同步与冲突规则

### 6.1 可直接复用的部分

- 两个新 collection 的每条记录继续走 `readLocalRecords → hash/baseHash → /v1/changes → changes.seq`。主题创建/改名/封面/排序/归档/soft delete、单条关系加入/移走/重排都是普通小 payload 更新。删除/恢复不需要新接口。
- 整个 Explore 命令在本地 Dexie 单事务写所需行（通常一行；移出同时清 cover 才写两行）。跨行上传非原子，UI/同步完成前必须能解析中间态：隐藏父主题时不以关系推断标题；封面失效回退。不要声称云端事务。
- 当前无自动 LWW/字段合并：同一 Theme 行的名称与封面同时被两端编辑会整行冲突；按现有“保留本机/云端”流程，不把 `updatedAt` 当可靠时钟偷偷覆盖。冲突选择后更新基线和 `updatedAt`。

### 6.2 推荐冲突表

| 并发操作 | 记录键关系 | 处理 |
|---|---|---|
| 两端创建不同主题/不同成员 | 不同 ID | 都接受；主题重名允许。 |
| 两端同时加入同一主题的同一对象 | 同一 relationKey → 同一 ID | 先统一“等价新增”的规范化 payload；hash 相同则 Worker noop。`addedAt/sortKey` 不同导致 409 时，Explore resolver 比较：两边都 active 即语义等价，保留最早 `addedAt`（原加入时间）、稳定取较小 sortKey，更新本地同一行，不提示重复内容；不得产生第二行。 |
| A 删除主题，B 加入成员/编辑主题 | Theme 行与 Membership 行不同 ID | 新增成员晚到休眠；若 B 同时改同一 Theme 行则 Theme 整行 409，让用户选择保留修改或删除，不能自动以编辑撤销删除。 |
| A 恢复主题，B 移出/加入成员 | 不同行 | 都接受；移出保持 removed，加入 active；恢复后按各自状态显示。 |
| 同一成员 A 移出、B 再次加入 | 同 ID 409 | 两端意图不同，要求选择本机或云端版本，写明“移除/保留关联”；不做时间戳 LWW。 |
| 原件删除与成员新增 | 原件域 + Membership | 第一阶段原件域仍按现有硬删除处理，关系都保留；晚到关系与旧关系一样解析为 invalid/missing，不展示为正常内容。读侧不擅自清成 removed（以便合法整库回滚后同 ID 能解析），更不重建原件。 |
| 两端永久移除主题 vs 新增成员 | 父墓碑 + 子行 | purgedAt 永久压住晚到子行；不复活、不恢复，客户端可把该子行写成最小关系墓碑。 |

多设备离线：所有变化留在本地 Dexie，重新联网沿用已有基线 hash 推送；不写 localStorage 以外的隐藏队列。缓存中尚未同步的删除标记是真实生命周期字段，不依赖「请求成功才生效」。达到 5MB 的单条只可能是错误地把大量成员塞进 Theme；row-per-member 从模型上避免。

### 6.3 发布前必须补的兼容门

当前客户端会拉取 Worker 的全部新 collections。旧客户端不认识 `exploreThemes/exploreMemberships`，可能在应用远端写入时失败，不能直接开始发布这两个集合。建议在 Worker 给现有 `/v1/changes` 增加**向后兼容的能力门**：旧客户端不声明能力就只得到旧 collections；新客户端以 opt-in header/参数声明 `explore.v1`。Worker allowlist 先支持新集合，再让支持 capability 的客户端推送/拉取；未支持 Explore 的设备继续同步其他模块而不被未知行卡住。这是现有 HTTP/增量游标的参数扩展，不是第二套同步服务。需测试混合版本、离线旧设备重新上线与回退。若不在首批支持旧客户端，则不能把已启用 Explore 的库同步给旧设备，必须版本门禁。

## 7. 备份兼容：建议 `BACKUP_VERSION = 6`

- `BackupPayload` 新增 `exploreThemes: ExploreThemeRecord[]`、`exploreMemberships: ExploreMembershipRecord[]`。v1–v5 读取默认空数组；格式校验/旧格式测试保持。新完整备份包含活跃、归档、回收站及同步墓碑（purged 只需脱敏行），确保恢复后回收语义和离线屏障不丢。校验和仍覆盖整个 payload；stats 增加两类计数。
- **replace**：清空后按原 ID 放回两表；工作空间/栏目/事件/素材/计划原 ID 也未变，有效关系原位解析。备份时已失效的引用原样保留为 invalid，不重建原件也不自动删关系；回收站主题及其成员墓碑也原样恢复。用户仍可从备份回滚。
- **merge（恢复副本）**：所有 restored Workspace/Collection/Event/Asset/Plan 都已是新 ID。主题新 ID；成员不能保留旧 ID/relationKey。映射规则：

```text
themeMap: payload.theme.id → createId("theme")
workspaceMap: 由现有 merge 工作空间映射提供
event → eventMap；asset → assetMap；plan → importantMap
work → (collectionMap[targetCollectionId], targetId)   // merge 保留栏目内作品 ID
```

  每条 Member 用新 themeId、新 workspaceId、映射后的 target 与 collectionId 重算 `relationKey/id`；`accessScope` 仍由类型/新目标归属决定，旧的 workspace-owned ref 的新 `sourceWorkspaceId` 取 workspaceMap，global asset/plan 仍无 sourceWorkspaceId；`origin` 标 `backup_merge`。目标/栏目无法映射则丢弃该成员并报告跳过数，不留下孤立引用。封面同样映射，失败则 `cover` 省略回退自然封面。归档/删除/移出时间保留其状态含义，但副本归当前新空间。重复导入同一备份因新 themeId 不复用不会重复原主题；若输入自身有重复 relationKey，在 catalog normalize/事务内合并一次。已 `purgedAt` 的主题不复生为普通主题，只按新身份恢复脱敏墓碑；没有有效父主题的已失效引用在 merge 中按无法映射处理并计数，replace 则保留原状。
- 现有 `mergeSettings` 已把 `studio.v1.<oldCollection>` 改为新栏目键；不必把 Explore 放进 settings，也不要把主题删除映射到 `collectionSettingKeys`/`deleteCollection`。备份导出旧版不含 Explore，不会凭空造建议主题。
- Worker/D1 不需要解析备份，也不增加表。测试需覆盖 v5 空数据、v6 round-trip、replace 同 ID、merge 全类型引用、重复成员、缺失目标、回收状态和两份副本互不影响。

## 8. K36 平滑接入

保留现有大厅、六视图、创建/编辑 sheet、暂存预览、相册大图、响应式布局；换掉数据来源与提交边界：

1. `src/lib/explore.ts` 保留 `ExploreTheme` 视图类型/搜索排序/显示规则；正式记录类型放 `src/types.ts`，纯 normalize/校验/ID/映射函数留在纯模型。不要把它作为 Dexie 写入层。
2. 新增数据访问层，例如 `src/features/explore/exploreRepository.ts`（建议名）：封装 `listThemes/getTheme/createTheme/updateThemeMetadata/archive/unarchive/softDelete/restore/purge/addMembers/removeMembers/reorder`。UI 不直接调 Dexie/Cloudflare，也不提供跨空间 moveTheme。输入按 4.1 校验当前 workspace 的目标；写操作 `updatedAt=now` 并返回新记录。`addMembers` 只接受已验证的 refs、去重；同 relationKey 已存在且未 removed 则忽略，removed 的同一行重新激活；一次提交只写新/变化行。remove 只设 removedAt，永不清原件。
3. 新增只读 `useExploreCatalog(workspaceId)`（或 repository 投影 hook）：Dexie liveQuery 当前空间主题、相关成员与此空间可访问的内容 caches；事件/素材/计划继续用 store/适配层投影，作品把现 K36 页内 `liveQuery(studio settings)` 移出页面。解析状态 `active | invalid(reason)`，其中 reason 为 `source_missing | collection_missing | workspace_missing | out_of_scope`；计数仅算 active，invalid 保留关系并显示明确失效占位，不在 render 中清理或恢复。切空间换 hook key 并清 UI 暂存。
4. `ExplorePage.tsx` 删除 `exploreMemory` 作为真相源；加载/错误/保存中/冲突提示由 repository 状态驱动。暂存 `picks` 和预览数量继续只存在 React state；确认按钮 await `addMembers` 后从 liveQuery 得到持久结果。K36 的“删除”映射为 softDelete，界面新文案区分“移入回收站/从回收站恢复/永久清理”；归档是独立菜单动作与列表，不与删除共用一个图标含义。永久清理必须确认且只在回收站提供。
5. **初始建议去留：** 正式持久化开启后不再每次刷新生成 4 个伪正式主题，也不把旧内存主题静默导入数据库。空库显示 K36 空态；`buildStarterExploreThemes` 可改成显式“从真实内容生成建议”的只读抽屉，用户点“采用为我的主题”才创建真实记录。若第一阶段仍需预览，用同一 repository 的 memory 实现/feature flag 复用视图，不让两套模型长期并存。
6. 内容打开仍用原入口：事件 `openEditEvent`、asset `/library?asset=id`、work `/studio?board=id`、plan 原计划视图。Explore 不负责保存原件。 
7. 迁移验收：旧 v10 → v11 升级只新增空表；已有 K32–K36 数据不做改写、不自动生成主题。v10 客户端不能降级打开v11库的风险由版本门禁/备份提示处理，不能假装无感。

建议 repository API 形状（本地第一阶段；云同步由同一 Dexie 行经第三阶段协议传输，Repository 不直接联网）：

```text
query(workspaceId, { includeArchived, includeDeleted, search, sort }) → ThemeSummary[] // 必须显式空间
get(themeId, { workspaceId, includeDeleted })
create({ workspaceId, name, description, cover? }) → id
update(id, patch) / archive / unarchive / restore / softDelete / purge
addMembers(id, refs[], origin) → { added, reactivated, skipped }
removeMember(id, membershipId) → void（set removedAt；不动原件）
reorderThemes(workspaceId, orderedIds) / reorderMembers(themeId, orderedIds)
```

`purge` 同时写主题与成员脱敏墓碑，是唯一需要多行本地事务的常规命令。失败回滚且不先修改 UI 暂存。业务错误（重复/越界/已软删/父已purged/来源失效）返回可显示原因；读取失效不自动转为删除。第一阶段 API 没有 `restoreOriginal`、`moveWork`、`softDeleteOriginal`。

## 9. 性能、可靠性与测试重点

- 主题行只含短文字和引用；成员一行一关系。单个主题万级成员不会把 Theme 行撑到同步上限；同步首次扫描会增加 O(M) 小行，之后只有变化行传输。Worker 每批最多200条，客户端现有分页游标沿用，不设“无限一次推送”。
- Dexie 按 workspace/theme 索引取相关行；UI 一次加载当前空间主题及所需成员到 Map，禁止 N+1 每卡查库。搜索优先名称/描述；成员标题依赖已加载内容，不用数据库全文扫描。
- `sortKey` 用可比较的 fractional ASCII：在相邻两键间只改写被移动行；空列表/尾部插入生成确定性键；键过长时后台惰性重排该工作空间/主题，不每次拖动全表写。默认“最近整理”按 `updatedAt`，手动排序不改这个时间语义时可另设 `manualOrderUpdatedAt`（若以后需要）。 
- 图片封面只存 ref；实际图用已有 assetUrls/mock/原作品数据，列表 lazy，加载失败或原图 invalid 时回退。不要把 dataURL/Blob 复制进主题行。
- 计数从已加载关系+解析器计算；处理重复、间接相册去重、同名、空主题、千主题关键路径。归档/删除的完整计数不在大厅热路径。
- 关键测试（未来实施，按阶段归属）：pure normalize/ID/accessScope/去重/恢复状态；Dexie 合成旧库升级与事务回滚；repository add/remove/re-add/archive/softDelete/restore/purge/墓碑；失效事件、计划、作品、栏目及 global scope 不绕过；并发生 add same target、theme delete vs add、remove vs re-add、purge vs add；Worker allowlist/旧客户端 capability；备份 v5/v6 replace/merge 全类型映射、重复与 invalid；离线重试幂等；大量关系/长 payload/Blob未复制；第四阶段做多工作空间切换/隔离、Studio 改名复制删除/作品并发、多设备同步与桌面/平板/手机真实浏览器验收。不得用真实用户库做迁移；未做原件软删除前不编写“恢复原件成功”的承诺测试，改测它始终 invalid 且可回滚整库备份。

## 10. 尚未解决的架构条件与四阶段实施

### 10.1 哪些会阻止开发，哪些只是被本期排除

1. **可靠授权尚不存在：影响“权限隔离”的承诺，不阻止单所有者第一期。** 当前没有工作空间 ACL 或按空间签发的同步凭据。若要求防止同一账号其他客户端/恶意本地代码访问其他空间，或支持多人共享，必须先有服务端认证、空间成员/角色、同步数据服务端过滤；这是新安全架构，不在 K37 实施范围。本文的推荐规则保证正常产品路径不混用、不隐式关联、不把 `global` 当通行证；不能把它声称为抗攻击的权限系统。Phase 1 可在单所有者边界内开发，对外文案不得声称多租户隔离。
2. **旧同步客户端不认识新 collections：阻止第三阶段上线，不阻止本地开发。** 必须先有 6.3 的能力门或明确的全体升级硬门禁；否则只升级 Worker allowlist 会让旧设备被未知远端行卡住。Phase 1 不接云、Phase 2 先完成备份不等同已具备云同步兼容。
3. **原件仍是硬删除：阻止“恢复原始内容”的承诺，不阻止本期主题生命周期。** 验收只承诺主题/关系恢复和失效识别。若产品最终坚持在 Explore 恢复已删原件，那是独立全局回收项目的前置条件，本文不把它伪装成第一期已完成。不得添加“恢复原件”按钮或靠缓存克隆内容。
4. **Studio 作品在整行 settings 数组：不阻止引用/重命名/删除后失效识别，阻止把迁移和作品恢复纳入第一期。** 当前没有独立作品表、跨栏目移动或作品回收；本期不新建这些能力。作品并发写继续由 Studio 既有整行快照保护处理。若验收要求跨栏目迁移旧关系自动跟随或恢复已删作品，必须先立项 Studio 生命周期/迁移映射，非 Explore 单独能解决；当前推荐仅为明确不承诺。
5. **栏目/工作空间删除仍是硬级联：不阻止主题自身表落地，但限制容器删除后的可恢复性。** 本期不改变它们的删除；所属空间消失的主题保留但不可见/不可操作且不能承诺恢复，空间内作品/事件关系按失效显示。若产品要求删空间后仍可完整恢复其中主题，必须先做容器软删除，不纳入本期。唯一必须在 Phase 1 接入的是 4.1 的素材引用保护，避免父容器清理误删当前主题仍引用的全局素材/Blob；这不是重构原件生命周期。
6. **不阻塞但已建议定案的规则：** 单所有者下 `asset/plan` 为原领域明确全局可见的资源，允许用户显式加入当前空间主题并记录 `global` 来源；不新增归属字段，不做自动成员。删除默认无限期保留回收站、仅显式永久清理，不做自动到期；旧 K36 内存主题和初始建议不迁移，只能显式采用。`source_purged`/原件 trashed 留给未来全局回收站，第一期不写这些状态。

### 10.2 推荐四阶段（本次均未实施）

#### 第一阶段：Explore 本地持久化

- **实施：** Dexie v11 新增 `exploreThemes`、`exploreMemberships`（空升级、无原件/旧数据回填）；正式记录类型、纯校验/规范化/确定性 ID、Dexie Repository、只读 catalog 投影、K36 大厅与详情接入。启用主题创建/修改/封面/排序、归档/取消归档、软删除/恢复、永久删除脱敏墓碑；成员查询、添加、移出、重新加入、去重。初始建议不再自动播种。
- **必须同时守住：** 写命令只写 Explore 两表；`accessScope` 由适配层给，space-owned 目标校验；切空间清 UI 暂存；失效引用保留并明确占位；已有素材删除/孤立清理调用只读引用判据保护被主题引用的全局素材。不重构日记/事件/素材/计划/作品/栏目/空间的删除生命周期，也不改其存储格式；除引用保护判据外不改既有删除行为。
- **明确不做：** 不改 D1、Workers、同步配置/协议、在线同步行为；不改备份代码/格式（所以此时旧 v5 备份还不会包含新表）；不新增原件回收、原件恢复、作品迁移；不发布旧客户端未支持的云集合。此阶段只在隔离/合成库与开发 feature 环境验收，不能把未纳入备份的主题说成生产数据安全。
- **退出证据：** 纯模型与 index 约束/去重/scope/purge 测试；v10→v11 合成升级、空库、事务失败回滚；K36 真实浏览器创建编辑、刷新保留、归档、删除/恢复原成员、移出再添加、永久墓碑隐藏；原件硬删后 invalid 且其他成员正常；资产保护有效。这些通过只是进入第二阶段的前提。

#### 第二阶段：备份兼容

- **实施：** `BACKUP_VERSION=6`，payload 增加两数组/统计/校验；旧 v1–v5 默认空；`createBackup` 全量包含主题、成员、归档/回收站/脱敏墓碑；replace 原 ID 与状态；merge 新主题/成员 ID 与 workspace/event/asset/plan/work 全映射、重算 relationKey、重复合并、不能映射的记录跳过并报告、accessScope/sourceWorkspaceId 正确；导入前后事务与失败恢复。D1/Worker不改。
- **边界：** 只恢复备份中存在且可映射的原件；无法映射的成员不造孤立数据。invalid引用 replace保留、merge按目标缺失跳过。不得把 merge 新副本重新指向原工作空间关系。v6 不被旧客户端接受，需最低版本提示。
- **退出证据：** 手工/自动 v5兼容、v6 round-trip、replace/merge每个 target type、多工作空间不同映射、重复导入、失效成员/归档/回收站/墓碑、备份校验失败不修改现库。此阶段完成后本地持久化才具备完整备份承诺。

#### 第三阶段：云端同步

- **实施：** 先部署 Worker 能力门；Worker 允许并仅向声明 `explore.v1` 的客户端提供新逻辑 collections；客户端扩展 allowlist、LWW/409 resolver、等价新增归一、同关系移出/再入冲突选择、删除主题+成员新增休眠、purge vs 晚到新增加墓碑压制、离线基线/断网重试；snapshot payload 大小/分页/变化游标测试。D1仍复用 records/changes，无新增SQL表。
- **边界：** 不改同步基础协议、不新增主题专用端点、不改变原件/Studio settings 的同步语义；旧客户端门禁未验证不得发布主题集合。冲突处理不凭客户端时钟自动覆盖不同意图。
- **退出证据：** 隔离 Worker/D1与两个以上合成客户端：创建/修改/归档/恢复/移出/重排、同一对象双设备加入去重、delete vs add、remove vs re-add冲突、offline purge vs stale add、旧客户端混跑不被新行阻断、断网恢复/重建本地后收敛同一结果；无原件被改或复制。

#### 第四阶段：完整验收

- 桌面、平板、手机真实浏览器：主题创建编辑、刷新持久、归档/取消、删除/恢复成员完整、永久删除不可复活、失效占位不误算、其他有效内容正常、键盘/触控和原五项移动导航回归。
- 多工作空间：切换后只显示当前主题/允许候选，无隐式全局升级、不泄漏越界标题/封面；显式 global asset/plan 可用且 adapter 改动权限后失效；删除空间不误删其他空间/全局素材；Studio 改名/修改/复制/删除/栏目删除的引用表现和并发不改原件。
- 备份与多设备：按阶段二/三的全部场景在真实浏览器/隔离端到端通过，含replace/merge后有效/invalid/墓碑、多设备同时操作与离线重放；大量主题/成员性能与 payload 上限。
- 只有四阶段证据通过才把 Explore 持久化标记为已验收；数据安全测试不得为了工期删减。未实施原件回收、作品迁移、多用户授权仍是明确未交付项，不得写成已完成。

**修订后的推荐结论：** 保留 `exploreThemes` + `exploreMemberships`、D1 通用 records/changes、Repository 接入 K36。第一期只需把主题和关系的本地生命周期做扎实：归档、软删除、恢复、明确移出、永久墓碑都不触碰原件；原件已失效就诚实显示不可用，不承诺恢复。`workspaceId` 固定所有者、事件/作品按当前归属只进同空间，素材/计划由适配层声明为全局资源且必须用户显式选择；`global` 是来源而非授权。Studio 作品以 `(workspaceId, collectionId, workId)` 为 locator，改名/修改稳定、复制新 ID、删除后失效；当前不新增迁移或回收机制。按本地持久化、备份兼容、云端同步、完整验收四阶段推进，任何数据安全环节都不因工期跳过。
