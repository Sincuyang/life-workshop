import type { TimelineEvent } from "../types";
import { eventPolicy, type EventPolicyFields as Fields } from "../lib/eventPolicy";
import { useTodayKey } from "../lib/useTodayKey";

export const policyNames = {
  agenda: { auto: "自动", include: "手动加入", exclude: "手动排除" },
  archive: { memory: "回忆型", ordinary: "普通型", hidden: "隐藏型" },
  status: { pending: "待确认", occurred: "已发生", notOccurred: "未发生", cancelled: "已取消" },
};

type Draft = Fields & Pick<TimelineEvent, "date" | "eventType" | "specialConfig">;

function agendaHint(value: Draft, policy: ReturnType<typeof eventPolicy>) {
  if (policy.phase === "invalid") return "请核对日期和选项。";
  if (policy.hidden) return "已暂停展示，原安排选择保留。";
  if (policy.conflict) return "未来的事件需改为待确认或更正日期。";
  if (value.agendaPreference === "exclude") return "不在首页安排中提醒，仍可在全部事件中查看。";
  if (policy.agenda) return value.eventType === "anniversary" && value.specialConfig?.yearly ?
    `下次提醒在 ${policy.nextDate}，原纪念日保持不变。` : "在首页显示，改期后保留此选择。";
  if (policy.overdue) return "已经过期，在首页待确认中处理。";
  if (policy.phase === "past") return "选择已保留，已过期的事件不再列入安排。";
  if (policy.legacy && !value.occurrenceStatus && !value.specialConfig?.completed) return "旧记录沿用原规则，可手动加入。";
  return "当前状态暂停提醒，安排选择保留。";
}

export function EventPolicySummary({ event, onEdit }: { event: TimelineEvent; onEdit: () => void }) {
  const policy = eventPolicy(event, useTodayKey());
  return <button type="button" data-policy-summary onClick={onEdit}
    className="grid w-full gap-1 rounded-xl border bg-background p-3 text-left text-xs hover:bg-accent">
    <span className="flex justify-between gap-2 font-medium">安排与回忆<span className="text-primary">调整</span></span>
    <span>{event.occurrenceStatus ? policyNames.status[event.occurrenceStatus] : "旧记录未标注"} · {policyNames.archive[event.archivePolicy ?? "memory"]} · {policyNames.agenda[event.agendaPreference ?? "auto"]}</span>
    <span className="leading-5 text-muted-foreground">{agendaHint(event, policy)}</span>
  </button>;
}

export function EventPolicyFields({ value, onChange }: { value: Draft; onChange: (patch: Fields) => void }) {
  const today = useTodayKey();
  const policy = eventPolicy(value, today);
  const preference = value.agendaPreference ?? "auto";
  const archive = value.archivePolicy ?? "memory";
  const status = value.occurrenceStatus;
  const canConfirm = policy.phase === "past" || policy.phase === "current";
  const checked = preference === "include" || preference === "auto" && policy.agenda;
  const selectClass = "h-11 min-w-0 rounded-lg border bg-background px-2 text-sm font-normal focus:ring-2 focus:ring-ring";
  return <fieldset data-policy-fields className="grid min-w-0 gap-3 rounded-xl border bg-secondary/30 p-3 text-sm">
    <legend className="px-1 font-medium">安排与回忆</legend>
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 font-medium">
          <input type="checkbox" data-policy-agenda className="h-5 w-5 accent-[hsl(var(--primary))]" checked={checked}
            onChange={e => onChange({ agendaPreference: e.target.checked ? "include" : "exclude" })}/>
          加入近期安排
        </label>
        <select data-policy-preference aria-label="近期安排偏好" className={selectClass} value={preference}
          onChange={e => onChange({ agendaPreference: e.target.value as Fields["agendaPreference"] })}>
          <option value="auto">{preference === "auto" ? "自动" : "恢复自动"}</option>
          <option value="include">手动加入</option>
          <option value="exclude">手动排除</option>
        </select>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground" aria-live="polite">{agendaHint(value, policy)}</p>
    </div>
    <div className="grid grid-cols-2 gap-3">
      <label className="grid min-w-0 gap-1 text-xs font-medium">过去后如何显示
        <select className={selectClass} data-policy-archive value={archive}
          onChange={e => onChange({ archivePolicy: e.target.value as Fields["archivePolicy"] })}>
          <option value="memory">回忆型</option>
          <option value="ordinary">普通型</option>
          <option value="hidden">隐藏型</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs font-medium">实际状态
        <select className={selectClass} data-policy-status value={status ?? ""}
          onChange={e => onChange({ occurrenceStatus: e.target.value as Fields["occurrenceStatus"] })}>
          {!status && <option value="" disabled>旧记录未标注</option>}
          <option value="pending">待确认</option>
          <option value="occurred" disabled={!canConfirm}>已发生</option>
          <option value="notOccurred" disabled={!canConfirm}>未发生</option>
          <option value="cancelled">已取消</option>
        </select>
      </label>
    </div>
    <p className="text-xs leading-5 text-muted-foreground" aria-live="polite">
      {archive === "hidden" ? "仅在全部事件中管理，记录和素材完整保留。" :
        archive === "ordinary" ? "过期后保留在全部事件中，不进入过去时间轴或自动回忆。" :
          status === "occurred" ? "已确认发生，结束后可在时间轴和自动回忆中重温。" :
            "只有确认已发生的记录才会进入自动回忆。"}
    </p>
    {canConfirm && (!status || status === "pending") &&
      <button type="button" data-record-occurred className="min-h-11 rounded-lg bg-accent px-3 font-medium text-accent-foreground"
        onClick={() => onChange({ occurrenceStatus: "occurred" })}>记录已发生</button>}
    {(policy.conflict || status === "cancelled" || status === "notOccurred") &&
      <button type="button" data-record-replan className="min-h-11 rounded-lg bg-accent px-3 font-medium text-accent-foreground"
        onClick={() => onChange({ occurrenceStatus: "pending" })}>改为待确认并重新计划</button>}
  </fieldset>;
}
