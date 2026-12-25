import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ContentFieldDefinition, ContentFieldType } from "../../types";
import { Button } from "../../components/ui/button";

const typeLabels: Record<ContentFieldType, string> = {
  text: "文本",
  number: "数字",
  rating: "评分",
  link: "链接",
  boolean: "开关",
};

const inputClass = "h-9 w-full rounded-lg border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring";

export function FieldControl({
  field,
  value,
  onCommit,
  compact = false,
}: {
  field: ContentFieldDefinition;
  value: unknown;
  onCommit: (value: unknown) => void;
  compact?: boolean;
}) {
  const className = compact ? "h-8 w-full rounded-md border bg-card px-2 text-[11px] outline-none focus:ring-2 focus:ring-ring" : inputClass;
  if (field.type === "boolean") {
    return <label className="flex h-9 items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(value)} onChange={(event) => onCommit(event.target.checked)} /><span>{value ? "已开启" : "未开启"}</span></label>;
  }
  if (field.type === "rating") {
    return <select defaultValue={String(Number(value ?? 5))} onChange={(event) => onCommit(Number(event.target.value))} className={className}>{[1, 2, 3, 4, 5].map((score) => <option key={score} value={score}>{score} 星</option>)}</select>;
  }
  if (field.type === "number") {
    return <input type="number" defaultValue={Number(value ?? 0)} onBlur={(event) => onCommit(Number(event.target.value))} className={className} />;
  }
  if (field.type === "link") {
    return <input type="url" defaultValue={String(value ?? "")} placeholder={field.placeholder ?? "https://…"} onBlur={(event) => onCommit(event.target.value.trim())} className={className} />;
  }
  return <input defaultValue={String(value ?? "")} placeholder={field.placeholder} onBlur={(event) => onCommit(event.target.value)} className={className} />;
}

export function ContentFieldEditor({
  fields,
  values,
  onValue,
  onDelete,
  onAdd,
  title = "自定义字段",
  compact = false,
}: {
  fields: ContentFieldDefinition[];
  values: Record<string, unknown>;
  onValue: (fieldId: string, value: unknown) => void;
  onDelete: (fieldId: string) => void;
  onAdd: (label: string, type: ContentFieldType) => void;
  title?: string;
  compact?: boolean;
}) {
  const [label, setLabel] = useState("");
  const [type, setType] = useState<ContentFieldType>("text");

  function add() {
    if (!label.trim()) return;
    onAdd(label.trim(), type);
    setLabel("");
  }

  return (
    <section className="space-y-2 border-t pt-4" data-content-fields>
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-medium">{title}</h3>
        <span className="text-[10px] text-muted-foreground">{fields.length} 个字段</span>
      </div>
      {fields.length > 0 && <div className="space-y-2.5">
        {fields.map((field) => <div key={field.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <label className="grid gap-1 text-[11px] text-muted-foreground"><span>{field.label}{field.required ? " *" : ""}</span><FieldControl field={field} value={values[field.id]} onCommit={(value) => onValue(field.id, value)} compact={compact} /></label>
          <button type="button" title={`删除字段“${field.label}”`} onClick={() => onDelete(field.id)} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
        </div>)}
      </div>}
      <div className="grid grid-cols-[minmax(0,1fr)_84px_auto] gap-1.5">
        <input value={label} onChange={(event) => setLabel(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} placeholder="新字段名称" className={compact ? "h-8 rounded-md border bg-card px-2 text-[11px] outline-none" : inputClass} />
        <select aria-label="字段类型" value={type} onChange={(event) => setType(event.target.value as ContentFieldType)} className={compact ? "h-8 rounded-md border bg-card px-1.5 text-[11px] outline-none" : inputClass}>{Object.entries(typeLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
        <Button type="button" size="sm" variant="secondary" className="h-8 px-2 text-[11px]" onClick={add}><Plus className="h-3 w-3" />字段</Button>
      </div>
    </section>
  );
}
