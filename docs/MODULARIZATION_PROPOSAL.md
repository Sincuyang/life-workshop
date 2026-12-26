# 模块化架构与多版本构建提案

状态：**仅完成架构审查与方案评估，未实施模块化重构、未新增构建变体**。对应任务池 `K20`（待分析/待用户确认）。实施前不得把本文的能力当作已实现。

## 1. 审查事实

| 领域 | 现状证据 | 对模块化的含义 |
|---|---|---|
| 技术栈 | React 18、TypeScript、Vite 8、Zustand、Dexie、React Router 7、Tailwind 3、Capacitor 7 + Android Gradle（[package.json](../package.json)） | 无需换栈；可用构建时模块清单 + Vite 静态入口/动态 chunk + Capacitor/Gradle flavor。 |
| 路由 | `src/App.tsx` 第 1–18 行静态 import 所有页面，直接列出 14 个命名路由；`AppShell.tsx` 固定 `desktopLinks` 与手机导航 | 即使某页没显示，静态 import 仍进 bundle；导航也需要改为由模块注册表生成。 |
| 核心状态 | `src/store.ts` 约 1897 行，混合事件、栏目、人物、图库、主题画布、艺术方案、删除/恢复等动作；还直接 import timeline 与 studio 规则 | **最大耦合点**。仅拆路由不能真正排除这些业务代码；直接大拆状态风险高。 |
| 数据与设置 | `src/db.ts`/`types.ts` 统一 schema、Dexie v10；模块数据多落在通用 tables/settings 键（如 `studio.v1.*`、`axis.art.v1.*`、人物/档案设置） | 不应按版本拆数据库 schema。隐藏模块必须保留其数据与未知设置键。 |
| 备份 / 同步 | `backup.ts` 显式枚举 19 类表/settings；`sync/cloudflare.ts` 有统一 `SYNC_COLLECTIONS`、设置过滤与冲突规则 | 核心数据路径整体共享；变体只决定入口/功能，不能简单裁表、删数据或改变备份格式。 |
| 样式 | `index.css` 全局 Tailwind；`tailwind.config.ts` content 为 `./src/**/*.{ts,tsx}` | 只删 JS import 仍可能把未选模块的 CSS 类打进样式，需按启用模块路径裁剪 content 或改为模块样式。 |
| 构建 | `package.json` 只有单一 `npm run build` / `android:debug`；Vite config 无分包或 variant；Capacitor `webDir: "dist"` | 每次 Android 同步整份单一 dist。Gradle 目前只有一个 applicationId/版本，无 productFlavors/signingConfig。 |
| 权限/缓存 | manifest 目前仅 `INTERNET`；Service Worker 固定缓存名与统一壳 | 权限已经较少；移除网络模块后是否可去 INTERNET 需逐能力验证（外链/助手等）。不同 Web 变体应有不同缓存命名，避免旧 chunk 残留。 |

上述说明当前是“单构建、静态全量入口”。通过隐藏导航冒充多版本只是运行时隐藏，不满足真正移除未选代码/资源的要求。

## 2. 建议的模块边界（目标，不是现状）

以产品能力划分，页面只是入口；模块只暴露清单、路由、导航、设置/动作接口，不能 import 另一个模块页面内部。

| 模块 ID | 能力 | 建议依赖 | 拆分难度 |
|---|---|---|---|
| `core` | 应用壳/主题、DB 与类型、通用设置、备份/导入恢复、恢复默认、模块注册与路由壳、错误处理；**建议必须包含** | — | 底座，不拆 schema |
| `journal` | 日记/日历/心情/照片/记录编辑 | core、library | 中 |
| `timeline` | 横竖时间线、卡片、定位/筛选、重要事件；时间轴艺术入口可先随此模块 | core、library | 中高（store/画布耦合） |
| `insights` | 热力、专注、心情与区间分析 | core、timeline、journal | 低–中，较适合首个叶子试点 |
| `library` | 图库、素材导入、引用保护 | core | 中（store + 设置引用） |
| `materials` | 分类、模板、蓝图、内容库、本地市场 | core | 中 |
| `studio` | 主题画布、素材箱、媒体、蓝图应用、摘要链接 | core、library、materials、timeline | 高（661 行页面 + store 多动作 + 媒体） |
| `spaces` | 人生树、创作空间模板、足迹/相册/星空/关系等空间 | core、studio、library、timeline | 高（共享 Studio 与艺术设置） |
| `timeline-art` | 艺术方案/播放/节点配色等时间轴设计 | core、timeline | 可先留在 timeline，待边界稳定再拆 |
| `assistant` | 手动 AI 提示词/解析/另存 | core、studio（可降级为 core） | 中；先固定接口后可独立 |
| `sync` | Cloudflare 同步配置、增量、冲突、Blob | core；不直接依赖其它 UI 模块 | 中（生产端到端仍待 K11） |
| `download` | PWA 安装指引、APK/更新说明 | core | 低，可作叶子试点 |

依赖为初步建议，需实现前用真实 import/消费者表校准。`backup`、DB schema、核心设置、迁移和恢复不能做成可选插件；这是防止轻量版卸载/恢复时破坏数据的底线。

## 3. 模块注册与运行时

建议采用“**编译时出现哪些模块 + 运行时用户选择显示哪些已编入模块**”两层：

1. 每个模块一个清单，声明 `id`、依赖、入口、路由、导航项（含图标/顺序默认）、设置页贡献、权限、测试与 `dataKeys` 所有权。注册表从清单生成，不把可选模块静态写进 App/AppShell。
2. 构建时只把选中模块及其传递依赖装进生成的静态注册表；Vite/Rollup 通过只存在于选中清单的静态 import 产生 chunk。用标记/清单断言未选入口不存在于 JS/CSS。不能只用 `if` 包住原静态 import，否则仍打进全量包。
3. 运行时用户偏好保存为新增设置键（如 `ui.moduleLayout.v1`）：`enabled/hidden/order/home`，只控制已编入且非必选的模块。恢复默认仅重置布局，不删业务设置。
4. 路由守卫处理隐藏模块旧书签：返回首页/显示“此安装包不含该模块”，不能删记录。隐藏时停止该模块后台任务（例如 sync 定时器）但不删除其数据。
5. 模块未编入时显示“此版本未包含”，不能假装支持在线安装；在线下载插件需签名校验，属于后续独立高风险阶段，本次不提议。

公共接口先以 TypeScript 纯类型/清单和少量注册接口为主，不新建事件总线框架。需要解耦的交互用现有 store actions/React 回调或轻量生命周期（路由、刷新、设置变更），不得跨模块 import 内部实现。

## 4. 多版本构建方案

### 推荐配置

- 模块清单/variant 文件放 `config/`（可由脚本校验）：`full`（全部可用且适合发布的模块）、`lite`（建议 `core + journal + timeline + library`，备份在 core）、`special-*`（仅明确业务模块 + 依赖）、`custom`（CLI 选模块）。
- 统一脚本例如后续新增 `scripts/build-variant.cjs`：解析选择 → 传递依赖闭包 → 校验未知/缺失/循环/核心缺失 → 生成只含选中模块的注册表 → 运行对应测试 → `vite build --outDir artifacts/variants/<name>/dist`（路径待定）→ 检查 bundle/manifest 不含未选模块 → 按配置同步 Android → 输出命名 APK、校验和、配置快照。
- **真正排除：** JS 入口与懒加载 chunk 仅来自选中清单；按模块裁剪 Tailwind content；公共资源仅留核心。Android 后期用 productFlavors 分别指向各自 web 资产；flavor 自己不会自动 tree-shake Web bundle，必须两层配合。
- **权限：** 当前只 INTERNET。默认全部保留到权限实测完成；若 `sync`/外链等所有网络消费者被排除，可再生成移除 INTERNET 的 flavor，但需真机验证，不能假设。
- **缓存：** 变体构建产物记录 build id/启用模块列表，Service Worker 缓存名包含版本/变体或使用构建替换，避免全量/轻量切换时旧入口引用已不存在 chunk。
- **测试：** 模块清单声明最小测试命令；脚本先跑 core 合同/清单依赖测试，再跑每个启用模块的测试。现有 `npm test` 的 Node 规则与浏览器 smoke 可逐步按模块归档；不新建测试框架。额外验证 unselected 标记/string、assets、路由映射、APK 内 Web 资源与 version/flavor。

## 5. 数据兼容、包名与签名

- **数据库/备份格式统一：** 所有版本共用一个 Dexie schema 与备份 v5（或后续统一版本）读写；禁用/未编入只影响 UI/注册，不触发删除或 schema 降级。隐藏模块 settings/作品/Blob 保持原样并可被完整备份导出。
- **未知数据保留：** 轻量版导入完整版备份必须保留未知模块设置/数据，不得清洗；重新装完整版仍可读取。跨版本规则：full ↔ lite 同包升级/覆盖无需迁移；特殊/自定义需保证公共 schema 和设置键兼容；新版本若需破坏性迁移必须整体版本门槛，不由模块单独迁移。
- **同步：** 同步协议仍是共享核心；模块关闭只取消其入口/后台触发，不删除已同步记录。轻量版若可配置同步，应只同步核心共享表或按已支持数据保留隐藏模块，不“清掉未启用”；具体过滤规则须在实施前单独立 ADR 与兼容测试。
- **推荐默认策略 A（无缝升级）：** 所有官方 variants 共用 `applicationId=com.sincuyang.lifeworkshop` + 同一个稳定正式签名证书。用户直接安装其它 variant 覆盖即可保留 IndexedDB；不可同时并装 full/lite。当前 v0.4.0 是 Android Debug 证书；在宣布正式变体前必须决定迁移到稳定正式签名（旧 debug 用户需要备份后卸载重装，不能覆盖升级）。
- **策略 B（独立并装）：** 给专项/自定义版固定不同 applicationId 后缀和独立显示名/签名。数据沙盒隔离，不能直接互相升级或共享 IndexedDB；换版需在旧版导出完整备份、到新版导入（先验证跨版本导入）。必须保持每个产品线 applicationId/签名长期不变，不可每个构建随机后缀。
- **版本号：** 同一 applicationId 的所有构建共用递增 versionCode，避免降级安装与升级覆盖判定错乱；APK 文件名/variant 信息可另记。无论 A/B，不得修改现有数据的备份格式来强迫迁移。

## 6. 渐进实施阶段、成本与风险

成本为粗略工程估算，未实施前不承诺工期。

| 阶段 | 范围 | 成本/风险 | 前置门 |
|---|---|---|---|
| P0 审查/合同（本次） | 本提案、依赖清单、公共接口与模块 ID；不改业务 | 已完成文档，风险无 | 用户确认以下决策 |
| P1 低风险底座 | `config/modules` 清单 schema、依赖校验 CLI、variant dry-run/build-report、模块测试映射、构建产物排除检查；仍不影响现有单包 | 1–2 天，低风险 | 需把 manifest 加进管理状态；不移动 store/pages |
| P2 首个纵向切片 | 选 `download`/`insights` 等低耦合叶子定义接口、懒加载入口、导航贡献、构建排除真实 smoke；保留 full 行为 | 3–5 天，中风险 | 公共注册表/路由接口冻结；未选 bundle 断言 |
| P3 核心解耦 | 在 store facade 下按 domain 拆 actions/settings/ownership，拆 AppShell 导航与路由，模块测试；逐模块迁移 | 8–15+ 天，高 | 每步完整数据/回归，单独确认；禁止一次大拆 |
| P4 运行时布局 | built-in 模块启用/隐藏、首页/导航顺序、恢复默认、防删数据；模块设置页治理 | 3–6 天，中 | P3 registry 稳定，新增设置键备份/同步兼容 |
| P5 Android 多变体 | 生成各 variant dist、flavor/独立包名可选、签名/versionCode、缓存隔离、APK 验收 | 2–5 天 + 签名/真机，中高 | 用户确认包名/签名策略与密钥管理 |

高风险区：`store.ts`（1897 行）、DB/迁移、备份/恢复、同步协议、全局 CSS、Android 签名/appId、PWA 缓存。不得在 P1/P2 顺带重构这些。P3 每一模块单独分支/测试/提交。

## 7. 需要用户确认的最少决策

1. **是否批准从 P1（清单/依赖校验/构建报告，不改行为）开始**，再以 P2 一个叶子模块做真实轻量包试点？不建议直接大拆 store。
2. **轻量版首发包含哪些模块？** 建议核心记录：`core + journal + timeline + library`；是否保留 `insights`、`sync`、`download` 请确认。
3. **包名与签名策略：** 推荐 A 同包名同正式签名支持无缝覆盖；若需要与完整版并装，采用 B 给每个独立变体固定 appId 后缀并走备份导入。当前 debug 签名不能直接过渡到正式签名覆盖安装。
4. 运行时“隐藏已有模块/自定义首页和导航”是否列入首个交付，还是先完成真实多版本构建再做？建议先 P1–P3，再 P4。

用户确认前：不移动现有业务文件、不改 DB/备份/同步、不生成或发布假变体 APK、不改变现有包名/签名或应用商店配置。

## 8. 与多 Agent 项目状态的衔接

本提案进入任务池 `K20`（pending_analysis，推荐 GPT；核心 store/数据安全取舍需用户确认），并在 [project-state.json](project-state.json) 登记模块边界/依赖的**待确认项**；实施后各模块 ID 与公共接口再作为正式模块条目并入，不由 Agent 凭文件名猜测已实现。并行开发按模块拥有路径/接口，跨模块变更需接口任务与集成人；同一 store/db/schema 等高风险核心文件保持串行，用现有 worktree/lock/event/merge 流程。本文不宣称变体构建已存在。
