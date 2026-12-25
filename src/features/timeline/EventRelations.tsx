import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Link2, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "../../store";
import type { RelationTargetType, RelationType } from "../../types";
import { Button } from "../../components/ui/button";

const relationLabels: Record<RelationType, string> = { related: "相关", participates: "参与", belongs: "属于", evidence: "证明", place: "地点", outcome: "成果" };

export function EventRelations({ eventId }: { eventId: string }) {
  const { events, collections, contentRelations, addRelation, deleteRelation } = useAppStore();
  const [targetType, setTargetType] = useState<RelationTargetType>("event");
  const [targetId, setTargetId] = useState("");
  const [relationType, setRelationType] = useState<RelationType>("related");
  const [note, setNote] = useState("");
  const targets = targetType === "event" ? events.filter((event) => event.id !== eventId) : collections;

  useEffect(() => {
    if (!targets.some((item) => item.id === targetId)) setTargetId(targets[0]?.id ?? "");
  }, [targetType, eventId, events.length, collections.length]);

  const outgoing = contentRelations.filter((relation) => relation.sourceEventId === eventId);
  const incoming = contentRelations.filter((relation) => relation.targetType === "event" && relation.targetId === eventId);

  function targetTitle(type: RelationTargetType, id: string) {
    return type === "event" ? events.find((event) => event.id === id)?.title : collections.find((collection) => collection.id === id)?.name;
  }

  async function add() {
    if (!targetId) return;
    await addRelation(eventId, targetType, targetId, relationType, note);
    setNote("");
  }

  return (
    <section className="rounded-lg border bg-background p-3" data-relations-panel>
      <div className="mb-2 flex items-center justify-between"><span className="flex items-center gap-1.5 text-xs font-medium"><Link2 className="h-3.5 w-3.5 text-primary" />内容关联</span><span className="text-[10px] text-muted-foreground">{outgoing.length + incoming.length} 条</span></div>
      {(outgoing.length > 0 || incoming.length > 0) && <div className="mb-3 space-y-1.5">
        {outgoing.map((relation) => <div key={relation.id} data-relation-id={relation.id} className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-[11px]"><ArrowUpRight className="h-3 w-3 shrink-0 text-primary" /><span className="min-w-0 flex-1"><strong className="font-medium">{relationLabels[relation.relationType]}</strong> · {targetTitle(relation.targetType, relation.targetId) ?? "目标已删除"}<span className="block truncate text-[9px] text-muted-foreground">{relation.note || `关联到${relation.targetType === "event" ? "事件" : "栏目"}`}</span></span><button data-delete-relation={relation.id} onClick={() => void deleteRelation(relation.id)} className="rounded p-1 text-destructive hover:bg-destructive/10"><Trash2 className="h-3 w-3" /></button></div>)}
        {incoming.map((relation) => <div key={relation.id} data-relation-id={relation.id} data-incoming="true" className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-[11px]"><ArrowDownLeft className="h-3 w-3 shrink-0 text-primary" /><span className="min-w-0 flex-1"><strong className="font-medium">被关联</strong> · {targetTitle("event", relation.sourceEventId) ?? "来源已删除"}<span className="block truncate text-[9px] text-muted-foreground">对方标记：{relationLabels[relation.relationType]}{relation.note ? ` · ${relation.note}` : ""}</span></span><button data-delete-relation={relation.id} onClick={() => void deleteRelation(relation.id)} className="rounded p-1 text-destructive hover:bg-destructive/10"><Trash2 className="h-3 w-3" /></button></div>)}
      </div>}
      <div className="grid grid-cols-2 gap-1.5">
        <select aria-label="关联目标类型" data-relation-target-type value={targetType} onChange={(e) => { const next = e.target.value as RelationTargetType; setTargetType(next); setTargetId(""); }} className="h-8 rounded-md border bg-card px-2 text-[10px] outline-none"><option value="event">关联事件</option><option value="collection">关联栏目</option></select>
        <select aria-label="关联目标" data-relation-target value={targetId} onChange={(e) => setTargetId(e.target.value)} className="h-8 min-w-0 rounded-md border bg-card px-2 text-[10px] outline-none">{targets.map((item) => <option key={item.id} value={item.id}>{"title" in item ? item.title : item.name}</option>)}</select>
        <select aria-label="关联语义" data-relation-type value={relationType} onChange={(e) => setRelationType(e.target.value as RelationType)} className="h-8 rounded-md border bg-card px-2 text-[10px] outline-none">{(Object.keys(relationLabels) as RelationType[]).map((type) => <option key={type} value={type}>{relationLabels[type]}</option>)}</select>
        <input aria-label="关联备注" data-relation-note value={note} onChange={(e) => setNote(e.target.value)} placeholder="可选备注" className="h-8 min-w-0 rounded-md border bg-card px-2 text-[10px] outline-none" />
      </div>
      <Button data-add-relation size="sm" variant="secondary" className="mt-1.5 h-8 w-full text-[11px]" onClick={() => void add()}><Plus className="h-3 w-3" />添加内容关联</Button>
    </section>
  );
}
