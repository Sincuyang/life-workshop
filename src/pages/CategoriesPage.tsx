import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Tags, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import { Button } from "../components/ui/button";

export function CategoriesPage() {
  const { eventCategories, events, createCategory, updateCategory, deleteCategory, moveCategory } = useAppStore();
  const [name, setName] = useState("");
  const [color, setColor] = useState("#5b83a8");

  async function add() {
    if (!name.trim()) return;
    await createCategory(name, color);
    setName("");
  }

  return (
    <div className="scrollbar-thin h-full overflow-auto"><div className="mx-auto w-full max-w-[900px] px-5 py-7 lg:px-8">
      <div className="mb-5"><h2 className="flex items-center gap-2 text-lg font-semibold"><Tags className="h-5 w-5 text-primary" />事件分类</h2><p className="mt-1 text-sm text-muted-foreground">分类决定事件的主要类型；标签继续用于跨分类主题，事件内容组件不受分类限制。</p></div>
      <div className="mb-5 flex flex-wrap items-end gap-2 rounded-2xl border bg-card p-4"><label className="grid min-w-52 flex-1 gap-1.5 text-xs font-medium">新分类名称<input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void add(); }} placeholder="例如：摄影、运动、美食探店" className="h-9 rounded-lg border bg-background px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-ring" /></label><label className="grid gap-1.5 text-xs font-medium">颜色<input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-14 rounded-lg border bg-background p-1" /></label><Button data-add-category onClick={() => void add()}><Plus className="h-4 w-4" />添加分类</Button></div>
      <div className="overflow-hidden rounded-xl border bg-card">
        {[...eventCategories].sort((a, b) => a.sortOrder - b.sortOrder).map((category, index) => {
          const count = events.filter((event) => event.categoryId === category.id || (!event.categoryId && event.category === category.name)).length;
          const protectedCategory = category.id === "cat_uncategorized" || category.name === "未分类";
          return <div key={category.id} data-category-id={category.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${index ? "border-t" : ""}`}>
            <input aria-label="分类颜色" type="color" value={category.color} onChange={(e) => void updateCategory(category.id, { name: category.name, color: e.target.value })} className="h-8 w-9 cursor-pointer rounded-md border bg-background p-1" />
            <input aria-label="分类名称" defaultValue={category.name} disabled={protectedCategory} onChange={(e) => { const value = e.target.value.trim(); if (value && value !== category.name) void updateCategory(category.id, { name: value, color: category.color }); }} className="h-9 min-w-32 flex-1 rounded-lg border bg-background px-3 text-sm font-medium outline-none disabled:opacity-65" />
            <span className="min-w-16 text-center text-xs text-muted-foreground">{count} 个事件</span>
            <div className="flex items-center gap-1"><button title="上移" disabled={index === 0} onClick={() => void moveCategory(category.id, -1)} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button><button title="下移" disabled={index === eventCategories.length - 1} onClick={() => void moveCategory(category.id, 1)} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button><button data-delete-category title={protectedCategory ? "未分类为系统保留分类" : "删除后事件移入未分类"} disabled={protectedCategory} onClick={() => { if (window.confirm(`删除分类“${category.name}”？其中 ${count} 个事件会移入未分类。`)) void deleteCategory(category.id); }} className="grid h-8 w-8 place-items-center rounded-md text-destructive hover:bg-destructive/10 disabled:opacity-25"><Trash2 className="h-3.5 w-3.5" /></button></div>
          </div>;
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">分类数量由事件实时统计；修改名称会更新引用它的事件，删除分类不会删除事件内容。</p>
    </div></div>
  );
}
