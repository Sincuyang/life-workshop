# K71 · 统一数字记忆 M2 隔离验收

2026-12-28 · 工程状态 IN_PROGRESS，等人工验收。工作树 task/K71，联验目录为该树下的 `artifacts/m2`。基于 5212 的 M1、K69 联合候选，未合入主区。分支 HEAD 不包含未提交的 5212 功能，单独检出 HEAD 不能复现本次验收。原候选文件摘要保存在 `artifacts/m2-baseline.json`。

## 如何验收

打开 [5205 备份页](http://127.0.0.1:5205/backup)。新端口隔离浏览器存储，建议使用合成数据。点击「核查原件」查看未定拍摄时间、孤立文件、失效引用及同内容候选。导出 v7 后选择文件，先看清单再取消或追加。覆盖会替换整个本机库，勿在日常数据上试验。测试数据由临时 Edge 配置创建，未注入预览页。

- Dexie v12 仅增加索引和 albums、albumAssets、timelines、timelineEvents、timelineAlbums、tags、tagRelations。旧 assets、blobs、events、assetRefs 保留 ID 和字节。带规范 directKey 的新直接引用、关系端点和全局归一化标签有唯一约束。升级不推断拍摄时间，不折叠同字节多 ID，不把栏目、Explore 或旧标签自动转成相册。
- `src/lib/memory/compatibility.ts` 只读查询旧栏目和显式时间线。核查从同一快照取元数据和文件句柄，同尺寸文件逐个求摘要。M1 用量查询覆盖相册成员、封面和标签。回收中保留的所有者继续保护原件。
- v7 在原有整包校验外增加每个原件的 SHA-256、大小、实体与关系验证。新表和旧表在同一 Dexie 写事务中恢复。追加重新映射端点、封面、方案、视图、规范键和墓碑，重名标签追加恢复序号。孤立 Blob 可随包保留，拒绝不安全的追加换号。缺文件、缺表或跨空间有效关联会阻断恢复。v1–6 可检查，旧包缺表时禁止覆盖已有记忆数据。旧版读取器拒绝 v7。
- 继续使用 K69 扩展授权、恢复后暂停和出错补偿。现有 Worker 没有新表能力，发现新记忆数据或未支持的素材字段时整轮同步暂停，不把它们藏入设置，也不宣告成功。拒绝不完整读取、未知集合、原件删除和空集合推断的整批删除。此策略也可能暂停有意清空多条记录后的同步，需要核对。未改 Worker。

## 验证记录

在 `artifacts/m2` 执行，设置 `LW_TEST_PORT=5205`。浏览器脚本以 `node --experimental-websocket` 运行，使用临时 Edge 配置。

| 范围 | 结果 |
| --- | --- |
| T04、T05 · scripts/memory-storage-browser-smoke.cjs | 真实 IndexedDB v11 升级中断、回滚、重试、重开逐字节比对，重复与孤立记录核查。8 条关联、标签重名、v6 追加、旧包拒绝覆盖、重算外层摘要后的损坏包、写入中断、v7 往返和重开通过。备份页 1366、820、390、844 宽度通过预览计数、快速切换、取消及无效文件检查。 |
| T06 · scripts/memory-storage-regression.cjs | 模拟两端首次传输、缺表、部分读取、未授权出站、离线冲突、删除标识、切换目标和覆盖后暂停通过。 |
| M1、K69、Explore | memory-usage、portable-workspace 的 Node 回归和 memory-lifecycle、portable-workspace、explore-persistence 浏览器回归通过，含 v10 旧库、真实图片解码、工作流、编排、Explore 墓碑、配额失败补偿。用 5212 实际 v6 读取器验证拒绝 v7。 |
| 工程 | npm test、npm run typecheck、npm run build 通过。Vite 有大于 500 kB 的包体提示。构建、整套回归、Edge 日志见工作树 artifacts 下 build1.log、test2.log、memory-ui2.log 及 *-2.log。 |

首次旧恢复测试的手工加载器缺少新依赖。仅联验目录的 `scripts/restore-regression.cjs` 补充了真实 archive/schema 模块注入、七张空表和 count，保留全部原断言。合并前需与 K64 协调纳入该测试适配。首次升级中断测试在 abort 事件分派前读取标志，已等待实际事件且仍断言版本及原始字节。备份页首次断言误用名称在前，已按真实顺序核对数字和名称。

## 交接边界

未实现相册编辑、EXIF 导入、播放改造或新集合的跨端传输。未测实体手机、大库资源峰值、真实云端及跨存储写入中进程强杀。K69 异常补偿不能证明 IndexedDB 与 localStorage 间的崩溃原子性。恢复带新关联的库后，正式开放业务写入前仍须协调旧删除路径对时间线、视图和工作空间引用的处理，避免留下失效关系。继续使用隔离副本，遇异常停止写入和同步，不对已升级库强行降级。人工确认前不切换主区、不进入 M3。
