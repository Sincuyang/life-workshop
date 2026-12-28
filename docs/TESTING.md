# LifeWorkshop 测试与质量验收规范

> 权威版本：2026-12-27。所有 AI Agent、人工开发者和 CI 使用同一规范；任务卡可追加更严格约束，不能自行降低本标准。模块历史验证明细保存在文末附录，若与新规范或当前源码冲突，以当前源码和本规范为准。状态结论见 [CURRENT_STATE.md](CURRENT_STATE.md)，未解决问题见 [KNOWN_ISSUES.md](KNOWN_ISSUES.md)。

## 1. 项目目录职责划分

当前仓库不是按 `tests/` 独立建包的项目，而是 `scripts/` 同时承载业务工具、逻辑回归和隔离浏览器冒烟。保留现状，不为了目录美观搬迁既有脚本。

| 区域 | 当前实际路径/内容 | 定位与修改规则 |
|---|---|---|
| 正式业务源码 | `src/`：`pages` 页面、`components` 共享组件/UI、`features` 领域视图与 hook、`lib` 纯逻辑、`modules` 路由注册、`store.ts` Zustand、`db.ts` Dexie、`types.ts` 类型 | 仅在任务授权范围内修改；不能用测试修复名义改业务。数据模型、同步、备份、发布配置变更须高风险任务授权。 |
| 可运行交付配置 | `package.json`、`package-lock.json`、`vite.config.ts`、`tsconfig*.json`、`index.html`、`capacitor.config.ts`、`android/`、`cloudflare-sync/` | 构建与发布关键入口，仅测试工程任务可增脚本；不擅自换包管理器、不升级/新增依赖、不改 Worker/D1/Android 产品。 |
| 自动化测试代码 | `scripts/*-regression.cjs`（纯逻辑/模拟集成）、`scripts/*-browser-smoke.cjs`（隔离浏览器）、旧 `*.ps1` 冒烟、`scripts/regression.cjs`、`restore-regression.cjs` 等 | 测试 Bug 可改对应测试；修改前确认断言语义仍代表产品要求，禁止删关键断言、无条件重试或降低标准。 |
| 测试夹具和受控数据 | `scripts/fixtures/`；浏览器 profile 内运行时生成的合成 PNG、IndexedDB、合成 v10 数据 | 只放公开/合成/许可清晰、体积小且有出处校验的夹具；不放真实照片、私人导出、token 或用户数据库。 |
| Mock/测试辅助工具 | `scripts/run-verified-check.cjs`、`explore-media-fixture-check.cjs`、各烟雾脚本内的内存表/mock Worker/临时 Edge/CDP helper、`scripts/context.cjs`、`project-state.cjs` | 按任务维护，保持无新框架依赖；mock 只证明被建模路径，不能冒充真实 Worker/设备验证。 |
| 报告、截图、日志与缓存 | `artifacts/test-results/`、`artifacts/visual/`、`artifacts/context/`、`dist/`、`*.tsbuildinfo`、浏览器系统临时目录 `lw-*` | 全部是生成产物；`.gitignore` 已忽略 `artifacts/`、`dist/`、`*.tsbuildinfo`、`coverage/`、`test-results/`、`*.log`。不得把报告、截图、日志提交为源码；不自动删除别人留下的临时目录或产物。 |
| 工程规范与状态 | `AGENTS.md`、`docs/`、`docs/project-state.json`、`.agents/` | 由任务授权与集成人维护；行为/数据/测试变化要如实更新状态，不以文档代替运行证据。 |
| CI/CD 配置 | `.github/workflows/` | 本次新增唯一的 `ci.yml`；修改 CI 需工程任务授权，不在产品 Bug 修复里顺手改。权限默认 `contents: read`，不放密钥。 |
| 依赖和工具工作树 | `node_modules/`、`.worktrees/`、`.git/` | 不作为源码编辑；仅包管理/集成流程使用。`.worktrees` 是共享任务池隔离工作树，不等于测试临时目录。 |

### 并行交付的三级验证

按[主控调度](MULTI_AGENT.md)和[看板](TASK_BOARD.md)分工。下列三级是验证顺序，各级仍按本手册的 Level 1–3 选择实际测试范围。

1. **子任务独立验证**。写入者在自己的基线执行模块测试、必要的类型检查与真实交互，记录命令、退出码、目标版本、测试数据、环境、失败及未测项。主控核查产物。纯文档用链接、规则一致性和相关流程演练验证。
2. **主控集成验证**。对照各树起点、未提交差异及已验收版本，在隔离候选中检查重叠文件、契约、结构、重复实现、跨模块行为与用户原改动。冲突区域按唯一写入者串行处理。候选联验未改变正式集成状态。
3. **联合回归**。主控对最终组合按影响面运行跨模块场景。数据库、核心架构、数据生命周期和发布必须按 Level 3 跑完整必要回归。正式合入后对真实集成版本复核。只复用同版本、同路径、同配置且证据有效的测试，基线或接口变化要补跑受影响项。不得删用例、跳过失败场景或降低断言强度。

报告分别列出代码已写、独立测试、集成目标与状态、联合回归、最终验收。注明脚本原件或兼容副本、浏览器模拟或真机、模拟服务或真实环境。对新增规则页，除 `node scripts/context.cjs check` 外另查新页的出站链接、主入口索引、状态映射、只读 plan 与前后 Git/共享状态差异。该命令检查固定清单和跟踪镜像，不能单独证明新页内部及运行池一致。

**AI 默认边界：** 只修改任务卡允许的文件；测试代码与业务代码分开审查；发现跨层问题记录并交还，不能把业务断言改成通过、不能删除失败测试、不能直接编辑共享状态绕过认领。并行写任务使用各自工作树并保留所有未提交工作。

## 2. 测试分类

| 类型 | 目的/适用场景 | 当前项目实现与执行方式 |
|---|---|---|
| 单元测试 Unit | 纯函数、解析/校验、坐标/排序/方案规则；快速定位逻辑错误 | 自写 Node CJS + TypeScript 转译，无 Vitest/Jest。`scripts/explore-regression.cjs`、`explore-persistence-regression.cjs` 等是纯逻辑；`npm test` 是逻辑回归组合，不等于全部纯单元。 |
| 组件测试 Component | 单独渲染共享 UI 组件、props/事件/无障碍 | **未建立组件测试框架**。当前只有脚本内 React 静态渲染检查（如 `timeline-contracts.cjs`），不能替代 DOM 交互；UI 用真实浏览器验证。 |
| 集成测试 Integration | 多模块/真实 store、Dexie、备份映射、状态机、mock 服务边界 | `restore-regression.cjs` 用内存表驱动真实恢复逻辑；`browser-explore-persistence-smoke.cjs` 在临时 profile 中操作真实应用、IndexedDB、store 与 UI；同步的模拟端点仍只是模拟。 |
| 端到端测试 E2E | 用最终构建/运行环境走真实用户关键旅程，跨页面、刷新、离线/服务 | **没有独立、覆盖全站流程的 E2E 套件**。现有浏览器脚本是真实应用集成冒烟，包含若干 E2E 特征，但多数打开 Vite 开发服务、只跑模块子集，不能宣称完整 E2E。 |
| 浏览器冒烟 Browser Smoke | UI、布局、触控、暗色、真实浏览器 API、持久化；捕获运行时异常与截图 | 现有 `scripts/*-browser-smoke.cjs` 用 Node 原生 WebSocket + CDP，调用 Windows Edge。`*.ps1` 是旧 PowerShell/CDP 脚本。需要 Vite 127.0.0.1:5173；均用临时用户目录。Playwright 未安装。 |
| 构建验证 Build | 类型错误、打包、产物存在与可交付 | `npm run typecheck`、`npm run build`。CI 打包后上传 `dist`。当前无 bundle-size 门禁，仅 Vite 大 chunk 提示。 |
| 静态/文档验证 | 文档链接、任务引用、schema、模块注册 | `node scripts/context.cjs check`；`audit` 只辅助扫描。没有 ESLint、Prettier 门禁或 TypeScript 之外的 lint。 |

## 3. 测试数据管理

- **生产与测试严格隔离。** 浏览器脚本只能启动自己的临时 Edge profile（`fs.mkdtempSync(os.tmpdir(), "lw-…")`）、随机调试端口和该 profile 内的 IndexedDB；不连接用户常规浏览器配置、不读写真实资料库、不向生产 Worker/D1 发请求、不导出真实备份。Node 纯回归使用内存对象/临时根目录/模拟网络；需要文件时仅写 `artifacts/` 或 `os.tmpdir()`。禁止用真实用户库做迁移/导入/删除试验。
- **生成、清理、重置。** 每个脚本负责自己的临时 profile，在正常成功/捕获失败的 `finally` 清理自己创建的目录；会话被强制终止可能留下 `lw-*`，不能假定全部自动清除，也不能清理别人/此前异常留下的目录。下次测试必须新 profile，不从旧失败 profile 继承状态。需要新库时通过全新临时目录/IndexedDB 名称或新 profile；不得对日常数据库调用 `clear()`。服务器重启不替代浏览器存储清理。
- **Mock 与真实。** 内存 Dexie/表替身、合成备份、模拟 Worker、当日日期的显式输入、CDP 坐标/触控模拟都是测试替身；日志必须注记验证层级。实际 IndexedDB/blob/store/React 路径由临时 Edge 集成脚本覆盖；实际云 Worker、两设备网络、Android 真机没有自动证据，不得冒充。
- **媒体夹具。** `scripts/fixtures/README.md` 记录出处和校验。`explore-test-video-valid.webm` 为 CC0 MDN 样例，554,058字节/SHA-256，独立 Edge 验证可解码可出帧；`explore-test-video-corrupt.webm` 是9字节故意无效数据，只证明解码失败占位。不得用损坏夹具通过冒充正常视频成功路径。运行时生成的 Canvas PNG/坏图片只存在于临时 profile。大文件、私人图片、用户备份不得作为公共 fixture 提交。
- **生命周期。** 临时图片/视频文件、JSON 报告、日志、截图保留到调试/CI 上传所需期限（CI artifacts 默认14天）；被忽略的产物不以 Git 跟踪。固定 fixture 仅在需要长期回归且许可/校验可追溯时保留在 `scripts/fixtures/`。

## 4. 测试环境管理

- **端口隔离。** 以 `scripts/run-verified-check.cjs` 的 browserTarget 和[并行手册](PARALLEL_DEVELOPMENT.md)为准。主区默认 5173，非托管可指定 LW_TEST_PORT。托管任务绑定分配端口，runner 遇占用即停止。独立脚本需核实目标树、服务和端口，不能误测主区。不同 origin 不共享 IndexedDB。
- **本地开发。** 先 `node -v`、`npm -v`、`npm ls --depth=0`。当前实际本机：Windows、Node v20.19.0、npm10.8.2、Edge `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`；README 建议更新版 Node22.x，但本次 CI 固定到本地实际验证的 Node20.19.0。正常启动 `npm run dev`，既有验证记录见下。不要打断用户或其他任务运行中的服务。
- **自动启动。** `scripts/run-verified-check.cjs <browser-check>` 对浏览器/媒体类检查先探测目标端口。仅非托管且已是返回 LifeWorkshop HTML 的现有 app server，则复用且**不关闭用户的服务器**，报告 `server.mode=reused-existing-app-server`；若端口空闲，以当前 Node 直接启动 `node_modules/vite/bin/vite.js --host 127.0.0.1 --port <目标端口> --strictPort`，日志写本次报告目录的 `vite.log`，最多等60秒，自身创建的子进程在 finally 关闭，报告 `spawned-managed-vite`。若端口被其他服务占用，停止并归 D 环境；不能杀未知进程。
- **验证现状。** 本次本地已实测“复用现有 app server”路径（Explore 持久化浏览器 exit0，报告记录 reused）。空闲端口自启动/关闭分支因5173被用户现成服务占用未在本机单独实测；它是 CI windows runner 的预期路径，远程尚未触发，不能报告为已经云端验证。
- **端口检查。** PowerShell：`Get-NetTCPConnection -State Listen -LocalPort 5173`；Node runner 用 TCP connect + HTTP 内容识别。不要用 `taskkill /IM node.exe` 或强杀所有 Edge。只清理自己拥有的 PID，未知占用先查进程命令行。
- **环境变量/密钥。** 正常纯回归与浏览器使用合成数据，不需要 API key、Cloudflare token、D1 凭据。脚本可能有 `EDGE_PATH` 等显式浏览器配置，可读取当前实现；凭据只走原有本地/CI secret，绝不写入仓库、日志或截图。CI 设 `CI=true`、`TZ=Asia/Shanghai`、固定 Node；没有 `.env` 注入，没有自动读取本机 `.dev.vars`。真实同步/Worker 测试须另立任务并使用隔离配置/模拟端。
- **浏览器依赖。** 当前不用 Playwright，`npm ci` 不下载浏览器。CI 在 `windows-latest` 使用系统 Edge；本地必须预装 Edge。无 Edge 或 WebSocket 支持属 D 环境，应明确失败而非跳过成通过。

## 5. 测试命令规范

以下命令在唯一仓库根 `life-workshop` 执行；本次工程审查实际运行并保存 `artifacts/test-results/` 报告的结果列于后。命令均为现有工具/本次新增的无依赖 runner，没有 Vitest/Playwright/ESLint 包。

| 用途 | 实际命令 | 说明/本次实测 |
|---|---|---|
| 逻辑/模拟回归完整现有套件 | `npm test` 或 `npm run test:report` | `test:report` 运行相同命令并落报告。检查纯函数、内存模拟恢复、任务池、模块表、Explore 模型/持久规则等12脚本；**不等于所有浏览器/真机**。 |
| 指定模块纯回归 | `node scripts/explore-regression.cjs`；`node scripts/explore-persistence-regression.cjs`；`npm run test:explore` | runner 依次跑后两者并写报告；适合改 Explore 纯模型时快速迭代。其他模块可按附录对应脚本直接运行，但其本次未重跑不要写成新通过。 |
| 指定浏览器集成冒烟 | `npm run test:browser:explore` | = runner `browser-explore-persistence`；自动复用/启动Vite、临时Edge、桌面/390/320/820/844及合成v10迁移。 |
| Explore 暗色/媒体/移动诊断 | `npm run test:browser:explore:polish` | 当前 exit1；为已知产品CSS回归，不加入必需CI门禁。仍必须如实保留日志与失败截图。 |
| 媒体夹具独立分类 | `npm run test:fixture` | 当前 Edge 验证有效视频、损坏容器、中断传输；exit0。 |
| Node/PowerShell 旧浏览器脚本 | 需先启动Vite；示例 `node --experimental-websocket scripts/studio-smoke.cjs`、`.\scripts\fixed-cards-smoke.ps1 -Url http://127.0.0.1:5173/timeline -CaptureArtifacts` | 现存脚本多依赖旧定位器/K01、K09；本次未逐一执行，不得仅因文件存在认定全部通过。建议新脚本用统一 runner/完整日志。 |
| TypeScript 严格检查 | `npm run typecheck` 或 `npm run test:types` | `tsc -b --pretty false`；exit0。 |
| ESLint | 无命令 | 仓库未装 eslint、无配置；不要写假 `npm run lint`。 |
| 正式构建 | `npm run build` 或 `npm run test:build` | 实际 `tsc -b && vite build`，输出 `dist/`；exit0，仅既有大chunk提示。 |
| 文档/索引检查 | `node scripts/context.cjs check` 或 `npm run test:context` | exit0；检查schema、路径、链接/路由，不证明业务正确。`audit` 仅辅助人工。 |
| 完整统一报告 | `node scripts/run-verified-check.cjs <id>` | ids：`typecheck`、`test`、`context`、`explore`、`build`、`media-fixture`、`browser-explore-persistence`、`browser-explore-polish`。每项写唯一报告；CI调用这些。 |
| E2E 完整流程 | **尚无独立命令** | 现有真实浏览器模块冒烟不得包装成所有产品 E2E。 |
| 冒烟 PowerShell 历史入口 | 旧 `smoke.ps1` 等见附录 | 保留现状不删除；不属于当前统一 runner 的已验证门禁。 |

K40 审查时实测摘要（历史）：runner `typecheck` exit0、`context` exit0、`test` exit0（一键回归12脚本）、`build` exit0、`media-fixture` exit0、`browser-explore-persistence` exit0（49673ms）；当时 `browser-explore-polish` exit1（桌面通过，移动创建按钮实测44px低于既有48px断言，真实A类产品回归）。`npm run test:types/test:report/test:context/test:build/...` 是同一 runner 的薄别名，不改变标准。npm ci 仅在 CI 配置中，本地已有匹配 node_modules 未重建；远程安装尚未验证。

**K38.1-R1 修复后记录（当时历史）：** 仅在 `explore.css` 粗指针作用域恢复 `.explore-page .explore-hero-actions [data-ui-button]` 的 `min-height:48px`。未改 runner、CI、断言或数据层。当时 runner 报告 `browser-explore-polish` exit1，失败点从手机44px变为1024×768横屏布局假设；桌面/390手机/768平板组通过，390/320/820浅暗主按钮均48px、文本中心偏移0；1024实际两栏主内容+282px档案，测试误要求单列下移，B类。

**K41.1 断言校准后记录：** 独立浏览器测量确认1024触摸横屏保留两栏合理：内容区952px，主列644px + 26px间隙 + 282px sticky档案；主列/档案scrollWidth均等于clientWidth，页面rootScroll/docW/innerWidth=1024，无横向溢出；4个详情操作44px且elementFromPoint命中。768与820保持单列，主/档案724/776px等宽、档案在下方19px。测试只把统一单列断言拆成768单列与1024两栏各自规则，并补320×568真实覆盖；未改产品CSS、runner、CI或触控门槛。最终 `browser-explore-polish` **exit0**，桌面1440、390、320、768、1024及暗色/创建/编辑/选择器/Sheet/触控/无溢出通过，原失败报告与日志仍在。

## 6. 测试失败分类与诊断

**总原则：先复现和归类，再决定修改对象。测试失败不是修改业务代码的许可证；新断言失败也不是降低断言的许可证。** 保留原始完整 stdout/stderr、退出码、阶段、截图。一次性重跑可用于判断间歇性，但必须记录前后结果，禁止以“重跑绿”关闭问题或加无限重试。

| 类别 | 典型原因/辨别证据 | 诊断步骤与责任 | 处理原则 |
|---|---|---|---|
| **A 产品 Bug** | 已确认契约正确，业务数据/状态/布局/交互真实错误；稳定复现于实际应用；如暗色 CSS级联把48px按钮降到44px | 对照需求/源码/既有测试；在隔离 profile 重现；查看失败截图、DOM尺寸/计算样式、持久化行；缩小到业务文件。业务负责人修，测试只加回归 | 不得改断言迁就；需要授权业务文件；记录影响范围与回归。已知 K38.1 手机按钮即A类。 |
| **B 测试 Bug** | 错选择器、把可选去重项当必须、React状态未提交就读取、DOM对象不可序列化、mock与真实行为不一致、断言逻辑错 | 看原始异常堆栈与阶段；核对真实DOM/数据；判断期望是否符合产品要求；最小修脚本并局部复跑。测试维护者负责 | 不降低验收标准。修正测试假设/时序（等 aria-pressed、等 onerror）、不隐藏产品问题。历史 R1/R2/R3/R8/R9/R10 中多数属B。 |
| **C 测试数据问题** | 缺fixture、坏字节、无效媒体、生成失败静默假文件、状态被旧profile污染、初始化/清理失败 | 校验文件长度/hash/MIME；独立播放/解码探针；新profile复现；检查创建/清理日志。测试/夹具维护者负责 | 不把坏数据当产品失败或通过；使用有出处确定夹具；失败时保留错误不能吞掉。历史 synthetic WebM 属C。 |
| **D 测试环境问题** | Vite未起/端口占用、Edge路径/启动/CDP超时、Node版本/依赖缺失、权限/磁盘/网络、临时资源受限 | 检查server PID/端口与日志、Node/npm版本、锁文件、Edge、剩余磁盘、CDP错误；新profile确认。CI/环境维护者负责 | 不加无限重试；修复环境或明确标记未验证。K09截图/CDP间歇仍是D类风险，不能掩盖A/B/C。 |

诊断顺序建议：①保存原始日志/退出码/截图，不先改代码；②看失败阶段与分类前缀；③判断是环境可达还是逻辑断言；④在最小隔离范围重跑；⑤同一操作序列只做有目的的一项修复并局部验证；⑥记录根因、影响文件、是否阻断验收。责任范围：业务Bug由获授权修改业务代码的Agent；测试/夹具由测试任务；CI runner由工程维护；不可越界时报告阻塞。真实结果写入 `report.json` 与当前状态；`unclassified_requires_diagnosis` 是待诊断，不是“通过”。

## 7. 开发任务验收标准

1. **实际结果才算验收。** 代码生成成功、AI自述“已修复”、测试文件存在都不是通过证据。必须提供实际命令、退出码、输出/报告路径；用户最终验收决定任务STABLE。自动化通过只表示所列检查通过，不自动等于完整产品验收。
2. **按改动类型选择最小充分检查。**

| 任务类型 | 必要检查（最低） |
|---|---|
| 所有代码修改 | 相关测试 + `npm run typecheck`；说明为何其他类型不适用 |
| 业务逻辑修改 | 对应模块纯回归/单元；边界和旧行为；必要时新断言 |
| 数据层/迁移/同步/备份 | 严格：相关纯回归、隔离 IndexedDB 集成、合成旧库、相关备份/同步模拟、类型/构建；禁止真实用户库 |
| UI/视觉/响应式 | 相关真实浏览器在桌面/平板/手机及受影响主题（亮暗）检查真实布局/交互/截图；仅typecheck/build不够 |
| 交互/无障碍 | 真实点击、键盘/触控、禁用/焦点、状态提交/刷新；关键流E2E或浏览器集成 |
| 跨模块 | 受影响模块集成与共享导航回归；检查数据所有权/引用 |
| 发布前 | CI完整门禁：类型、逻辑回归、上下文、构建、适用的浏览器回归；产物记录；人工发布批准 |
| 只读/文档方法设计 | `context check` 与链接/事实核对；不改业务/数据；文档不证明实现 |

3. **失败规则。** 任何失败要分类A/B/C/D、说明原因和范围（见§6）。产品问题未获授权时停止相关修复并报告；测试问题可修测试但不改标准。不允许删除测试、跳过关键用例、无依据重试、降低阈值、伪造通过、用fallback通过替代成功路径。
4. **未执行项显式。** 写清“未运行/当前范围不覆盖/环境限制”，不能隐式视为通过；验证过的和已知失败分开。
5. **文档与状态。** 行为改变更新FEATURES/ARCHITECTURE/TESTING；数据变更DATA_MODEL/DECISIONS；已知问题KNOWN_ISSUES；每轮结束CURRENT_STATE，任务池通过工具流转。完成未提交交付仍需用户明确验收与证据，不借测试通过伪造commit。

## 8. 统一结果记录与报告

- **本地/CI命令报告：** `scripts/run-verified-check.cjs` 在 `artifacts/test-results/<UTC时间>-<id>/` 写 `report.json`、完整 `stdout.log`、`stderr.log`；若自启Vite另有 `vite.log`。`report.json` schemaVersion1 包含执行开始/完成/耗时、type、label、精确命令、gitCommit、分支、脏工作树布尔、Node/npm/平台、server模式、counts（total/passed/failed/skipped，按命令步骤计数而非断言数）、exitCode、status、acceptance、failureClassification、errors/阶段。失败时 `acceptance=automated_checks_failed`；通过时 `automated_checks_passed_not_full_product_acceptance`。
- **富浏览器日志：** 当前 Explore harness 写 `artifacts/visual/k38-1/logs/polish-*.jsonl` 或旧 K38 `logs/*.jsonl`，每事件JSON一行含序号/UTC时间/type/stage/browser；记录阶段、截图、具体断言、原始异常stack/actual/expected/operator、运行结束exitCode。媒体独立探针写 `media-fixtures-*.jsonl`。这些是辅助详细轨迹，`run-verified-check`的stdout.log也保留完整原始输出。
- **截图：** `artifacts/visual/<模块>/<label>-<状态>.png`，失败为 `<label>-FAILURE-<stage>.png` 并在JSONL记录路径。报告目录和截图均不入Git。
- **CI报告：** GitHub Actions日志是原生执行记录；`verification-*`、`browser-explore-*` artifacts保存报告/日志/截图14天；`web-delivery-candidate-<sha>`保存下载的CI构建及SHA256清单，不外发。CI报告中的通过/失败/跳过均来自实际步骤退出码，尚无自动A/B/C/D分类；`unclassified_requires_diagnosis`必须人工归类。
- **验收结论：** 结果记录包含本次HEAD/未提交脏标记，不能把未提交工作说成远程可复现。报告写“通过自动化检查”与“人工验收通过”分开。需要统计断言数量时应从具体 harness JSONL/测试计数读取，不把命令数夸大为断言数。

## 9. CI/CD 实际流程与边界

### CI：`.github/workflows/ci.yml`

- 触发：`push` 到 `main`、`dev/deepseek`；针对 `main` 的 `pull_request`；手动 `workflow_dispatch`；可被后续交付工作流 `workflow_call` 调用。权限仅 `contents: read`，无 secrets，concurrency cancellation。
- **verify on ubuntu-latest, timeout20min**：checkout@v4 → setup-node@v4固定Node20.19.0+npm缓存（package-lock）→ `npm ci --no-audit --no-fund` → runner `typecheck` → `test` → `context` → `build` → `if: always()`上传 `artifacts/test-results` → 成功时上传 `dist` 为 `web-build-<sha>`（保留14天）。构建与安装只执行一次依赖安装。
- **browser-smoke on windows-latest, timeout25min, needs verify**：同锁定安装 → runner `browser-explore-persistence`（已本地通过；CI空闲端口时 runner将启动并关闭受管Vite；临时Edge profiles）→ always上传测试报告及 `artifacts/visual/k38`。没有Playwright下载；依赖windows-latest自带Edge。已知失败的 `browser-explore-polish` **未加入阻塞门禁**，仍是需要单独授权的诊断；CI通过不代表K38.1 polish通过。
- **delivery-package needs verify+browser-smoke**：仅非PR且 `ref=main` 或 `workflow_dispatch`；下载已被CI验证的 `web-build-<sha>`，生成 `release-candidate.txt` 与 `SHA256SUMS.txt`，手工审批可下载 `web-delivery-candidate-<sha>`。不上传任何外部服务器、不创建GitHub Release、不出包Android、不更新线上版本。

### CD 当前真实状态

- 公共GitHub仓库 `Sincuyang/life-workshop` 实际 `default_branch=main`、`has_pages=false`、`homepage=null`、Actions公开API查询时 `workflows total_count=0`、environments=0；本地无 `.github` 在本次新增前。`gh`、`act` 未安装；无GitHub登录凭据；本地分支 `dev/deepseek` HEAD `a2581c0`，远端 main `1d4c440`，所有本次/此前工作尚未提交，不能直接触发该工作流。
- **已完成：** CI配置、统一runner、本地模拟验证命令与条件式web交付产物准备。**没有配置或执行真实部署。** 未启用GitHub Pages，不假设有云主机；没有部署密钥/环境审批规则；不自动发版。Continuous Delivery仅做到“CI通过后生成可人工下载的候选包”，人工发布步骤与目标平台待确认；Continuous Deployment未启用。
- **未在云端验证：** 未执行git push，因此GitHub Actions实际触发、ubuntu/windows runner `npm ci`、固定Node安装、缓存命中、Windows Edge路径、受管Vite自启关闭、delivery job、分支保护/必需检查均未观察。工作流YAML仅本地静态解析检查，不能写成CI已通过。本地验证不等同远程CI。

## 10. 本次审查事实、已验证命令与拟后续

### 已存在且正常（本次实际）
- 纯逻辑/模拟回归 `npm test` 12脚本通过；类型检查通过；正式构建通过；context check通过；HTML产物构建得到dist（仅既有大chunk提示）。
- Explore本地持久真实浏览器回归通过（runner report exit0）；媒体夹具独立分类exit0；旧K38浏览器脚本仍有内容则保留，Explore旧预览 smoke现为转发到持久化验证的入口。
- 结构化JSONL日志、失败截图、统一runner报告实际生成；runner在已有Vite时正确复用。

### 已存在但不完整
- 众多模块专属cjs/ps1浏览器冒烟存在，命令不统一、无统一报告/退出码规范；本次仅实跑Explore持久、媒体夹具、K38.1 polish诊断。其余未重跑，不宣称全绿。
- Node自写断言无标准框架runner/断言计数/覆盖率；`npm test`不含浏览器、类型、构建；新增CI才组合。CI无ESLint/coverage/size门禁。
- `docs/TESTING.md` 原有丰富历史明细保留附录，本次增补为权威统一规范；原有局部“最后/候选”等历史措辞不应当前事实。

### 尚未实现
- 独立组件测试框架、全站E2E、Playwright跨浏览器矩阵、ESLint/格式化门禁、覆盖率阈值、性能预算自动门禁、Android/Gradle CI、真实Worker/D1/跨设备同步自动E2E、自动部署/回滚/预览环境、GitHub分支保护与必需检查设置、远端工作流实际结果。
- K38.1 polish手机首要按钮48→44px真实产品CSS回归已由K41/K38.1-R1最小修复，390/320/820浅暗色实测均48px；原K40失败报告保留。遗留1024横屏B类断言已由K42/K41.1按真实合理两栏设计校准并新增320手机覆盖，最终完整 `browser-explore-polish` exit0；K38.1仍待人工最终验收，其他历史K01/K04/K06/K09/K11等见KNOWN_ISSUES，不因CI自动关闭。

### 后续建议（按优先级）
1. K38.1主按钮CSS回归及1024横屏 polish 断言均已校准，最终完整polish通过待人工验收；后续任何布局改动按真实设计与独立测量更新断言，不降低其他标准或仅为绿改布局。
2. 提交后先观察一次远端CI（需用户明确授权commit/push），验证npm ci/受管Vite/Windows Edge/产物；若Windows runner不可用，选择受控浏览器安装方案再改，不在未验证前假绿。
3. 逐步把剩余高风险浏览器脚本迁移到runner/结构化日志，优先备份恢复、同步、数据删除；再考虑Playwright/组件测试/Coverage。
4. 发布前由用户选部署目标与审批流程；在此之前仅保存CI候选包，不启用Pages或外部部署。
5. 对间歇CDP问题保留原始证据，从环境清理/等待条件/截图机制定位，不用无限重试。

---

# 附录：既有模块验证明细（原文保留）

> 以下为本次重写前已有的模块回归记录，保留用于追溯脚本、覆盖范围和当时已知限制。其“计划/候选/最后”等措辞为历史语境；当前统一要求以上文和 `CURRENT_STATE.md` 为准。

# 验证手册

测试状态以 [当前状态](CURRENT_STATE.md) 为准。本文件规定如何验证，矩阵未执行的部分是计划。

## 本地工具选择

| 现有能力 | 使用边界 |
|---|---|
| Git | 必用。先取 HEAD、状态、目标文件差异。git diff 不显示未跟踪内容。若基线已脏，记录改前摘要或散列。仅回退自己明确新增的片段。 |
| Node、TypeScript、React、yaml | 项目已有。context 检查、逻辑回归、静态 SVG 验证无需新包、浏览器或云账号。 |
| Windows PowerShell + Edge + CDP | 已有 12 个 ps1，直接用 DevTools 协议检查浏览器。需要本地开发服务器、可用调试端口与隔离用户目录。先核对 K01。 |
| Chrome DevTools | 检查层叠、布局、触摸和性能时可用。Edge 已能提供同类调试，当前不需要再装 Chrome。 |
| Playwright | 当前仓库与全局 npm 顶层未见。不新增。需要多引擎持续集成、可靠触控序列或自动像素比较时再评估独立测试依赖、浏览器下载和维护成本。 |
| MCP | 本次未发现独立 Playwright 或 Chrome DevTools MCP。已有浏览器操作能力与本机 Git 足够，接手时重新枚举。仅在现有手段无法复现且权限明确时评估，勿连接真实用户调试配置。 |

## 分层检查

1. 工程资料改动跑 `node scripts/context.cjs check` 和 `node scripts/context.cjs audit`。前者检查索引、相对链接、Skill 元数据与段落、具名路由、数据库和备份版本标记。后者做静态扫描，输出需人工判断，不能验证事实语义或自动更新文档。
2. 业务改动跑 `npm test`。scripts/regression.cjs 用 TS 转译和注入依赖验证日期、缩放、聚合、日历、模板、蓝图等；同步部分是模拟，不访问生产。K11 的回归检查单条记录恰好 5,000,000 字符允许、+1 字符拒绝、旧超限行只允许变小，并让 mock Worker 按真实上限拒绝，验证客户端在联网前报出明确错误且不推进基线；K12 纯逻辑断言检查复制摘要移除 `studioId`、原记录不变、冲突只匹配同栏目同画板。随后 `scripts/restore-regression.cjs` 用内存表替身调用真实 `restoreBackup` 逻辑，覆盖 K02 的设置复制、ID/引用重映射、安装历史、旧库保留与 replace；它不打开浏览器数据库，真实 IndexedDB/Blob 验收仍须另行执行。单独跑 `npm run typecheck`。涉及打包时 `npm run build`，保留现有 dist 可改用 `npm run build -- --outDir artifacts/context/build-check`。
3. 时间轴再跑 `node scripts/timeline-contracts.cjs`。转译真实 CardLinks 并用 React 静态渲染，检查屏幕投影、日期、线宽与边缘接触。覆盖 6 宽度 × 4 跨度 × 2 尺寸模式 × 2 选中状态 × 3 位置。输入为构造坐标，不能替代真实拖动。路径格式更换时核对断言。
4. DOM 交互。先检查脚本是否清数据、写文件、用到固定端口、依赖初始样例或旧定位器。开 `npm run dev`，确认终端端口和进程归属后在第二个 PowerShell 中执行，例如 `.\scripts\fixed-cards-smoke.ps1 -Url http://127.0.0.1:5173/timeline -CaptureArtifacts`。这是候选命令，不保证现有脚本全部可用。部分脚本直接导入 /src 模块，不能用生产 preview 替代。只运行自己启动的隔离浏览器，顺序执行，避免端口冲突。如复用先前开发服务，发现连续失败可先保留证据再用自己启动的新 Vite 进程复验。失败先检查脚本假设、HMR 和控制台。
5. 真机与发布按需。改 Android 或缓存时分别测新装、升级、断网刷新与版本标识；不在个人真机卸载应用。改备份或同步时使用合成数据、模拟端点和两个全新配置目录。

## 浏览器自动化矩阵与验收计划

固定 Asia/Shanghai、zh-CN、DPR 1、同一浏览器版本和字体。规划使用测试配置冻结日期至 2028-02-29；不能冻结时用明确输入日期，今天相关断言从本机动态计算。准备两个栏目，含普通文字、长截图、同日两项、跨日假期、重要事件、空栏目。逐条记录预期、实际、环境、失败证据。

| 编号 | 用例 / 候选脚本 | 验收与证据 |
|---|---|---|
| T1 | zoom-visibility、fixed-cards；在左中右滚轮、双指放缩、极限往返 | 非边界保持锚点误差 ≤1 CSS px；边界保持轴可见；固定卡片尺寸稳定；仅一套 data-screen-tick 与 data-screen-scale-label |
| T2 | smoke、card-library、card-forms；点按、超阈值拖动、取消、放到轴外和日期上、拖节点改时 | 合法操作仅产生预期事件；普通位移和改时分别比对日期；取消后无意外写入；重载验证位置与日期 |
| T3 | data-today-button 和“回到今天的时间跨度”；逐档选择并打断动画 | 等最终相机稳定，再测居中误差 ≤1 px、日期范围及上次选择。竖向核最近日期、跨日和清除过滤 |
| T4 | data-event-connector；选择、拖动、纯图换封面、同日、多卡聚合 | 按实际未聚合事件核数量；用 getScreenCTM 和 path 端点换算到屏幕，与同一 viewport 的日期和卡片边缘比对，容差 1 px。选中线可见且无重影 |
| T5 | mobile-first、typography；390×844、844×390、767/768、1024×768、1440×900，鼠标和触屏交叉 | 检查工具条、弹窗、素材箱、底部安全区和键盘；无截断、不可达、误触；真机结果单列 |
| T6 | content-engine、special-events、important-events、important-layer-modes、download | 核模板发布后实例独立、重要层显示和筛选、下载入口。下载链接可见不代表 APK 已验证 |
| T7 | 主题画布/创作空间 · scripts/studio-smoke.cjs | 标准模式：12 个入口、三种组织方式、主题轴顺序、总时间线横竖轴回跳、图层、手绘、多选、复制、媒体、刷新及超长标题保存被拒且本机数据未改变。`spaces` 模式：人生树、引用、其它创作空间入口、时间轴设计与刷新。单项断言以脚本为准。 |

### 创作空间回归

本地开发服务运行于 127.0.0.1 端口 5173 时，使用 Node 20 的标准入口 `node --experimental-websocket scripts/studio-smoke.cjs`，输出在 `artifacts/visual/studio-after/`；扩展入口 `node --experimental-websocket scripts/studio-smoke.cjs spaces` 调用 `creative-checks.cjs` 覆盖人生树、引用、其它创作空间与时间轴设计，输出在 `artifacts/visual/studio-spaces/`。脚本新建独立 Edge 临时目录、使用随机调试端口，只操作本次实例的合成数据。可通过 EDGE_PATH 指定浏览器。失败时保留 failure.png，核对文件时间区分旧失败。标准模式末尾会新建空白画布、加入文本并把标题事件设为 500 万字符，断言出现“未保存”、受控输入恢复旧标题且 IndexedDB 行长度不变（K11）。K09 记录标准/扩展模式都曾间歇失败于截图、合成 WebM readyState 或树拖动；重跑通过也不能自动关闭，不得用删断言或无条件重试换绿。baseline 参数只在开始 UI 变更前使用，采集 1440×900 和 390×844 大厅。

`scripts/creative-checks.cjs` 只是被 `spaces` 入口 require 的检查模块；直接 `node scripts/creative-checks.cjs` 会打印正确入口并以退出码 2 拒绝空跑（K10 已修复）。播放回忆等待已改为条件轮询（直到出现 `2 /` 后暂停），拖动 press 增加短让帧，截图失败错误包含名称和耗时（K09 诊断增强，但间歇问题未关闭）；见 [KNOWN_ISSUES](KNOWN_ISSUES.md)。

脚本控制 DPR 1、Asia/Shanghai，日期用固定输入，触屏用 CDP 模拟。视口检查覆盖宽 390、767、768、844、1024、1440，未覆盖所有尺寸与输入设备组合。媒体测试采用合成 Canvas 图片和短 WebM，只能证明测试浏览器能读取该样例。真实拍摄视频、软件键盘、安全区、Android 返回键和生产同步需要另外验证。

### 备份追加恢复回归

`npm test` 的第二段是 `node scripts/restore-regression.cjs`。它在 `Map` 内存表上注入真实 `restoreBackup`，用合成备份包含两个画布、卡片事件/人物/素材/作品引用、`axis.art.v1.*`、人物、档案、市场安装、生日、失效引用与孤儿栏目设置；断言 merge 后新栏目键与引用正确且既有数据保持，replace 仍还原备份。运行退出 0 且输出 `Backup merge settings, reference remapping and replace regression passed` 才算通过。修复前的旧实现对该回归失败于人物设置缺失。此脚本也导出合成备份数据供真实浏览器检查使用，直接运行仍只执行 Node 回归。

本地 Vite 在 127.0.0.1:5173 时，执行 `node --experimental-websocket scripts/restore-browser-smoke.cjs`（可用 `EDGE_PATH` 指定 Edge）。它新建随机调试端口和临时浏览器配置，不读取日常浏览器数据；通过应用真实的 Dexie 数据库与 `restoreBackup` 执行 merge，检查新栏目/事件/人物/画布/艺术方案/市场副本，再实际打开恢复的画布断言 6 张卡渲染且无运行时异常，通过时输出 `REAL_BROWSER_RESTORE_CHECK_PASSED`。当前合成备份的素材只有元数据、没有 Blob；没有点击备份页的文件导入，也未覆盖含真实媒体的导出文件、连续两次 merge、大数据或中断。需要发布级确认时，用全新隔离配置按 UI 导入实际导出文件并复核，禁止使用日常配置或真实用户库。

### 项目管理、共享任务池与任务认领回归

`npm test` 包含 `node scripts/project-state-regression.cjs`（v2）。它校验 `docs/project-state.json` schema 2、模块/文件/文档引用、依赖、真实 Git 提交、决策/事件引用及 activeTaskIds；验证 `lookup`、两个不重叠任务可并行认领、修改重叠文件拒绝、重复/未过期锁拒绝、模型不匹配拒绝、progress 留证并续租、租约过期后接管保留进度、释放恢复原状态、状态审查/合并合法流转与非法流转拒绝、事件关联 commit、自然语言 intake 拆分/风险/推荐模型及新增 pending_analysis 任务、坏引用被校验发现。并发部分在临时根目录由 4 个真实 Node 子进程同时 claim 同一 K09，仅 1 个成功；随后在临时共享状态 release。成功输出 `Project-state v2 validation, lookup, atomic parallel claim, model routing, lease takeover, progress, messages, review/merge flow and intake passed`。`node scripts/context.cjs check` 同时验证 JSON、AGENTS 索引、10 个 Skills、链接与 schema 标记；业务正确性仍由对应业务测试证明。

真实共享状态冒烟（不属于重复 npm test，验证后已恢复无锁基线）：两并发 `context claim` 分别认领不重叠的 K09/K01 均成功；`progress K01 deepseek` 写入说明与 gitHead，`heartbeat K09` 延长租约，`events K01` 可读 claimed/progress；释放两者回到待认领。另执行 `context worktree K01 deepseek` 实际创建 `.worktrees/K01` 与 `task/K01` branch，`git worktree list` 两条工作树，release 后清理测试 worktree/branch/prune。没有改动业务源码；测试事件和激活锁已从 docs 镜像与 `.git/lifeworkshop` 清理，最终状态无进行中任务。

### AI 创作助手格式导入回归

`npm test` 最后运行 `node scripts/assistant-import-regression.cjs`。它通过现有 TypeScript 转译加载纯解析器与 `assistant.ts`，覆盖 ChatGPT 式 Markdown JSON 代码块/前后说明、DeepSeek 式前后文字、多代码块只选数据块、豆包式 Markdown `\[`/`\]` 反斜杠、Gemini 常见注释/字符串内换行/尾逗号、BOM/CRLF/空白；验证合法 JSON 转义保持不变、修复预览不改变原文、失败仍带位置和原文、cards/ID/parent/循环校验、更新保留 parent 等。成功输出 `AI assistant import formats, safe JSON repair, Chinese diagnostics/positions, card graph validation and legacy extraction passed`。

真实 UI 冒烟需 Vite 127.0.0.1:5173：`node --experimental-websocket scripts/assistant-browser-smoke.cjs`。它使用临时 Edge profile 打开创作空间 AI 助手，先粘贴截断 JSON 断言中文错误/位置/一键修复失败仍保留 textarea，再粘贴含 Markdown 转义与尾逗号的代码块，点击修复得到 2 张卡片预览，创建画布并核对 IndexedDB 中 parent 与正文 `回忆 [青春]` 正确，通过输出 `AI_IMPORT_BROWSER_CHECK_PASSED`。未对真实用户库操作，未覆盖所有模型真实回复变体；自动测试覆盖的是合成代表格式。

`node --experimental-websocket scripts/studio-links-smoke.cjs` 同样需要本地 5173 与临时 Edge。它经真实 store/Dexie 建画布摘要并复制，检查原/副本关联、第二入口拒绝、解除后重新关联与最终单入口；通过输出 `STUDIO_LINKS_BROWSER_CHECK_PASSED`。随后同一脚本验证 K13：被 `studio.v1.*` 画布卡片/附件或 `axis.art.v1.*` 背景/节点引用的素材不能 `deleteAsset`，库/Blob 仍存在；无引用素材可删；`deleteEvent` 不清理 settings 仍引用的孤立素材；访问图库页断言显示具体引用来源且删除按钮禁用。通过输出 `ASSET_USAGE_BROWSER_CHECK_PASSED`。最后验证 K07：新建工作空间/栏目及事件、四类栏目 settings 后删除栏目/工作空间，断言四个键与事件/容器消失且其它栏目 settings 保留，输出 `COLLECTION_DELETE_BROWSER_CHECK_PASSED`。这是针对数据/状态的隔离浏览器检查，未覆盖所有视觉或旧重复摘要数据迁移。

同一脚本的 K05 快照片段创建带合成 PNG 图库封面的真实事件，在 Studio UI 素材箱切换“事件”并进入独立副本模式，等待带“封面加载中”的项就绪后点击加入画布；断言落库卡片无 `source`、`photo` 为 `data:image/webp;base64,...`、正文和结构化字段完整且画布显示标题/正文，输出 `EVENT_SNAPSHOT_BROWSER_CHECK_PASSED`。纯逻辑断言在 `scripts/regression.cjs`，不依赖浏览器；不覆盖不可解码/超大图片的所有边界。

`node --experimental-websocket scripts/studio-sync-smoke.cjs` 是 K14 的定向严格检查：独立 Edge profile/IndexedDB 打开画布后直接更新同一 settings 行模拟同步落库，等待编辑器自动采用远端改名/新卡并显示提示，再通过真实受控输入保存本地改名，确认最终本机名称与远端新增卡同时存在，输出 `STUDIO_SYNC_REFRESH_CHECK_PASSED`。它不等同于真实 Worker/两设备端到端，但覆盖 Studio 对同一 IndexedDB 外部写入的刷新与不再用旧数组覆盖；K14 改动触及 Studio 运行路径，另跑标准 `studio-smoke` 检查保存、编辑和媒体回归。

## 视觉回归计划

先修 K01，再复用支持 CaptureArtifacts 的脚本或 CDP 截图。将测试数据、时钟与主题固定；等待字体、图片解码、动画和布局稳定。每个场景保留亮暗、普通与选中截图，覆盖时间轴交界、横竖切换、长图、树节点和市场预览。使用 `artifacts/visual/<基线或候选>/<用例>-<尺寸>-<主题>.png`，旁存 Git 标识、未提交改动、浏览器、DPR 与复现步骤。该目录被忽略，跨机交接必须另给可用的脱敏附件。

首次由集成人确认基线。相同环境并排看全图和关键区域，核对 DOM 尺寸、截断、端点、遮挡。出现差异保存前后图与原因。不可用候选直接覆盖基线，禁止隐藏核心区域来消除差异。当前无自动像素比较门禁。后续若启用截图差分，先重复采集同版测噪声，再定阈值；可读性与误触仍要人工判断。

### 人生树 AI 局部增量回归（K23）

`assistant-import-regression.cjs` 现追加局部逻辑：`selectedContext` 未勾选时不含正文只给结构、勾选后才含字段；在既有树插入 MySQL→实践两层子节点，断言统计新增2/修改0/删除0、父引用正确、新增坐标有限且不压旧节点、原节点坐标不变、输入 Board 未被修改；仅修改节点说明计数1且保留 parent；对选中子树外的新增/修改/删除均拒绝，禁止删除选中根节点；允许删除选中子树中叶子并列出 removedCards。

真实 UI 冒烟需 Vite 127.0.0.1:5173：`node --experimental-websocket scripts/life-tree-ai-browser-smoke.cjs`。临时 Edge 从模板创建人生成长树，鼠标选中“学习”节点，确认六种局部动作/上下文提示词含独立 json 代码块与选中 id，模拟 AI 在选中节点下新增 MySQL→SQL 实战两层节点，断言预览统计和保留位置、应用后 IndexedDB 写入、撤销/重做、刷新重开仍存在。再选中 MySQL，模拟删除子节点 SQL 实战：预览删除1，confirm 捕获文本含节点名，取消时数据不变；确认后删除落库，撤销恢复。通过输出 `LIFE_TREE_AI_BROWSER_CHECK_PASSED`。这是桌面合成样例，不代表阶段二至五的聚焦/折叠/语义缩放/自动布局/进度/千级性能已实现。
### 统一画布结构配置与跨场景 AI 回归（K28）

`assistant-import-regression.cjs` 现加载 `canvasProfiles.ts` 并遍历现有 8 个 mode：每 profile 必须有唯一 actions、提示规则、有效 example，example 实际交给原 `draftFromData/readBoard` 通过；人生树 scope=subtree，其余 selection，未知结构走 unknown/selection 不让树规则泄漏。时间轴：选中 a 下可无 parent 新增 c、旧节点坐标保持，修改/删除别的原节点 b 被拒；自由画布同样可无 parent 新增相关卡。原有 K23 子树与删除根拒绝断言保留。

真实 UI 需 Vite 127.0.0.1:5173：`node --experimental-websocket scripts/canvas-ai-browser-smoke.cjs`。临时 Edge 从快速开始创建时间轴，选中“第二站”，断言只显示3个时间轴适配动作、局部提示词说明 selection 范围、不含树形单根规则、要求日期格式；模拟 AI 新增无 parent 的相关事件，统计新增1，应用后 IndexedDB 中无 parent、日期正确、旧节点坐标保持；输出 `CANVAS_AI_BROWSER_CHECK_PASSED`。`life-tree-ai-browser-smoke.cjs` 继续验证树六动作子树行为。测试人工合成，不代表聚焦/折叠/语义缩放/智能布局/进度/性能已实现。
### 时间轴双向导航回归（K29）

`npm test` 最后追加 `node scripts/timeline-navigation-regression.cjs`：纯函数验证视口完整时隐藏导航条、内容滚动归一化 clamping、水平 camera 的 offset 映射往返、缩放改变 viewportRatio、方向步长和边界、真实日期→NAV 坐标/范围外钳制。输出 `Timeline navigation math passed...`。

真实 UI 冒烟需 Vite 127.0.0.1:5173：`node --experimental-websocket scripts/timeline-navigation-browser-smoke.cjs`。临时 Edge（禁用后台节流）创建隔离测试事件、使用现有 TodayControl/导航；覆盖完整概览隐藏→点击今天动画真正居中并显示；今天标记坐标/文案/在卡片后/指针 none；缩放两档后 thumb 比例；横向拖动期间 camera 实时改、释放稳定、卡片/屏幕刻度位移与 panDelta 一致、远距离快速跳；方向单步/按住连续/释放后无残余动画帧；End/Home 边界与箭头禁用；时区切换+focus 让今天日期自动变；窗口 1440→1100 resize；横向切纵向保留锚点日期，原生 scrollHeight/scrollTop thumb/拖拽/按住下箭头/End边界；纵向 TodayControl 定位独立今天行；切回横向保留纵向可见日期；最后 390×844 触控模拟断言箭头≥44px、轨道≥44px、touch-action none、导航条在视口下方不覆盖。成功输出 `TIMELINE_NAVIGATION_BROWSER_CHECK_PASSED`。这是桌面+模拟手机，不是实体 Android/平板真机；未对上千事件做性能测量。
### 个性化时间轴展示方案回归（K30）

- `npm test` 现包含 `node scripts/presentation-schemes-regression.cjs`：旧方案无 display 原值/不改输入、fallback 布局、v1 合法值/非法值修复和数值钳制、JSON round-trip、五个风格模板及各自 theme/background 差异、collection/view 作用域和默认回退、只读 category/event include/exclude 过滤不改原数组、主题/纯色/渐变/图片背景计算与缺图回退。
- 真实 UI：Vite 127.0.0.1:5173，`node --experimental-websocket scripts/presentation-mode-browser-smoke.cjs`，隔离 Edge 临时 profile。先验证原编辑模式可见工具栏并实际点选一张卡片选中成功。打开编辑内展示工作室→新方案草稿（切纵向）仅本地预览、数量不变→关闭取消后恢复原横向；再从独立“展示模式”入口进入，确认 URL mode=showcase、编辑工具栏/事件检查器/移动编辑栏不渲染而原时间轴 viewport/卡片存在。
- 浏览器实际创建 A「简约现代 · 清晨」：草稿改名/模板/纯色背景期间 store 数量和 active 不变，showcase 根 presentation-id=draft、背景即时可见；保存当前后生成新 id、collection/view 绑定、display version/preset/layout/背景/相关字段检查。再从 A 预调 magazine+vertical“另存为新方案”生成 B，A 的 JSON 完全未变。继续把 B 草稿改成 album、渐变、菱形/极简轴/线式今天、卡片细边/间距20、只显示两个事件、隐藏描述和日期（预览期间 store 旧 B 不变），保存当前仅更新 B，A 保持原样；检查垂直卡数量2/无描述、边框/密度、原生节点有横向预览 diamond、今日行无胶囊、渐变背景。事件原表写入新标题并刷新 store 后 B/A（切回 A）均显示最新标题且两种配置无变化。
- 复制 B→C，改名、关闭展示图片并保存，只改 C；关闭未保存背景色预览后 C 仍为已保存渐变，原事件字段快照一致。删除 C 后事件总数/字段不变，A/B 配置完全一致。切换 A 后恢复横向、A 的纯色背景、主题轴色、全部内容和最新事件；默认设为 B 但当前保持 A，退出、刷新带 showcase URL 后完整配置/事件筛选/默认 B 仍恢复且自动选择 B（纵向）。390×844 模拟触控：showcase 栏内按钮/select≥44px、无横向页面越界、可横向滚动；打开工作室无横向溢出且有名称/保存/另存控件。点击返回编辑后 URL 清空、展示栏和 data-showcase 移除、原编辑界面恢复。成功输出 `PRESENTATION_MODE_BROWSER_CHECK_PASSED`。
- 最终：`npm test` 全通过、`npm run typecheck`、`npm run build`。真实浏览器是桌面 Edge+390×844模拟手机，不是 Android 实体机；没有对背景图片上传后的视觉效果做浏览器端到端（纯函数 URL 分支通过、UI 资产选择器存在），也没有长列表/大量方案性能基准。
### 记录页连续日历回归（K31）

- `npm test` 新增 `scripts/calendar-regression.cjs`：2000–2100 全月轴 index/反向/边界非法值、中文月份标签、跨年相邻月、2000/2028 闰年29天与2027/2100非闰年28天、每月天数/周排列/日期唯一、月份枚举钳制、滚动阅读线跨年与 2100 末尾钳制、虚拟可见窗口 overscan/首尾边界/最多只挂少量月份。
- 真实 Edge：Vite 127.0.0.1:5173 + `node --experimental-websocket scripts/journal-calendar-browser-smoke.cjs`，隔离临时 profile、Asia/Shanghai。桌面1440×900先验证初始标题=今天月、native scroll 初始今天月对齐、scrollHeight覆盖完整月轴、仅挂载3–6个月且连续、旧左右 `.journal-icon` 按钮消失；直接滚动跨2024/2025/2026/2027/2099/2100边界并逐项断言标题/挂载月与 scrollTop 一致且不改变选择。真实 CDP 鼠标滚轮 deltaY +520 向下（移动超过80<1000px，约1–4月）和 -520 向上均正常、外页 windowScroll=0；标题按真实 scrollTop 的阅读线计算。
- 快速跳转 UI 选2028年2月：标题正确、scrollTop=月索引*360、只渲染29个日期（最后2028-02-29、无02-30），相邻2028-01/2028-03都存在且连续。点击闰日打开原 `[data-journal-editor]`，录入标题/描述并保存，store 新事件 date=`2028-02-29`、数量+1；再次点击同日编辑标题保存，数量不变、日期不变。保存后日期保持选中并有记录标记。点击“今天”不打开编辑器、2028闰日选择不丢失（回跳后仍 aria-pressed=true），今天格可见且未被误选/aria-pressed=false；明确点击今天日期格才选中并打开当日表单，Escape关闭正常。
- 桌面后切390×844移动模拟并启用触控：滚动区高度>250、touch-action pan-y、overscroll contain，天格高度≥38；用 `Input.dispatchTouchEvent` 真实滑动（非只检查CSS）向上使 scrollTop增加>40、反向滑动使其减少>20，标题随新位置同步，windowScroll=0。成功输出 `JOURNAL_CALENDAR_BROWSER_CHECK_PASSED`。辅助截图：artifacts/visual/journal-calendar-initial.png、journal-calendar-leap-february.png、journal-calendar-mobile.png、journal-calendar-mobile-scrolled.png。桌面与移动是Edge+CDP模拟，不是实体设备；未做帧率量化，虚拟窗口限制DOM但不等同真实机性能保证。

### 全览/演示双模式与相机恢复（K32）

**纯函数（纳入 `npm test`）：**

- `node scripts/canvas-modes-regression.cjs`：公共 `ContentBounds` 合并、屏幕矩形转世界、非对称 inset、内容缩放/可读最小值、溢出标记、Overview interactive/Presentation readOnly 元数据。
- `node scripts/timeline-overview-regression.cjs`：以与渲染器一致的公式核对 free/fixed 卡片矩形；fixed zoom 多次 reproject 后屏幕偏移/尺寸不变量；`S(z)` 分段边界；1440×900/1100×760/390×844/320×568，0/1/4/100 卡、不同宽高与上下位置；可行内容完整放入、最大 zoom、居中残差；不可容纳时 `.08` 下限与内容包围盒居中；空内容/非法参数。这里只证明数学，不代替真实交互。

**真实 Edge（需临时 Vite `127.0.0.1:5173`，最终运行后已停）：**

- `node --experimental-websocket scripts/timeline-overview-browser-smoke.cjs`：输出 `TIMELINE_OVERVIEW_STAGE_A_BROWSER_PASSED`。1440×900 初始 Edit 为 fixedCardZoom=true，打开真实设置面板后进入 Overview：全屏/模式栏、store fixed 偏好与事件原始数据未改、store camera 等于按真实 viewport 的纯 fit、所有 DOM 卡片坐标/宽高与 free 公式一致、完整轴在安全区。真实模式栏 zoom 后卡片宽高按 free `S(z)` 变、事件未改写；背景 drag pan 不写数据；Fit 返回计算相机；退出恢复原 camera/panel/settings/fixed 偏好并清理 ResizeObserver；随后正常 Edit wheel 仍做 fixed reprojection、卡片屏幕宽度固定。390×844 触控入口再验相机/store/实际 DOM/安全区/按钮≥44px/退出恢复。截图 artifacts/visual/timeline-overview-stage-a-{desktop,mobile,restored-edit}.png 已查看；移动共享条右侧裁剪是已知 U1。
- `node --experimental-websocket scripts/studio-modes-browser-smoke.cjs`：输出 `STUDIO_MODES_STAGE_B_BROWSER_PASSED: 67 checks`。真实 IndexedDB Project 业务 JSON 原始对照；Edit→Overview→Edit、Edit→Presentation→Edit、直接 Overview↔Presentation；同任务/快速连续切换最后态；面板、选择、活动手绘工具恢复；退出立即拖卡片（只改几何，撤销/重做后自动保存）；退出后立即连续两次 wheel 都生效；普通 edit 1440→1280→1440、1160×780、390×844 resize 严格半差补偿一次；退出后 ResizeObserver 不覆盖；Presentation 拖卡片只 pan、Delete 不改数据；390×844 模式条触控高度/只读/退出相机。截图 studio-stage-b-{overview,presentation,restored-edit,mobile-overview,mobile-edit}.png 已实际查看。脚本用固定延迟只用于让浏览器完成布局/保存观察；核心断言为相机/数据/DOM 状态，不把 delay 当恢复算法。
- 既有宽回归 `node --experimental-websocket scripts/studio-smoke.cjs`：最终 exit 0，覆盖自由画布/分组/剪贴板/连线/箭头/刷新、媒体、触控缩放、Blueprint 等，证明 K32 没破坏这些 Studio 路径；它的一次通过不关闭 K09 历史间歇。
- 既有 `node --experimental-websocket scripts/timeline-navigation-browser-smoke.cjs`：Stage A 后首次曾 exit 1 于纵向→横向日期交接断言（见 KNOWN_ISSUES K32-U2），不改代码重跑 exit 0；不能写成稳定全绿。此次收尾不把旧测试重跑结果混同为 K32 新 Timeline Overview 回归，Stage A 新脚本已单独重跑通过。
- 最终收尾额外复核相邻旧成果：`presentation-mode-browser-smoke.cjs` 通过输出 `PRESENTATION_MODE_BROWSER_CHECK_PASSED`（K30 仍正常）；`journal-calendar-browser-smoke.cjs` 两次 exit 1，先打印 INITIAL 后在最终移动触控 `Input.dispatchTouchEvent` 报 CDP 45 秒 timeout。K31 源码未改、纯 calendar 回归通过，异常按 KNOWN_ISSUES K31-OBS/K09 保留；没有把本阶段两新脚本全绿写成所有旧浏览器全绿。

**验证层级与限制：** `npm test`、`npm run typecheck`、`npm run build`、`git diff --check`、`node scripts/context.cjs check` 只证明各自静态/纯逻辑/构建范围；真实浏览器测试证明上述交互；截图经实际查看只证明可见呈现与发现 U1/U5。未验证实体触屏、非编辑模式持续 resize 专项、模式中刷新专项等均见 KNOWN_ISSUES；不要用本页“有测试”推断没有限制。旧的 WIP `scripts/overview-modes-browser-smoke.cjs` 不再保留于工作区，完整原件在 k32-pre-stage-b 快照；当前由上面两份专项脚本分工负责。

### Explore 探索空间（K36，原预览验收，后续由 K38 取代）

- `node scripts/explore-regression.cjs` 纳入 npm test：六视图元数据；仅用真实事件/计划/素材ID生成初始建议、无数据返回空、仅素材/无分类回退；预览add去重幂等、work按collection区分、搜索成员真实标题、按名称/内容量排序、移除成员与封面不清原件，原数组不变。
- `node --experimental-websocket scripts/explore-browser-smoke.cjs` 需当前5173只读开发服务+临时Edge profile（不触碰用户库）：1440×900桌面验证侧栏入口/五项旧导航可达、主题图卡与封面、成员标题搜索、无结果清空、内容量排序/还原、创建必填报错/真实封面选择、详情六视图数量与内容、暂存选择预览/取消不变/确认去重、已加入禁用、移出预览计划不改 importantEvents、编辑名称/取消删除/确认只移除主题；以临时profile通过原Studio界面创建1件作品后加入主题并在画布视图打开原 `/studio?board=...`，比较 Explore 操作前后 events/assets/refs/importantEvents/contentRelations/studio works 原始序列化均不变（仅原Studio创建动作改变它自己的作品）。最后删除全部预览主题显示空态、刷新恢复初始建议。
- 粗指针390×844：底栏严格仍为首页/记录/时间线/资料库/工作空间五项，探索在抽屉；单列卡、无页面级横滚（内容区overflow-x clip、仅需要时内部滚动）、六tab均>=44并存于3×2网格、详情封面可读、相册3图、创建/选择/预览底部sheet完整可见、取消/确认。320×568单列，平板820×1180/手机横屏844×390两列，无页面级横滚/主按钮可触达。真实Edge截图存 artifacts/visual/k36（忽略目录）。
- 一次连续运行较早截图调用出现 `CDP timeout Page.captureScreenshot`（exit1），不改产品/脚本逻辑后的下一次完整运行所有视口通过并输出 `EXPLORE_BROWSER_CHECK_PASSED`；属K09类自动化间歇，不声称根除。未实测实体手机/平板、真实软键盘、暗色截图、实际上传的 asset 路径（代码读取assetUrls并定位资料库）及多主题/上千内容性能；主题/关联不持久化是明确范围，不是已实现能力。

### Explore 本地持久化（K38）

- node scripts/explore-persistence-regression.cjs（npm test链）：无依赖规则验证 event位置不分裂ID、work栏目进关系ID、同关系SHA256稳定ID、排序键、正常/墓碑判别、asset使用保护（有效直接成员、封面、归档/回收站保护；移除/墓碑/孤儿不保护），不修改输入。
- node --experimental-websocket scripts/explore-persistence-browser-smoke.cjs：Vite 5173 + 临时Edge profile，绝不访问真实用户库。桌面1440×900：Dexie v11表/唯一索引；无自动建议播种；界面创建必填校验/真封面/整页reload保留；暂存取消0写入、确认4类（2 event+asset+plan）只写Explore两表且原件数据前后相同；第二主题同event不同关系ID；重复添加skipped、移出写removedAt/同ID重入；编辑/归档/reload/unarchive；软删保留成员，trash只读、恢复原成员、取消保留；原store硬删除event/importantEvent、原settings删Studio作品后，明确失效分别2/1并隐藏失效标题/缩略图，不自动重建，有效成员及B主题正常；失效移出只改关系；移出最后asset关联后原deleteAsset才true且asset/blob删除；回收站确认purge后主题/4成员仅最小脱敏键，其他主题2行不变、Repository拒绝添加；独立第二工作空间空主题列表，无其他space事件/作品候选，显式全局asset可加入标注accessScope=global无sourceWorkspace；跨space event经Repository拒绝TARGET_UNAVAILABLE；实际工作空间管理UI删除第二空间后原主题/关系保留，该全局asset/blob仍存在且deleteAsset仍false，回第一空间仅原主题可见。
- 移动390×844粗指针：五底栏不变，创建底部sheet、四生命周期/编辑按钮>=44且适配、全局计划标签、归档书架/回收站/恢复、reload持久、无页面横滚。320×568、820×1180、844×390粗指针：书架可触、创建编辑、详情动作不裁切、本地持久。
- 合成旧库：在新profile的静态同源页先用旧Dexie v10建库与旧workspace/collection/event/settings，再导航当前应用；升级后db.verno=11、Explore表空、旧event/workspace/collection与active设置保留，再界面创建主题/关联旧事件/reload仍显示。未用真实库迁移。
- 最终运行结果见本轮汇报：npm test/typecheck/build；真实Edge脚本输出 EXPLORE_PERSISTENCE_BROWSER_PASSED，覆盖desktop/mobile/small-320/tablet-820/landscape-844/migration-v10。截图 artifacts/visual/k38；已人工查看空大厅、创建详情、失效横幅/面板、回收站桌面/手机、320四按钮、合成旧库主题。测试脚本对已知 Page.captureScreenshot CDP30秒超时最多重试3次，非产品异常修复。未实测实体触控/真实软键盘、暗色独立截图、云同步/备份v6（本批禁止）。

## K44 · 自动回忆播放的定向验证

- 纯时钟：`npm run test:memory-playback`（实际为 `node scripts/memory-playback-regression.cjs`，已加入 `npm test` 链首）。实际 exit0：单条/主图、同日连续、多日、周一至周日及跨年范围、无效/未定日期隔离、拖动到任意毫秒、clamp 与 ended、不修改输入。CI `test` 会执行到该脚本；本次 `npm test` 仍在后续既有 project-state 租约用例失败，未据此宣称全套绿。
- 真实Edge：先有Vite/CSS热更新，`node --experimental-websocket scripts/memory-playback-browser-smoke.cjs` 或 `npm run test:browser:memory-playback`。临时profile合成6条带主图事件；实际exit0并复跑通过：单张连续、暂停/继续、同日两事件日期相同、自动跨日、进度条帧内定位、4+2张周拼贴与完整范围、末尾停止/重播、源事件不变、退出恢复原编辑toolbar、运行期0error、390手机布局无溢出。结果在 `artifacts/visual/memory-playback/browser-result.json`，截图同目录。该脚本未接入CI阻塞门禁（需Windows Edge/Vite）；旧`presentation-mode-browser-smoke.cjs`本轮超时storeready，不能算通过。

## K45 · 展示模式自动回忆 · 2026-12-27

纯逻辑沿用 npm run test:memory-playback。真实展示页在本机 5173 运行时执行 node --experimental-websocket scripts/showcase-playback-browser-smoke.cjs。临时 Edge 配置及内存合成事件、媒体，不写用户库。验证逐事件和按周的三种展示、日期及速度、周内引用去重、视频、时钟、手势、反序、筛选空态、恢复与源数据。截图后恢复相同设备参数并等两个真实动画帧，避免无头截图中断帧派发。退出比较相同时须恢复视口和指针类型，同时检查切换设备途中隐藏编辑器的相机及数据。结果见 artifacts/visual/replay-1798375300734/。

## K46 · 绳索播放回归 · 2026-12-27

- npm run test:memory-playback 验证全部单位、正反序、两种排列、三种分绳、跨年周完整性与同日锚点。node scripts/timeline-contracts.cjs 和 node scripts/presentation-schemes-regression.cjs 均通过。
- 以下开发阶段日志位于 task/K46 独立工作树，Vite 用 5198。PowerShell 设 `$env:LW_REPLAY_PORT="5198"` 后运行 `node --experimental-websocket scripts/showcase-playback-browser-smoke.cjs`，默认端口仍为 5173。Edge 临时配置与合成媒体，桌面、平板、320–390 手机与横屏，事件、时间段、跨行、媒体、触控、滚轮、退出与数据不变。最终结果 artifacts/visual/replay-1798376753742/browser-result.json。只验证前台，非实体手机。
- 失败记录保留在 artifacts/visual。replay-1798376288871 视频等待超时，replay-1798376476990 后台切换，后续显式模拟前台。replay-1798376630916 可见页布局首幕为空，改为绘制前测量。replay-1798376673489 复位前测到转正动画中的外接框，改为等待实际动画结束再精确比较。
- npm test exit 1 见 artifacts/K46-suite.log。其后 9 个脚本分别 exit 0，见 artifacts/K46-separate.log。租约测试在单进程内固定 2026-12-27 01:05 UTC 通过，仅用于定位历史问题。
- 主工作区整合后以 LW_REPLAY_PORT=5173 运行相同 Edge 脚本，exit 0，见 artifacts/visual/replay-1798377154340/browser-result.json。npm run test:types 通过，见 artifacts/test-results/2026-12-27T13-12-39-384Z-typecheck。npm run build -- --outDir artifacts/K46-main-build 通过，保留既有包体提示。主工作区 npm test 租约断言失败和其后 9 项单跑通过的日志分别为 artifacts/K46-main-npm-test.log 和 artifacts/K46-main-followup.log。

## K47 · 2026-12-27 · 租约边界与完整回归

- 按固定起点和配置租期（默认 4 小时）计算到期点。验证立即重复认领、到期前 1 毫秒拒绝、到期时及到期后 1 毫秒接管、续租后到达原到期点仍拒绝接管、接管进度与事件顺序。四进程竞争沿用真实时间。默认、60 秒、12 小时租期均通过。单独模拟提前放行和到期仍拒绝两种错误，均被断言检出。
- 主工作区 `artifacts/test-results/` 内的 `2026-12-27T13-22-38-447Z-test` 和 `2026-12-27T13-27-35-803Z-test` 记录两轮完整 `npm test` 通过，每轮 13 个脚本。类型报告为 `2026-12-27T13-22-42-950Z-typecheck`，构建日志为 `artifacts/K47-build.log`，有既有包体提示。
- K47 独立工作树的临时 Edge 测试使用主工作区 5173 服务。首次打开 Studio 时依赖返回 504，重新生成 Vite 缓存后原脚本通过，覆盖桌面、移动、平板和合成迁移。两次报告位于该工作树的 `artifacts/test-results/`，目录分别为 `2026-12-27T13-21-57-890Z-browser-explore-persistence` 和 `2026-12-27T13-26-11-238Z-browser-explore-persistence`。
- K48 隔离夹具后，在集成基线 `fe9a390` 运行 `node scripts/project-state-regression.cjs`，退出码 0。

## K48–K50 · 2026-12-27 · 多会话本地整合验证

- npm test 增加 node scripts/parallel-regression.cjs，也可单跑 npm run test:parallel。临时独立 Git 仓库，三进程抢占含中文、大小写和分隔符差异的文件，两任务成功。验证错会话、错分支、越界、待审重叠、依赖、提交变动、自审和错误证据的拒绝。验证独立端口、暂停与释放后恢复、退回重审、合入失败后修订、模拟 Git 已推进但共享状态未落盘的恢复、双任务整合和镜像显式发布。原租约测试先验证真实状态，再在固定夹具上运行，不依赖 K01/K09 未来生命周期。
- 真实两个 Codex 执行会话从 9f4d8a9 开发 K49、K50，端口 5200 和 5201。K49 验收期间真实分发受到阻断。K50 已占用端口返回 D_environment_port_conflict，原服务保留；默认沙箱中 Edge Runtime.enable 超时，使用本地隔离配置复验。K50 工作树 artifacts/test-results 下 2026-12-27T13-33-43-264Z-media-fixture、13-33-52-794Z-browser-explore-persistence、13-35-06-063Z-browser-explore-polish 均为 exit 0。
- 集成目录 fe9a390 默认 5173 解析正确，独立 5286 的 13-37-26-238Z-media-fixture 和 13-38-05-211Z-browser-explore-persistence 通过。覆盖模拟 Dexie v10→v11、桌面、390、320、820、844 视口。K48 工作树在 5287 用 scripts/dev.cjs 启动，临时 Edge 下 memory-playback 与 showcase-playback 通过，见 artifacts/K48-port-1798378945563、artifacts/visual/replay-1798378972755。
- 主目录 0b9fc61 的 artifacts/test-results/2026-12-27T13-45-48-082Z-test、13-46-40-155Z-typecheck、13-46-59-135Z-context 均 exit 0。npm run build -- --outDir artifacts/K48-integrated-build 通过，日志 artifacts/K48-integrated-build.log，有包体警告。未全跑旧版每一支页面冒烟、实体 Android、生产服务或远程 CI。按各自模块风险继续验收。
