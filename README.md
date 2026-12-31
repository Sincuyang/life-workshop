# 人生工坊 · Life Workshop

在时间轴和主题画布上记录个人经历，使用素材、照片和结构化模板复用内容。此仓库包含 Web、PWA、Capacitor Android 和可选同步 Worker。

## Android 下载

**[下载 Android 0.4.3 APK（5.85 MiB）](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.3/LifeWorkshop-0.4.3-mobile-debug.apk)** · [SHA-256 校验文件](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.3/LifeWorkshop-0.4.3-mobile-debug.apk.sha256) · [本版说明](https://github.com/Sincuyang/life-workshop/releases/tag/v0.4.3)

2026-12-31 · Android 6.0 及以上 · 版本号 0.4.3（6） · Debug 体验包

### 从手机相册直接导入

在「资料库 → 相册与时间线」打开或新建相册，点「从手机相册导入」多选照片。电脑上点「从本机导入照片」。照片同时进入资料库，重复照片共用原件。若原件已入库但未加入相册，点「重试加入相册」即可。

### 自己决定哪些照片出现在时间线上

导入默认不创建事件。在导入结果或单张预览中点「显示在时间线」，可以新建记录、加入已有记录，或按拍摄日分组到独立时间线。

### 批量整理照片

在「资料库 → 导入整理」按月份查看本次导入的素材，选中后可以同时加入多个相册、添加标签和设置分类。

在「资料库 → 相册与时间线」新建相册，可手动选片、按条件自动收录，或跟随一条时间线。单独从相册排除照片后，仍可恢复收录。手动相册支持跨页排序。

### 安装与升级

**安装前请先备份数据和附件。** 下载 `LifeWorkshop-0.4.3-mobile-debug.apk` 后打开安装。此包与 0.4.2 使用相同的应用 ID 和签名证书。若系统提示签名冲突，请保留原应用，避免卸载导致本地记录丢失。独立 K111 预览包的数据不会自动合并。

[上一版 0.4.2 APK](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.2/LifeWorkshop-0.4.2-mobile-debug.apk) · [0.4.1 APK](https://github.com/Sincuyang/life-workshop/releases/download/v0.4.0/LifeWorkshop-0.4.1-mobile-debug.apk) · [全部历史版本](https://github.com/Sincuyang/life-workshop/releases)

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

