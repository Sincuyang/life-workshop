---
name: lw-responsive
description: 当涉及手机、平板、窄桌面、横竖切换、触摸手势、PWA 或 Android 壳时使用。
---

# 跨平台操作

## 触发

当涉及手机、平板、窄桌面、横竖切换、触摸手势、PWA 或 Android 壳时使用。

## 步骤

1. 标注物理设备、CSS 视口、DPR、pointer、横竖方向与保存的布局设置。检查 useCoarsePointer 两种调用。
2. 按任务检查 AppShell、MobileTimelineControls、VerticalTimeline、TimelineCanvas 和局部 CSS。测试点按、滚动、拖放、双指、弹窗和返回。
3. 对比 390×844、844×390、767/768 分界与桌面。真实软键盘、安全区和系统返回缺设备时单列。
4. 涉及安装包再检查 main.tsx 原生分支、manifest、service-worker、Capacitor webDir 和 Android 版本。

## 约束

浏览器窄屏、触控模拟、PWA 和 Android 实测分开记。没有发包授权仅检查源码和 Web 构建。

## 验收

无意外页面横滚，控件可达，旋转后选中与草稿状态符合任务，给出设备矩阵和截图路径。

## 禁止

禁止仅依据 UA 或宽度断言真机通过，禁止为测试卸载用户应用或清空主浏览器。

参考 [项目入口](../../../AGENTS.md) 和 [专题文档](../../../docs/TESTING.md)。

