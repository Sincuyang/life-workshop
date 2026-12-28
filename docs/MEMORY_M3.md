# M3 · 统一数字记忆系统隔离联验

2026-12-28 · K72–K75，待人工验收。未提交、未推送、未合入主工作区，未启动 M4。M2 已由用户确认。共享任务只更新进度，不伪填提交号，不同步主区快照。

## 现场与复验

- 在 [导入整理](http://127.0.0.1:5205/library?section=import) 导入同一照片两次，可看到新增和复用。仅入库不产生事件。选中后可修正时间、放入相册、手动新建或关联事件。
- 在 [相册与时间线](http://127.0.0.1:5205/library?section=albums) 创建独立相册和时间线。绑定只加关系，从时间线建同名相册只收录当次关联素材，后续不会自动同步。回收与移除保留原件。
- 5205 服务目录为 `.worktrees/K75/artifacts/m3`。继承 `.worktrees/K71/artifacts/m2` 已验收的 5212 联合基线及 M2（含 K64 恢复测试夹具），再覆盖 K72–K75 分工文件。K71 原目录保留，两个版本不能同时占用 5205。同源会共用该浏览器的本地数据，复测建议使用临时浏览器配置。重新预览时从服务目录执行 `npm.cmd run dev -- --host 127.0.0.1 --port 5205 --strictPort`。
- 四树均基于 5aef9b9，单独检出不含此前所有未提交依赖。文件分工和旧文件摘要见 K75 的 `artifacts/m3-baseline.json`。后续按 K71 联合基线做增量对照，避免用整个工作树覆盖主区。K68 持有的 AssetLibraryPage 保持原样，由 MemoryLibraryPage 在原路由上组合。

## 分工与保护

- K72 负责入库、去重、队列和缩略图。哈希匹配再核验字节，复用 M2 索引，单文件事务失败不影响已成功项。缩略图仅作内存缓存。
- K73 负责相册、时间线、标签及多对多关系。恢复时跳过失效关联，保留暂时回收的对端和用户主动解绑记录。
- K74 负责拍摄时间读取、缺失时间待整理、批量修正预览与撤销。保留原件和事件时间。
- K75 负责资料库入口和公共写入适配，保护旧标签页替换、跨空间相册标题、已提交后刷新失败、后台中止及原件生命周期。复用 M2 表和 v7 备份格式。

## 实测与未验证项

在服务目录执行 `npm.cmd run typecheck`、`npm.cmd test`、`npm.cmd run build` 均通过。构建仍有大分块提示。另跑 `node scripts/<名称>-regression.cjs`，memory-import、memory-metadata、memory-album、memory-usage、memory-storage、portable-workspace、content-relations 七组均通过。

临时 Edge 配置、合成素材、LW_TEST_PORT=5205。用 `node --experimental-websocket scripts/<名称>-browser-smoke.cjs` 验证 memory-m3、memory-storage、memory-lifecycle、portable-workspace、content-relations。覆盖 T07–T12 浏览器可验证部分、v7 合并及替换恢复、跨入口复用、并发和回收。桌面、平板、手机横竖屏为视口模拟。首次全测缺隔离副本测试依赖，已从原基线补齐。后续修正工作空间夹具、日记多标签选择器、Vite 模块实例选择，保留失败日志。证据在 K75 的 artifacts 目录，查看 m3-ui7、m3-suite3、m3-types3、m3-build3、*-r3、*-joint2 日志。

- 单文件上限 25 MiB。刷新后只保留待重选提醒，需重新授权文件。尚未验证真机图库、权限和低存储环境、长时间大批量导入。旧 store 刷新时仍会读取全库原件。
- 旧 Worker 不识别新版字段与关系，沿用保护性暂停，先导出 v7 完整备份。未连生产云端。含独立相册或时间线的工作空间（含回收项）暂时不能整空间删除。
