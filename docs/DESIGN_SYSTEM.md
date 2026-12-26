# 设计系统

维护现有视觉的参考。下列“现状”可由源码核对，“验收”是后续改动的检查要求。业务手势见 [INTERACTION](INTERACTION.md)。

## 现状

- `src/index.css` 定义 :root、.dark、HSL 变量及画布工具条，`tailwind.config.ts` 映射语义色。页面优先 bg-background、bg-card、text-foreground、text-muted-foreground、border 与 primary。SVG 使用 hsl(var(--foreground)) 等。--radius 当前 0.7rem，不代表所有组件统一圆角。
- 全局为系统无衬线中文回退。`src/components/ui/button.tsx` 和 `dialog.tsx` 提供基础控件；Market、Studio 与 Assistant 有局部 CSS 和专用组件，扩展时保持作用域。图标以 Lucide 为主，活动使用 emoji。应用图标源入口 index.html、AppShell、public/pwa、manifest 和 Android mipmap，缓存名检查 public/service-worker.js。
- 时间轴日期采用 `RoundDate.tsx` 自绘数字和月日字形，年份和小时仍用文字，不能用该字形绘制通用中文。横轴浅底标签与刻度由 TimelineScaleOverlay 输出，竖向日标题由 VerticalTimeline 输出。文字缩放密度由 adaptiveScale 决定。
- `EventCard.tsx` 区分纯图片、图文、普通文字与特殊事件。普通样式看 CardArt、cardArt.css、cardTints 和 presentations；专项样式看 BondCard、IdentityCard、LifeCard、MaterialCard、SpecialEventCards。保持纯图完整可见，模板预览与实卡都要看。
- `CardLinks.tsx` 在屏幕坐标下用普通 2.25 px、选中 3.5 px 线、背景描边和圆点。浅深色成对，选中最后绘制。日期节点由刻度层绘制。`StudioLine.tsx` 属于独立创作主题，不能把参数直接当主轴坐标。

## 后续验收

对照同尺寸、同相机、同内容的前后截图。检查亮暗色、空态、长中文、图片未加载、选中和遮挡、触屏底部安全区、键盘焦点。紧凑按钮保证有可点击空间与可读名称，不能只靠颜色区分状态。新样式优先局部复用现有变量，跨页面变更需先说明范围与回退。禁止顺手换全局字体、主题、间距或重画所有卡片。

