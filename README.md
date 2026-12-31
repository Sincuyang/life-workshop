# 人生工坊 · Life Workshop

在时间轴和主题画布上记录个人经历，使用素材、照片和结构化模板复用内容。此仓库包含 Web、PWA、Capacitor Android 和可选同步 Worker。

## Android 下载

**[下载 Android 0.4.1 APK（5.84 MiB）](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.1-mobile-debug.apk)** · [SHA-256 校验文件](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.1-mobile-debug.apk.sha256) · [更新说明与历史版本](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.0)

v0.4.1（4） · 2026-12-30 · Android 6.0 及以上 · Debug 体验包

手机和平板的时间线编辑、展示都使用右侧工具栏。点「导航」切换页面或定位日期，点「全屏」收起全部工具，轻点空白处或按返回键恢复。记录页将菜单与日历、卡片切换放在同一行。

安装时请确认文件名为 `LifeWorkshop-0.4.1-mobile-debug.apk`。此包追加在原 v0.4.0 发布页，Android 系统显示的应用版本为 0.4.1。

覆盖安装前请先备份数据和附件。若系统提示签名冲突，请保留原应用和本地数据。

## 让不同模型接手

**协作者从 [AGENTS.md](AGENTS.md) 和 [当前状态](docs/CURRENT_STATE.md) 开始。** 文档与七项技能的完整索引在 AGENTS。任何模型都能直接读取 Markdown。若只想运行程序，按下列步骤操作。

在项目根打开新会话。能发现仓库技能的客户端可以点名 $lw-timeline 或 $lw-bugfix。若没有技能选择器，直接给它任务和以下指令。

> 工作目录是 life-workshop 仓库。先读 AGENTS.md、docs/CURRENT_STATE.md，按任务选择相关文档与 SKILL.md。先列出影响和允许改的文件，再按授权执行。完成后给出测试证据并更新记忆。没有仓库读取权限时，请列出缺少的文件，不要假定已经读取。

辅助模型任务示例：仅审查 scripts/zoom-visibility-smoke.ps1 与 CardLinks 的断言差异，只读，输出证据和修复建议。集成人负责决定是否修改与验证。跨机器需先同步本次新增文件，包含隐藏的 .agents 目录。

## 本地启动

在含 package.json 的 Git 根执行。使用满足本地 Vite 和 Capacitor 引擎声明的 Node，建议 Node 22.13+ 的 22.x。Windows PowerShell 遇脚本策略可将 npm 写为 npm.cmd。先检查 `node -v`、`npm -v`、`npm ls --depth=0`。已有匹配依赖直接复用；仅在新副本安装时用 `npm ci`，该命令会重建 node_modules。

```sh
npm run dev
```

打开终端实际输出的地址，默认 [本地时间轴](http://127.0.0.1:5173/timeline)。端口不同会改变浏览器存储来源。不要直接双击项目 index.html。刷新子路由需要服务器回退到 index.html。历史单文件预览使用独立打包方式，不等于标准构建，移动或换名后不能假定共享数据。

## 常用命令

| 命令 | 用途 |
|---|---|
| `node scripts/context.cjs bug timeline` | 按任务列出要读的路径 |
| `node scripts/context.cjs audit` | 扫描源码、静态引用与冒烟选择器。追加 `--map` 看依赖明细 |
| `node scripts/context.cjs check` | 检查文档、技能、路径、路由和数据版本标记 |
| `npm test` / `npm run typecheck` | 逻辑回归 / TypeScript 构建检查 |
| `npm run build` / `npm run preview` | 输出 dist / 预览已有构建 |
| `npm run android:sync` / `npm run android:debug` | 构建并写入原生工程 / 进一步执行 Gradle，需要 Android SDK 与匹配 JDK |

默认无需云端。同步部署另见 [Worker 说明](cloudflare-sync/README.md)，其中远程命令不属于本地启动。备份包含私人内容，只在隔离测试库验证恢复。测试层次、环境限制与视觉对照见 [TESTING](docs/TESTING.md)。

