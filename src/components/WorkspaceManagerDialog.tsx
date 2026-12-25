import { useEffect, useState } from "react";
import { FolderKanban, Plus, Settings2, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import type { CollectionType } from "../types";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";

const typeLabels: Record<CollectionType, string> = { timeline: "时间线", life: "人生记录", study: "学习档案", project: "项目档案", travel: "旅行记录" };

export function WorkspaceManagerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { workspaces, collections, events, activeWorkspaceId, activeCollectionId, setActiveWorkspace, setActiveCollection, createWorkspace, updateWorkspace, deleteWorkspace, createCollection, updateCollection, deleteCollection } = useAppStore();
  const activeWorkspace = workspaces.find((item) => item.id === activeWorkspaceId) ?? workspaces[0];
  const [wsName, setWsName] = useState("");
  const [wsDescription, setWsDescription] = useState("");
  const [wsColor, setWsColor] = useState("#3568c9");
  const [newWsName, setNewWsName] = useState("");
  const [newWsDescription, setNewWsDescription] = useState("");
  const [newWsColor, setNewWsColor] = useState("#3568c9");
  const [collectionName, setCollectionName] = useState("");
  const [collectionType, setCollectionType] = useState<CollectionType>("timeline");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setWsName(activeWorkspace?.name ?? "");
    setWsDescription(activeWorkspace?.description ?? "");
    setWsColor(activeWorkspace?.color ?? "#3568c9");
    setMessage("");
  }, [activeWorkspace?.id, open]);

  const activeCollections = collections.filter((item) => item.workspaceId === activeWorkspace?.id);

  async function addWorkspace() {
    const name = newWsName.trim() || "新工作空间";
    await createWorkspace(name, newWsDescription.trim() || "新的个人信息空间", newWsColor);
    setNewWsName("");
    setNewWsDescription("");
    setMessage(`已创建“${name}”及默认栏目“时间线”。`);
  }

  async function saveWorkspace() {
    if (!activeWorkspace || !wsName.trim()) return;
    await updateWorkspace(activeWorkspace.id, { name: wsName.trim(), description: wsDescription.trim(), color: wsColor });
    setMessage("工作空间信息已保存。");
  }

  async function addCollection() {
    if (!activeWorkspace) return;
    const name = collectionName.trim() || "新栏目";
    await createCollection(activeWorkspace.id, name, collectionType);
    setCollectionName("");
    setMessage(`已创建栏目“${name}”。`);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(850px,calc(100vw-28px))]">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><FolderKanban className="h-5 w-5 text-primary" />工作空间与栏目</DialogTitle><DialogDescription>工作空间组织不同主题，栏目决定内容类型。事件与保存能力由所有栏目共享。</DialogDescription></DialogHeader>
        <div className="grid max-h-[68vh] min-h-[460px] grid-cols-1 overflow-auto sm:grid-cols-[200px_minmax(0,1fr)] sm:overflow-hidden md:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="scrollbar-thin overflow-auto border-b bg-muted/35 p-3 sm:border-b-0 sm:border-r">
            <p className="mb-2 px-1 text-[10px] font-semibold text-muted-foreground">工作空间</p>
            <div className="space-y-1.5">{workspaces.map((workspace) => <button key={workspace.id} type="button" onClick={() => void setActiveWorkspace(workspace.id)} className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left ${workspace.id === activeWorkspace?.id ? "border-primary bg-accent" : "bg-card hover:bg-secondary/60"}`}><span className="h-2.5 w-2.5 rounded-full" style={{ background: workspace.color }} /><span className="min-w-0 flex-1"><strong className="block truncate text-xs">{workspace.name}</strong><span className="text-[10px] text-muted-foreground">{collections.filter((item) => item.workspaceId === workspace.id).length} 个栏目</span></span></button>)}</div>
            <div className="mt-4 border-t pt-3"><p className="mb-2 text-[10px] font-semibold text-muted-foreground">新建工作空间</p><div className="grid gap-2"><input aria-label="新工作空间名称" value={newWsName} onChange={(e) => setNewWsName(e.target.value)} placeholder="空间名称" className="h-8 rounded-md border bg-background px-2 text-xs outline-none" /><input aria-label="新工作空间说明" value={newWsDescription} onChange={(e) => setNewWsDescription(e.target.value)} placeholder="简短说明" className="h-8 rounded-md border bg-background px-2 text-xs outline-none" /><div className="flex gap-2"><input type="color" value={newWsColor} onChange={(e) => setNewWsColor(e.target.value)} className="h-8 w-10 rounded border bg-background p-0.5" /><Button data-create-workspace size="sm" className="flex-1" onClick={() => void addWorkspace()}><Plus className="h-3.5 w-3.5" />创建空间</Button></div></div></div>
          </aside>
          <div className="scrollbar-thin space-y-5 overflow-auto p-5">
            {message && <div className="rounded-lg border border-primary/25 bg-accent px-3 py-2 text-xs text-accent-foreground">{message}</div>}
            {activeWorkspace && <>
              <section><div className="mb-3 flex items-center justify-between"><div><h3 className="text-sm font-semibold">当前空间设置</h3><p className="mt-0.5 text-xs text-muted-foreground">{events.filter((event) => event.workspaceId === activeWorkspace.id).length} 个事件</p></div><Button size="sm" variant="secondary" onClick={() => void saveWorkspace()}><Settings2 className="h-3.5 w-3.5" />保存空间</Button></div><div className="grid gap-3"><div className="grid grid-cols-[1fr_100px] gap-2"><input aria-label="当前空间名称" value={wsName} onChange={(e) => setWsName(e.target.value)} className="h-9 rounded-lg border bg-background px-2.5 text-xs outline-none" /><input aria-label="当前空间颜色" type="color" value={wsColor} onChange={(e) => setWsColor(e.target.value)} className="h-9 w-full rounded-lg border bg-background p-1" /></div><input aria-label="当前空间说明" value={wsDescription} onChange={(e) => setWsDescription(e.target.value)} className="h-9 rounded-lg border bg-background px-2.5 text-xs outline-none" /></div></section>
              <section><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">栏目</h3><span className="text-[10px] text-muted-foreground">不同栏目可使用不同内容类型</span></div><div className="space-y-2">{activeCollections.map((collection) => <div key={collection.id} className={`rounded-lg border p-2.5 ${collection.id === activeCollectionId ? "border-primary bg-accent/60" : "bg-background"}`}><div className="flex items-center gap-2"><span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] text-muted-foreground">{typeLabels[collection.type]}</span><input aria-label="栏目名称" defaultValue={collection.name} onBlur={(e) => { if (e.target.value.trim() && e.target.value.trim() !== collection.name) void updateCollection(collection.id, { name: e.target.value.trim(), type: collection.type }); }} className="h-8 min-w-0 flex-1 rounded-md border bg-card px-2 text-xs outline-none" /><select aria-label="栏目类型" value={collection.type} onChange={(e) => void updateCollection(collection.id, { name: collection.name, type: e.target.value as CollectionType })} className="h-8 rounded-md border bg-card px-1.5 text-[10px] outline-none">{(Object.keys(typeLabels) as CollectionType[]).map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}</select><button title="打开栏目" onClick={() => { void setActiveCollection(collection.id); onOpenChange(false); }} className="rounded px-2 py-1 text-[10px] text-primary hover:bg-secondary">打开</button><button data-delete-collection={collection.id} title={activeCollections.length <= 1 ? "至少保留一个栏目" : "删除栏目及其内容"} disabled={activeCollections.length <= 1} onClick={() => { const count = events.filter((event) => event.collectionId === collection.id).length; if (window.confirm(`删除栏目“${collection.name}”及其 ${count} 个事件？`)) void deleteCollection(collection.id); }} className="rounded p-1 text-destructive hover:bg-destructive/10 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /></button></div></div>)}</div>
                <div className="mt-3 grid grid-cols-[1fr_130px_auto] gap-2"><input aria-label="新建栏目名称" value={collectionName} onChange={(e) => setCollectionName(e.target.value)} placeholder="新栏目名称" className="h-9 rounded-lg border bg-background px-2.5 text-xs outline-none" /><select aria-label="新建栏目类型" value={collectionType} onChange={(e) => setCollectionType(e.target.value as CollectionType)} className="h-9 rounded-lg border bg-background px-2 text-xs outline-none">{(Object.keys(typeLabels) as CollectionType[]).map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}</select><Button data-add-collection size="sm" onClick={() => void addCollection()}><Plus className="h-3.5 w-3.5" />添加栏目</Button></div>
              </section>
              <div className="border-t pt-4"><Button data-delete-workspace size="sm" variant="destructive" disabled={workspaces.length <= 1} onClick={() => { const count = events.filter((event) => event.workspaceId === activeWorkspace.id).length; if (window.confirm(`删除工作空间“${activeWorkspace.name}”及其 ${count} 个事件？`)) void deleteWorkspace(activeWorkspace.id); }}><Trash2 className="h-3.5 w-3.5" />删除当前工作空间</Button></div>
            </>}
          </div>
        </div>
        <DialogFooter><Button data-close-workspace-manager onClick={() => onOpenChange(false)}>完成</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
