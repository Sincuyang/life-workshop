---
name: lw-timeline
description: 当改动缩放、平移、拖拽、定位、刻度、连接线、活动聚合或时间轴筛选时使用。
---

# 时间轴开发

## 触发

当改动缩放、平移、拖拽、定位、刻度、连接线、活动聚合或时间轴筛选时使用。

## 步骤

1. 定位 TimelineCanvas 对应处理函数，列出输入坐标系、变换、写入和消费图层。记录日期、方向、固定尺寸、聚合、缩放和 pan。
2. 在 coords 还原点位。日期用本地日期 helpers，屏幕事件先减 viewport 矩形偏移。区分相机 zoom、cardVisualScale 和屏幕 scale。
3. 核对 beginPan、beginCardDrag、beginNodeTimeDrag、beginResize 中相关路径。对照移动阈值、松开、取消及持久化。
4. 检查 CardLinks 起终点、TimelineScaleOverlay 的刻度唯一性及 TimelineSvg 命中。运行 npm test、node scripts/timeline-contracts.cjs，再按 TESTING 实测交互。

## 约束

以今天为中心的四档和自然月含义不同。任何投影变更先写数值例，考虑边界约束与双指中点。

## 验收

给出日期往返、选中与普通线宽、拖动后日期和刷新结果；覆盖窄屏及桌面，未跑的单列。

## 禁止

禁止在多层重复画刻度、用固定像素偏移掩盖坐标错位、因调整视觉改变已存日期或用户位置。

参考 [项目入口](../../../AGENTS.md) 和 [专题文档](../../../docs/INTERACTION.md)。

