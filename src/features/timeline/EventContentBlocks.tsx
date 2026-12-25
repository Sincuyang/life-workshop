import { useState } from "react";
import { Blocks, ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "../../store";
import type { ContentBlock, ContentBlockType } from "../../types";
import { Button } from "../../components/ui/button";

const labels: Record<ContentBlockType, string> = { text: "文字记录", location: "地点", people: "参与者", checklist: "清单 / 步骤", expense: "消费记录", rating: "评分", link: "外部链接" };
const inputClass = "h-8 w-full rounded-md border bg-card px-2 text-[11px] outline-none focus:ring-2 focus:ring-ring";

export function EventContentBlocks({ eventId }: { eventId: string }) {
  const { contentBlocks, addBlock, updateBlock, deleteBlock, moveBlock } = useAppStore();
  const [type, setType] = useState<ContentBlockType>("text");
  const blocks = contentBlocks.filter((block) => block.eventId === eventId && !block.migratedNodeId).sort((a, b) => a.order - b.order);

  function save(block: ContentBlock, patch: Record<string, unknown>) {
    void updateBlock(block.id, { ...block.content, ...patch });
  }

  return (
    <section className="rounded-lg border bg-background p-3" data-content-blocks>
      <div className="mb-2 flex items-center justify-between"><span className="flex items-center gap-1.5 text-xs font-medium"><Blocks className="h-3.5 w-3.5 text-primary" />事件内容 DIY</span><span className="text-[10px] text-muted-foreground">{blocks.length} 个模块</span></div>
      <div className="space-y-2">
        {blocks.map((block, index) => <div key={block.id} data-block-id={block.id} data-block-type={block.type} className="rounded-lg border bg-card p-2.5">
          <div className="mb-2 flex items-center gap-1"><strong className="flex-1 text-[11px] font-medium">{labels[block.type]}</strong><span className="text-[9px] text-muted-foreground">#{index + 1}</span><button title="上移模块" disabled={index === 0} onClick={() => void moveBlock(block.id, -1)} className="rounded p-1 text-muted-foreground hover:bg-secondary disabled:opacity-25"><ChevronUp className="h-3 w-3" /></button><button title="下移模块" disabled={index === blocks.length - 1} onClick={() => void moveBlock(block.id, 1)} className="rounded p-1 text-muted-foreground hover:bg-secondary disabled:opacity-25"><ChevronDown className="h-3 w-3" /></button><button data-delete-block title="删除模块" onClick={() => void deleteBlock(block.id)} className="rounded p-1 text-destructive hover:bg-destructive/10"><Trash2 className="h-3 w-3" /></button></div>
          {block.type === "text" && <textarea defaultValue={String(block.content.text ?? "")} onBlur={(e) => save(block, { text: e.target.value })} placeholder="写下这件事的详细记录…" className="min-h-20 w-full resize-y rounded-md border bg-background px-2 py-1.5 text-[11px] leading-5 outline-none" />}
          {block.type === "location" && <div className="grid gap-1.5"><input defaultValue={String(block.content.name ?? "")} onBlur={(e) => save(block, { name: e.target.value })} placeholder="地点名称" className={inputClass} /><input defaultValue={String(block.content.address ?? "")} onBlur={(e) => save(block, { address: e.target.value })} placeholder="地址或补充位置" className={inputClass} /></div>}
          {block.type === "people" && <input defaultValue={String(block.content.names ?? "")} onBlur={(e) => save(block, { names: e.target.value })} placeholder="参与者，逗号分隔" className={inputClass} />}
          {block.type === "checklist" && <textarea defaultValue={(Array.isArray(block.content.items) ? block.content.items : []).map((item) => typeof item === "string" ? item : String((item as { text?: string }).text ?? "")).join("\n")} onBlur={(e) => save(block, { items: e.target.value.split("\n").map((text, id) => ({ id, text: text.trim(), done: false })).filter((item) => item.text) })} placeholder="每行一个步骤或清单项" className="min-h-20 w-full resize-y rounded-md border bg-background px-2 py-1.5 text-[11px] leading-5 outline-none" />}
          {block.type === "expense" && <div className="grid grid-cols-[1fr_72px] gap-1.5"><input type="number" min="0" step="0.01" defaultValue={Number(block.content.amount ?? 0)} onBlur={(e) => save(block, { amount: Number(e.target.value) })} placeholder="金额" className={inputClass} /><select defaultValue={String(block.content.currency ?? "CNY")} onBlur={(e) => save(block, { currency: e.target.value })} className={inputClass}><option>CNY</option><option>USD</option><option>JPY</option><option>EUR</option></select><input defaultValue={String(block.content.note ?? "")} onBlur={(e) => save(block, { note: e.target.value })} placeholder="消费说明（可选）" className={`${inputClass} col-span-2`} /></div>}
          {block.type === "rating" && <div className="grid grid-cols-[90px_1fr] gap-1.5"><select defaultValue={String(block.content.score ?? 5)} onBlur={(e) => save(block, { score: Number(e.target.value) })} className={inputClass}>{[1, 2, 3, 4, 5].map((score) => <option key={score} value={score}>{score} 星</option>)}</select><input defaultValue={String(block.content.note ?? "")} onBlur={(e) => save(block, { note: e.target.value })} placeholder="评分说明" className={inputClass} /></div>}
          {block.type === "link" && <div className="grid gap-1.5"><input defaultValue={String(block.content.title ?? "")} onBlur={(e) => save(block, { title: e.target.value })} placeholder="链接标题" className={inputClass} /><input type="url" defaultValue={String(block.content.url ?? "")} onBlur={(e) => save(block, { url: e.target.value })} placeholder="https://…" className={inputClass} /></div>}
        </div>)}
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-1.5"><select aria-label="新增内容组件类型" data-block-type-select value={type} onChange={(e) => setType(e.target.value as ContentBlockType)} className={inputClass}>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><Button data-add-block size="sm" variant="secondary" className="h-8 px-2 text-[11px]" onClick={() => void addBlock(eventId, type)}><Plus className="h-3 w-3" />添加内容</Button></div>
    </section>
  );
}
