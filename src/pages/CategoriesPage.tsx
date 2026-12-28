import { useRef, useState } from "react";
import { DEFAULT_CATEGORY_ID } from "../db";
import type { EventCategoryRecord } from "../types";
import { ArrowDown, ArrowUp, Plus, Tags, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import { Button } from "../components/ui/button";

export function CategoriesPage() {
  const { eventCategories, events, createCategory, updateCategory, deleteCategory, moveCategory } = useAppStore();
  const [name, setName] = useState("");
  const [color, setColor] = useState("#5b83a8");

  const [draft, setDraft] = useState<{ id: string; value: string } | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);

  async function saveName(raw: string, category?: EventCategoryRecord) {
    if (writing.current) return;
    const id = category?.id ?? "";
    const value = raw.trim();
    setDraft(null);
    setError(null);
    if (value === category?.name) return;
    const message = !value ? "请输入分类名称。"
      : value === "未分类" ? "“未分类”是系统保留名称，请换一个名称。"
      : eventCategories.some(item => item.id !== id && item.name.trim() === value)
        ? "已有同名分类，请换一个名称。" : "";
    if (message) {
      setError({ id, message });
      return;
    }
    writing.current = true;
    setSaving(true);
    try {
      if (category) await updateCategory(id, { name: value, color: category.color });
      else {
        await createCategory(value, color);
        setName("");
      }
    } catch {
      setError({ id, message: "分类保存失败，请重试。" });
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="scrollbar-thin h-full overflow-auto"><div className="mx-auto w-full max-w-[900px] px-5 py-7 lg:px-8">
      <div className="mb-5"><h2 className="flex items-center gap-2 text-lg font-semibold"><Tags className="h-5 w-5 text-primary" />事件分类</h2><p className="mt-1 text-sm text-muted-foreground">分类决定事件的主要类型；标签继续用于跨分类主题，事件内容组件不受分类限制。</p></div>
      <div className="mb-5 flex flex-wrap items-end gap-2 rounded-2xl border bg-card p-4">
        <label className="grid min-w-52 flex-1 gap-1.5 text-xs font-medium">新分类名称
          <input value={name} disabled={saving} onChange={(e) => {setName(e.target.value); setError(null);}}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229 && !e.repeat) void saveName(name); }}
            placeholder="例如：摄影、运动、美食探店" className="h-9 rounded-lg border bg-background px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-ring" />
        </label>
        <label className="grid gap-1.5 text-xs font-medium">颜色<input type="color" disabled={saving} value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-14 rounded-lg border bg-background p-1" /></label>
        <Button data-add-category disabled={saving} onClick={() => void saveName(name)}><Plus className="h-4 w-4" />添加分类</Button>
        {error?.id === "" && <p role="alert" className="w-full text-xs text-destructive">{error.message}</p>}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        {[...eventCategories].sort((a, b) => a.sortOrder - b.sortOrder).map((category, index) => {
          const count = events.filter((event) => event.categoryId === category.id || (!event.categoryId && event.category === category.name)).length;
          const system = category.id === DEFAULT_CATEGORY_ID;
          const protectedCategory = system || category.name === "未分类";
          return <div key={category.id} data-category-id={category.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${index ? "border-t" : ""}`}>
            <input aria-label="分类颜色" type="color" disabled={saving} value={category.color} onChange={(e) => void updateCategory(category.id, { name: category.name, color: e.target.value })} className="h-8 w-9 cursor-pointer rounded-md border bg-background p-1" />
            <input aria-label="分类名称" disabled={system || saving}
              value={draft?.id === category.id ? draft.value : category.name}
              onChange={e => {
                setDraft({ id: category.id, value: e.target.value });
                setError(null);
              }}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                if (e.key === "Escape") { setDraft(null); setError(null); }
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onBlur={e => { if (draft?.id === category.id) void saveName(e.currentTarget.value, category); }}
              className="h-10 min-w-32 flex-1 rounded-lg border bg-background px-3 text-sm font-medium outline-none focus:ring-2 focus:ring-ring disabled:opacity-65" />
            <span className="min-w-16 text-center text-xs text-muted-foreground">{count} 个事件</span>
            <div className="flex items-center gap-1"><button title="上移" disabled={saving || index === 0} onClick={() => void moveCategory(category.id, -1)} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button><button title="下移" disabled={saving || index === eventCategories.length - 1} onClick={() => void moveCategory(category.id, 1)} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button><button data-delete-category title={protectedCategory ? "未分类为系统保留分类" : "删除后事件移入未分类"} disabled={protectedCategory || saving} onClick={() => { if (window.confirm(`删除分类“${category.name}”？其中 ${count} 个事件会移入未分类。`)) void deleteCategory(category.id); }} className="grid h-8 w-8 place-items-center rounded-md text-destructive hover:bg-destructive/10 disabled:opacity-25"><Trash2 className="h-3.5 w-3.5" /></button></div>
            {error?.id === category.id && <p role="alert" className="w-full text-xs text-destructive">{error.message}</p>}
            {!system && protectedCategory && <p className="w-full text-xs text-muted-foreground">此分类与系统分类同名，请先修改名称。</p>}
          </div>;
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">改名后按回车或移开焦点保存，按 Esc 取消。改名会同步更新关联事件，删除分类会保留事件内容。</p>
    </div></div>
  );
}
