# 当前交接 · 2026-12-26 · DeepSeek 开发中

入口 [AGENTS](../AGENTS.md)。完整模型交接与逐任务记录见 [HANDOFF](HANDOFF.md)，问题见 [KNOWN_ISSUES](KNOWN_ISSUES.md)。本页保留当前接手所需摘要；历史沉入 [CHANGELOG](CHANGELOG.md)。

## 基线与责任

- **当前负责模型：** DeepSeek，临时接管；GPT 因额度耗尽中断，最后完整任务卡/验收清单/未落盘内容仍未知。用户要求后续不直接改 `main`、每个独立任务单独验证/提交/推送。
- **分支：** `dev/deepseek`，跟踪 `origin/dev/deepseek`。GPT 交接快照 `1d4c440b4284a1a6eef627881b9d5adf9bff633a`（父 `4d259b8`）同时已快进推至 `origin/main`；DeepSeek 文档 `a43be4d`、编号小修 `11b7e9e`、K11 修复 `23822a7`、K02 修复在其后。精确 HEAD 用 `git log -1 --format='%H %s' dev/deepseek` 核对；`main` 仍停在交接快照，不要 force push。
- **远程权限：** 已有公开仓库 `Sincuyang/life-workshop`，账号 `Sincuyang` 具备 admin/push；未新建私有仓库或改变可见性。所有交接/修复提交已实推。
- **接管现场：** GPT 留下 34 个修改 + 37 个未跟踪文件；DeepSeek 补 `.gitignore` 后保存 72 文件快照并保留 GPT 原工作，无回滚/删除。发现 0 字节旧 `.git/index.lock`（20:36:12），确认无 Git 进程后移到 `.git/index.lock.interrupted-20261226-203612.bak`，提交推送正常。旧文档落后于最后代码到 21:05，已纠正。
- **开发进展：** K11 与 K02 均已实现客户端修复、补自动回归、回写文档；两者仍待真实浏览器/Worker 端到端复验，未关闭、未部署。K11 见 [D06](DECISIONS.md)、K02 见 [D07](DECISIONS.md)。

## 最近验证（DeepSeek，Node v20.19.0 / npm 10.8.2）

| 检查 | 结果 |
|---|---|
| `npm test` | 退出 0。第一段原逻辑回归（日期/缩放/日历/模板/蓝图/人生树/艺术/助手等）及 K11 mock Worker 预检通过；第二段新增 `restore-regression.cjs` 通过：`Backup merge settings, reference remapping and replace regression passed`。K02 修复前同一回归失败于“merge 必须把人物设置复制到新栏目键”。 |
| `node scripts/timeline-contracts.cjs` | 接管基线退出 0：288 组屏幕坐标 SVG 连线用例；未改主轴。 |
| `npm run typecheck` | K02 后退出 0，无类型错误。 |
| `npm run build -- --outDir artifacts/context/k02-build` | 退出 0，1833 模块；主 JS 1,158.62 kB（gzip 363.53 kB）、CSS 108.44 kB（gzip 22.91 kB）；仅有 >500 kB 警告，未改分包/未刷新 `dist/`。 |
| `node scripts/context.cjs check` | 退出 0：`21 files, local links, 7 skills, 14 named routes and schema markers OK`。 |
| `node scripts/context.cjs audit` | 退出 0：`files: 199, lines: 22901, src: 122, staticReach: 122, review: [], possibleStaleHooks: ['data-tick']`；提示对应 K01，不替代业务证明。 |
| 标准 `node --experimental-websocket scripts/studio-smoke.cjs` | K11 后首次失败于合成 WebM `readyState>=1` 超时，第二次退出 0，包含新增 `Studio payload limit guard passed` 与 `Studio smoke passed`（测试标题 500 万字符被拒、提示、输入回退旧值、IndexedDB 行长度未变）。 |
| 扩展 `node --experimental-websocket scripts/studio-smoke.cjs spaces` | K11 后间歇失败于 `Page.captureScreenshot` 超时与人生树拖动断言，一次诊断重跑 `Creative checks passed`；K09 未关闭。 |

- **K11 证据范围：** `scripts/regression.cjs` 的 mock Worker 按真实上限拒绝；旧实现抛 `invalid_changes`，新实现预检报明确错误且不上传、不推进基线。标准浏览器脚本验证正常数据增长到超限被拒且本机行未变。旧超限逐步精简只测 helper 边界，其他 settings 写入者未逐个加保存前防护，但同步预检可拦截。真实 Worker/设备端到端待验。
- **K02 证据范围：** `scripts/restore-regression.cjs` 用内存表替身调用真实 `restoreBackup`：merge 后现有工作空间/栏目/画布/人物/档案/市场设置保持；新栏目 `studio.v1.*`、`axis.art.v1.*`、`people:*`、`profile:*` 复制；卡片事件/人物/素材/文件引用、事件 `personId`/`studioId`、艺术方案照片/节点/override 键和素材重映射；失效引用不保留旧 ID；市场安装用新 ID且分类/模板/图标指向副本、收藏去重；现有生日不覆盖、缺失时复制、设备偏好不导入、孤儿设置不落库、replace 原行为保持。**尚未**在真实浏览器 IndexedDB/Blob 通过备份页执行导出→merge→打开作品；这是未关闭原因。
- **K09 最新观察：** 标准模式首次失败于合成 WebM 元数据等待；扩展模式有 75 秒 `Page.captureScreenshot` 超时与树拖动 `Math.abs(pos.x-moved.x)>60` 失败，重跑可过。失败/重跑日志在忽略目录 `artifacts/context/*smoke*.log`，工件 `artifacts/visual/*-failed-run1` 等；根因未知，不能靠重试/删断言关闭。旧 Vite PID 24284 核对后停止；DeepSeek 启动了新测试用 Vite（检查时 PID 28012，仍在运行的后台任务），最终交付前应停止或交接。
- **未运行：** Android/Gradle/APK、真机触控/安全区、PWA 离线升级、生产 Cloudflare Worker/同步部署、真实备份文件浏览器导入、真实用户库或旧 PowerShell UI 全量回归、自动像素差分。现有 `dist/` 早于最后源码，不能当已验证发布。

## 有效实现范围（代表路径，不等于全矩阵）

- **主题画布：** 12 类主题入口；时间轴/自定义轴/自由画布、预设/空白、顺序/刻度、媒体与短 WebM、手绘、图层、多选/组合/复制、连线、裁剪/旋转/透明度/锁定/背景、刷新、触屏缩放、宽度适配、蓝图副本、横竖回跳及单条同步负载上限保护。标准脚本覆盖代表路径，未穷举全部模板/字段/颜色分支。
- **人生树与其他空间：** 14 类树模板逻辑几何；UI 可创建、点枝生长、自由/自动塑形、引用更新、非破坏移除；多个空间入口可进入；时间轴艺术有 13 主题、两套保存、控制点、播放及移动宽度。`spaces` 曾在隔离合成浏览器通过，稳定性受 K09 限制；K16–K19 等静态缺陷未修。
- **备份与恢复：** 完整备份校验/导出、replace 整库恢复及本次扩展的 merge 设置/引用/安装历史副本（K02、D07）。K11 上限属于同步负载，不是完整备份大小上限；备份仍可能包含私人媒体。
- **前序能力：** 时间线、日历、洞察、素材/模板、内容库、Cloudflare 同步、PWA/下载中心；历史实现存在，逻辑回归覆盖部分，非全链路验收。

## 下一步优先级

1. **K12/K13/K14 数据关系类：** K12 复制带 `studioId` 摘要出现多入口与无法从面板解除；K13 图库删除仍被画布/艺术方案引用的素材导致断链；K14 双端同步时 Studio 旧快照覆盖风险需先复现。逐项先写失败用例、独立提交。
2. **K16–K19 局部正确性：** 非节点树父级、动态配色下节点颜色控件无效、自由塑形复制手动坐标重叠、拖装饰物误切自由塑形；改动小但需对应隔离/回归。
3. **测试可靠性 K09/K10：** K09 多阶段间歇失败需阶段计时/条件等待/可诊断错误，不能无条件重试；K10 直接运行 `creative-checks.cjs` 空跑返回 0，应对 CLI 防误用。
4. **K11/K02 端到端复验：** 真实浏览器 IndexedDB/Blob 的备份合并、真实 Worker 部署验证，不把 D06/D07 升级为未经授权的架构改造。
5. 复杂 UI、时间轴交互、移动端整体体验、架构分包留给 GPT；不先做美化或架构重写。
