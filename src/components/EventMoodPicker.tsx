import { X } from "lucide-react";
import type { EventMood } from "../types";
import { eventMoodPresets } from "../features/timeline/eventMoods";

export function EventMoodPicker({
  value,
  onChange,
}: {
  value?: EventMood;
  onChange: (mood?: EventMood) => void;
}) {
  return <section data-mood-picker className="grid gap-2 rounded-xl border bg-background p-3">
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-sm font-medium">此刻心情</span>
        {value && <span data-selected-mood className="truncate text-[11px] text-muted-foreground"><span className="mr-1 text-base" aria-hidden="true">{value.emoji}</span>{value.label}</span>}
      </div>
      {value ? <button type="button" data-clear-mood onClick={() => onChange(undefined)} className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] text-muted-foreground hover:bg-secondary"><X className="h-3 w-3"/>清除</button> : <span className="text-[10px] text-muted-foreground">可选，点击黄脸即可标记</span>}
    </div>
    <div className="scrollbar-thin flex gap-2 overflow-x-auto pb-1" role="group" aria-label="选择事件心情">
      {eventMoodPresets.map((mood) => {
        const selected = value?.id === mood.id;
        return <button
          key={mood.id}
          type="button"
          data-mood-option={mood.id}
          aria-pressed={selected}
          aria-label={`${mood.label} ${mood.emoji}`}
          title={mood.label}
          onClick={() => onChange(selected ? undefined : mood)}
          className={`flex min-w-[54px] shrink-0 flex-col items-center gap-1 rounded-xl border px-2 py-1.5 transition ${selected ? "border-amber-400 bg-amber-50 text-amber-950 shadow-[0_0_0_2px_rgba(251,191,36,.18)] dark:bg-amber-400/15 dark:text-amber-100" : "bg-card text-muted-foreground hover:border-amber-300 hover:bg-amber-50/60"}`}
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-amber-100 text-[21px] leading-none shadow-inner shadow-amber-200/70 dark:bg-amber-300/20" aria-hidden="true">{mood.emoji}</span>
          <span className="text-[9px] font-medium">{mood.label}</span>
        </button>;
      })}
    </div>
  </section>;
}
