# LifeWorkshop 统一数字记忆系统

**P0 工程复核与实施决策稿 · 2026-12-31**

一张旅行照片可以出现在多个相册、事件和作品里。所有这些位置应指向同一个素材 ID。删掉其中一个故事，用户仍能在资料库找到原件。**现有工程已经支持本地整理和播放。下一步应先解决恢复时重复建原件、新数据不能同步和大库读取成本。**

## 1. 范围与证据

本次以 `integration/lifeworkshop` 的 `1e14dc0` 和开工时 209 个未提交路径的合并视图为准。单独检出该提交不能复现此现场。仅更新六份设计文档，未改应用、运行迁移或连接用户数据。复核采用三路独立只读审查，主控核对调用点、模型和测试证据后统一写入。

[当前状态](CURRENT_STATE.md) 的「统一数字记忆 5239 → 5173 本地整合」记录了 M1–M6、K69 等已接入主区。[M2](MEMORY_M2.md)、[M3](MEMORY_M3.md)、[M4](MEMORY_M4.md)、[M5](MEMORY_M5.md)、[M6](MEMORY_M6.md) 是各阶段快照。旧 P0 的 v11 / 备份 v5、阶段文档中的待集成、任务池待认领都不能单独用来判断当前功能。现行代码为 Dexie v12、整库备份 v7。任务池状态未改。

| 本次术语 | 证据边界 |
| --- | --- |
| 已实现 | 当前工作区能追到入口和执行路径。历史验收另列，本轮没有重新运行应用 |
| 部分实现 | 已有路径，但存在范围限制或不同入口行为不一致 |
| 未实现 | 本次核查的链路没有目标能力。后文标为建议的内容均未落地 |
| 待验证 | 静态审查无法确认设备、容量、真实云端或跨版本结果 |

阅读顺序为[实体、关系与迁移](MEMORY_DATA_MODEL.md) → [素材导入与手机端](MEMORY_IMPORT.md) → [相册、事件与时间线](MEMORY_TIMELINE.md) → [临时展示与自动回忆](MEMORY_PLAYBACK.md) → [验证计划](MEMORY_TESTING.md)。

## 2. 现有架构与复用决策

下表路径相对 `src/`。资料库是全局原件的管理入口，相册和独立时间线按工作空间组织。栏目、视图、Explore 主题、作品均有自己的职责。

| 环节与状态 | 入口 → 依赖 | 复用与差距 |
| --- | --- | --- |
| 本地素材与引用保护 · 已实现 | `pages/AssetLibraryPage.tsx`、`store.ts` → `lib/memory/mediaRepository.ts`、`usage.ts`、`photoRemoval.ts` → `db.ts` | 原件与元数据共用 ID。事件、节点、封面、作品、方案、素材箱、相册与 Explore 需共同参与删除复核。事件及素材仍缺通用回收站 |
| 导入与时间整理 · 部分实现 | `features/media/ImportPanel.tsx` → `lib/memory/import/`、`mediaRepository.ts` | 选片、批次、EXIF、去重、手动修正、内存缩略图可复用。重启需重选文件，未实现后台续传。移动端权限与格式待实测 |
| 相册和时间线 · 已实现 | `pages/MemoryLibraryPage.tsx` → `lib/memory/albumRepository.ts`、`timelineRepository.ts` | 可分别建空容器、排序、关联、解绑、回收、恢复，从线创建同名快照相册。绑定不展开成员，不持续同步 |
| 标签 · 部分实现 | `lib/memory/schema.ts`、`tagRepository.ts`、`types.ts` | 有全局标签词表和四类目标契约。现有统一管理主要面向相册、时间线。事件和素材仍用字符串数组 |
| 分组和投影 · 已实现 | `features/media/MemoryGroupingPanel.tsx` → `lib/memory/groupingRepository.ts`，`features/timeline/MemoryLineWorkspace.tsx` → `storyProjection.ts` | 确认分组才写事件和关系。严格与均匀投影、横纵布局和视觉聚合可复用。视口裁剪未消除底层全量读取 |
| 临时展示与播放 · 部分实现 | `features/timeline/MemoryPicker.tsx`、`MemoryPlayer.tsx` → `lib/memory/session.ts`、`features/timeline/playbackPlan.ts` → `PlaybackStage.tsx`、`RopePlayback.tsx` | 混选、单张、事件、日历分组和五布局已有实现。自选范围、默认历史、手动展示仍有不同取数与冻结规则 |
| 艺术轴 · 已实现独立路径 | `components/ArtDesk.tsx` → `artPlayback.ts`、`lib/memoryPlayback.ts` → `components/ArtScene.tsx` | 保留单条及周拼贴、节点选择和艺术场景。通用播放引擎尚未完全共用 |
| 备份和云端 · 部分实现 | `backup.ts` → `lib/memory/archive.ts`，`sync/cloudflare.ts` | 本地 v7 备份包含七表和零引用原件。追加恢复会新建 ID。记忆七表或不兼容字段会阻止整轮云同步，未实现这些数据的云端往返 |

**未实现的关键能力**包括追加恢复时复用已核实的本地原件、记忆七表完整云端往返、事件与原件的统一回收恢复，以及只为可见内容和邻近项保留原件 URL。相册跟随时间线自动增删也未接入，依照产品决策继续保留手动快照。

**待验证的边界**包括真实历史库升级、跨设备长时间离线后的冲突、手机选片部分授权和中断、真实大图库的冷启动与长期播放。现有模拟结果见[历史样本与验证计划](MEMORY_TESTING.md)。

## 3. 一次旅行的读写边界

```text
选片 → 检查原件与时间 → assets + blobs
                         ├─ 主动收录 → albumAssets → 相册
                         ├─ 确认分组或关联旧事件 → assetRefs → events → timelineEvents → 时间线
                         └─ 临时选片 ──────────────────────────────────────────┐
相册与时间线只通过 timelineAlbums 建立浏览关联                              │
授权的相册成员、时间线成员、单独事件和重要事项 ──────────────→ 临时会话 ←─────┘
                                                             ↓
                                              手动预览 / 自动计划 → 卡片或移动时间轴
```

以一张天池照片为例，先单独入库，事件数保持不变。再放入「旅行」与「摄影」两个相册，建立一个旅行事件，分别放进「这一年」和「长白山」。此时应有一份原件、两个相册成员、一个事件、两条时间线成员。混选播放保留各来源路径，同帧照片去重。退出播放不保存成员。删除「旅行」相册不改另一个相册，移除两条线上的成员不删事件。即使最后删除事件，照片仍在库中。备份追加属于单独的重复风险，不能用正常入库的去重结论代替验证。

**建议的职责边界。** React 负责操作和显示。纯 TypeScript 负责归档资格、日期标准化、分组、投影和播放计划。Repository 负责工作空间检查、批量读、引用与事务。适配层连接 Dexie、备份、可选云端和设备选择器。现有 `store.ts` 仍有直接写库，`features/timeline/sessionSource.ts` 直接读事件、Blob 和重要事项。先包住这些操作并建立等价测试，逐入口迁移。保留既有 React、TypeScript、Dexie 和旧栏目读路，无需新增第二套存储或播放器。AI 分类仅作为将来可拒绝的离线主流程之外的建议。

## 4. 下一轮实施计划

产品 P1–P7 是能力方向，项目 M1–M6 是已有交付批次。P1 素材库对应 M1–M3，P2 相册对应 M2–M3，P3 事件关联和 P4 时间线视觉引擎对应 M4，P5 展示和 P6 自动回忆对应 M5。M6 是跨阶段验收，P7 智能扩展暂缓。下表只排剩余工作，未认领或授权开发。验收编号见[测试矩阵](MEMORY_TESTING.md)。路径均为拟写范围，公共接口、备份、数据库和协议归主控。

| 顺序及依赖 | 能力与建议文件 | 自动化和放行条件 | 风险与并行 |
| --- | --- | --- | --- |
| 0 · 先锁定现场 | 模型及历史夹具，`scripts/memory-storage-regression.cjs`、`scripts/memory-recovery-browser-smoke.cjs` | T01–T06、T19，副本可还原，各类原件 ID、字节、引用和墓碑可对账 | 历史候选与工作区有差异。独立准备导入、投影、播放夹具 |
| 1 · 依赖 0 | P1 统一数据访问与恢复预检，`src/lib/memory/mediaRepository.ts`、`usage.ts`、`archive.ts`、`src/backup.ts`、`src/store.ts` | T01–T05、T19，重复追加先预演，等字节按已确认策略复用，所有引用按同一映射恢复，失败零写入 | 错连、覆盖人工时间。恢复和删除事务串行审查，不顺手改表 |
| 2A · 依赖 1 的读取契约 | P1 批量与移动，`src/lib/memory/import/`、`assetUrls.ts`、`src/features/media/ImportPanel.tsx` | T07–T10、T18，断点重选不重复，批读有界，真机配额与权限可恢复 | 内存、句柄失效。可与 2B、2C 并行 |
| 2B · 依赖 1 的标识契约 | P2 相册、标签和回收，`src/lib/memory/tagRepository.ts`、`albumRepository.ts`、`src/pages/MemoryLibraryPage.tsx` | T11–T12、T20，旧标签可读，解除不级联，明确支持恢复的对象 | 误合并同名标签。全局回收涉及新存储时单独评审 |
| 2C · 依赖 1 的读取契约 | P3–P4 事件关联与时间线投影，`src/lib/memory/groupingRepository.ts`、`src/features/timeline/MemoryLineWorkspace.tsx`、`storyProjection.ts` | T13–T14、T18，窗口与全量参照一致，缩放无持久写入 | 漏成员、状态误筛。2B 的公共查询由主控接线 |
| 3 · 依赖 2A、2C | P5–P6 会话、展示、回忆，`src/lib/memory/playbackShelf.ts`、`session.ts`、`src/features/timeline/sessionSource.ts`、`MemoryPlayer.tsx`、`src/components/artPlayback.ts`、`ArtDesk.tsx`、`ArtScene.tsx` | T15–T17、T21，同范围同资格，隐私开关一致，五布局及旧艺术轴各自通过，退出无业务写入 | 错把计划当回忆、旧艺术轴退化。可先并行写只读适配用例 |
| 独立协议线 · 1 后设计，2B 契约冻结后联调 | `src/sync/cloudflare.ts`、`cloudflare-sync/src/index.js` 及模拟协议测试。只有单独授权才实施 | T06、T19、T22，旧端不误删，新端可双向校验原件与关系，能力撤回时停写 | 旧端回传、误同步。未通过继续阻断，不能以跳过字段代替成功 |
| 4 · 上述本地分支联验后 | `scripts/memory-readiness.cjs`、`scripts/memory-scale-browser-smoke.cjs`、`scripts/memory-soak-browser-smoke.cjs` 与原有回归 | T01–T22 按发布范围核验。协议未开放时验安全暂停，真机结果单列 | 先副本、后离线、再模拟双端。P7 智能化留待单独产品评审 |

**回退条件。** 原件丢失、错误引用、隐藏内容泄露、版本误判或未确认的破坏性写入均阻止放行。保留可读旧路径和完整快照，停用受影响的新写入，先在副本验证恢复。不得清库或让旧客户端直接降级打开新版库。
