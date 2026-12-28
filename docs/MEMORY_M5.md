# M5 · 临时展示与自动回忆

2026-12-28 · IN_PROGRESS，隔离联验通过，待人工体验。M4、K81 和 K85 已由用户验收。未合入主区，未提交、推送或部署。

## 怎样体验

1. 打开 [展示模式](http://127.0.0.1:5205/timeline?mode=showcase&pick=1)，点「自动回忆」。选内容中清空初始选择，混选相册、时间线、事件、照片或视频。点「核对影像」可查来源或从所有路径排除。选择「预览」先手动看，再开始播放，或直接点「播放」。
2. 同一张影像可以出现在两件经历中。按周拼贴时同一帧只留一份，单张模式在本次范围内去重。五种布局共用同一进度。切换分组尽量保留当前事件和照片，倒序按旧规则从头开始。无日期影像需明确开启尾组，老照片及无日期影像使用单卡片。
3. 打开 [记忆时间线](http://127.0.0.1:5205/timeline?memory=1)，在当前筛选范围点「回忆」，或从事件详情点「从这里回忆」。不隐式展开绑定相册。手动拖动底轴或绳墙后可从浏览位置开始；未手动定位时沿用原首幕。
4. 历史播放排除未来和失效内容。来源失效时暂停并重新核对，新加入的成员不自动插入。艺术轴正式空态不显示演示，未来节点仍可在设计时选用。退出不写原件、事件、展示方案或编辑器相机。

## 现场与增量

- 5205 的服务目录为 K92 的 `artifacts/m5`，从此目录运行 `npm.cmd run dev -- --host 127.0.0.1 --port 5205 --strictPort`。同端口与此前 M3/M4 使用同一浏览器来源，建议临时浏览器配置体验。只有一个版本可占用 5205。
- K79 的 `artifacts/m4` 留作 M4 加两项修复的回退版，K81 VerticalTimeline 与 K85 EventInspector 和 5221 验收文件摘要一致。旧差异证据为 K79 的 `artifacts/accepted-m4-1798413334634`。需要回退时只切服务目录，不清库、不改工作树。
- K92 基线 5aef9b9，单独检出不含未提交依赖。先使用上述 M4，叠加 K80 选择会话、K83 矩阵、K84 选择面板和 K87 组内翻页。K89 负责真实浏览器交互，K90 负责艺术轴，K91 负责跨帧定位。K92 接入 TimelineCanvas、LineReplay、sessionMedia 和独立线测试。
- K92 的 `artifacts/m5-sources.json` 与 `source-snapshots` 记录外部来源。六个衔接文件仅改隔离候选，未写回其他所有者的树。增量保存在 `artifacts/m5-integration.patch`，包含 MemoryPlayer、MemoryPicker、memoryPicker.css、sessionSource、MemoryLineWorkspace 和 MemoryTimeline，正反向检查通过。后续集成要保留这些适配。TimelineCanvas 以 M4 实际文件为底稿，`artifacts/tc-baseline` 可供核对。核实主区是否已有 K83/K87 等成果后再处理差异，禁止整树覆盖。

## 证据与限制

- 候选类型、完整 npm test、构建及 context check 通过。运行 node scripts 下的 memory-session、memory-picker、memory-line-playback、playback-continuity、art-playback、memory-playback-matrix 各 regression.cjs 及 timeline-contracts.cjs。矩阵覆盖五布局、六个原单位和两个方向，共 60 组合、170 次静态渲染。单张另验。日志在 K92 的 `artifacts/*-m5-full.log` 和 `*-m5verified.log`。
- LW_TEST_PORT=5205，以 node --experimental-websocket 运行 memory-m5、memory-picker、showcase-playback、memory-playback 和 memory-m4 对应 browser-smoke.cjs。Edge 合成数据，M5 9/9，见 `artifacts/m5/artifacts/test-results/1798414514744-memory-m5/report.json`。旧艺术轴时钟、周拼贴、五布局、手势和 M4 均通过。K90 另有普通轴与自由画布隐私证据 `artifacts/art-privacy-1798414140846/run-DFwOcO/result.json`。
- 初次直达选片被父弹窗挡住，已调整挂载顺序。绳墙曾把默认几何中心当作用户指定位置，现只在手动浏览后接续。独立线名称重验后丢失已修复并加标题断言。保留初次失败证据。
- 未测实体设备、生产云或大库长期运行。仍有构建大分块警告。沿用原 store 的全库 URL，只有补取媒体的临时 URL 由会话释放。无数据库、同步、备份格式变动。M6 未启动。
