import { X } from "lucide-react";

function focusLabel(value: number) {
  if (value < 0.25) return "较分散";
  if (value < 0.5) return "一般";
  if (value < 0.75) return "较专注";
  return "高度专注";
}

export function EventFocusPicker({ value, onChange }: { value?: number; onChange: (value?: number) => void }) {
  const percent = value === undefined ? 50 : Math.round(value * 100);
  return <section data-focus-picker className="grid gap-2 rounded-xl border bg-background p-3">
    <div className="flex items-center justify-between gap-3">
      <div><span className="text-sm font-medium">专注度</span><span className="ml-2 text-[10px] text-muted-foreground">可选，只用于描述性统计</span></div>
      {value === undefined ? <span className="text-[10px] text-muted-foreground">未记录</span> : <div className="flex items-center gap-1.5"><strong className="text-xs text-primary">{percent}% · {focusLabel(value)}</strong><button type="button" onClick={() => onChange(undefined)} className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-secondary" title="清除专注度"><X className="h-3 w-3"/></button></div>}
    </div>
    <input aria-label="事件专注度" data-focus-score-slider type="range" min="0" max="100" step="5" value={percent} onChange={(event) => onChange(Number(event.target.value) / 100)} className="h-8 w-full accent-[hsl(var(--primary))]" />
    <div className="flex justify-between text-[9px] text-muted-foreground"><span>分散 0%</span><span>一般 50%</span><span>专注 100%</span></div>
  </section>;
}
