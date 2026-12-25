import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Folder,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useAppStore } from "../store";
import { Button } from "../components/ui/button";
import { ContentFieldEditor } from "../features/content/ContentFieldEditor";

const inputClass = "h-9 w-full rounded-lg border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring";

export function ContentLibraryPage() {
  const {
    contentLibraryItems, eventContentNodes, events, assets, assetRefs, assetUrls,
    createLibraryItem, updateLibraryItem, deleteLibraryItem, moveLibraryItem,
    addLibraryField, deleteLibraryField, setLibraryValue,
    attachAssetToLibraryItem, uploadAssetToLibraryItem, removeContentAssetReference,
  } = useAppStore();
  const [selectedId, setSelectedId] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [newName, setNewName] = useState("");
  const [attachAssetId, setAttachAssetId] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);

  const visible = contentLibraryItems.filter((item) => showArchived || !item.archived);
  const selected = contentLibraryItems.find((item) => item.id === selectedId) ?? null;
  const siblings = contentLibraryItems.filter((item) => item.parentId === selected?.parentId).sort((a, b) => a.sortOrder - b.sortOrder);
  const selectedIndex = selected ? siblings.findIndex((item) => item.id === selected.id) : -1;
  const itemRefs = selected ? assetRefs.filter((ref) => ref.targetType === "libraryItem" && ref.targetId === selected.id) : [];
  const references = selected ? eventContentNodes.filter((node) => node.selections.some((selection) => selection.libraryItemId === selected.id)) : [];
  const referencedEvents = [...new Set(references.map((node) => node.eventId))].map((id) => events.find((event) => event.id === id)).filter(Boolean);

  useEffect(() => {
    if (!selectedId && contentLibraryItems[0]) setSelectedId(contentLibraryItems[0].id);
  }, [contentLibraryItems, selectedId]);

  function renderTree(parentId: string | null, depth = 0): JSX.Element[] {
    return visible.filter((item) => item.parentId === parentId).sort((a, b) => a.sortOrder - b.sortOrder).flatMap((item) => {
      const hasChildren = visible.some((child) => child.parentId === item.id);
      return [
        <button key={item.id} data-library-item={item.id} onClick={() => setSelectedId(item.id)} className={`flex h-9 w-full items-center gap-2 border-l-2 pr-2 text-left text-xs ${selectedId === item.id ? "border-primary bg-accent text-accent-foreground" : "border-transparent hover:bg-secondary/70"} ${item.archived ? "opacity-50" : ""}`} style={{ paddingLeft: 10 + depth * 18 }}>
          {item.kind === "group" ? <Folder className="h-3.5 w-3.5 shrink-0 opacity-70" /> : <Tag className="h-3.5 w-3.5 shrink-0 opacity-70" />}
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          {hasChildren && <span className="text-[9px] opacity-50">{visible.filter((child) => child.parentId === item.id).length}</span>}
        </button>,
        ...renderTree(item.id, depth + 1),
      ];
    });
  }

  async function add(kind: "group" | "option") {
    const parentId = selected?.kind === "group" ? selected.id : selected?.parentId ?? null;
    const created = await createLibraryItem(parentId, kind, newName || (kind === "group" ? "新建分组" : "新选项"));
    setSelectedId(created.id);
    setNewName("");
  }

  return (
    <div className="flex h-full min-h-0 bg-background" data-content-library-page>
      <aside className="flex w-[270px] shrink-0 flex-col border-r bg-card">
        <div className="border-b p-3">
          <div className="mb-2 flex items-center justify-between"><strong className="text-xs font-semibold">可复用内容库</strong><span className="text-[10px] text-muted-foreground">{contentLibraryItems.filter((item) => !item.archived).length} 项</span></div>
          <div className="flex gap-1.5"><input value={newName} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void add("option"); }} placeholder="新分组或选项名称" className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-[11px] outline-none" /><Button size="sm" variant="secondary" className="h-8 px-2" title="在当前分组下新建分组" onClick={() => void add("group")}><Folder className="h-3 w-3" /></Button><Button size="sm" variant="secondary" className="h-8 px-2" title="在当前分组下新建选项" onClick={() => void add("option")}><Plus className="h-3 w-3" /></Button></div>
          <p className="mt-2 text-[10px] leading-4 text-muted-foreground">选中分组后新增的内容会进入该分组；选项可以被多个事件的模板槽位重复引用。</p>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-auto py-1">{visible.length ? renderTree(null) : <p className="p-4 text-center text-xs text-muted-foreground">内容库为空</p>}</div>
        <label className="flex h-10 items-center gap-2 border-t px-3 text-[11px] text-muted-foreground"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />显示已停用项目</label>
      </aside>

      <main className="scrollbar-thin min-w-0 flex-1 overflow-auto">
        {selected ? <div className="mx-auto grid max-w-[980px] gap-5 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-8">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div><span className="text-[10px] font-medium text-muted-foreground">{selected.kind === "group" ? "分组定义" : "可复用选项"}</span><h2 className="mt-0.5 flex items-center gap-2 text-lg font-semibold">{selected.kind === "group" ? <Folder className="h-4 w-4 text-primary" /> : <Tag className="h-4 w-4 text-primary" />}{selected.name}</h2></div>
              <div className="flex gap-1"><button title="上移" disabled={selectedIndex <= 0} onClick={() => void moveLibraryItem(selected.id, -1)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-secondary disabled:opacity-25"><ChevronUp className="h-3.5 w-3.5" /></button><button title="下移" disabled={selectedIndex < 0 || selectedIndex >= siblings.length - 1} onClick={() => void moveLibraryItem(selected.id, 1)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-secondary disabled:opacity-25"><ChevronDown className="h-3.5 w-3.5" /></button></div>
            </div>
            <div className="grid gap-3 rounded-xl border bg-card p-4">
              <label className="grid gap-1.5 text-xs font-medium">名称<input value={selected.name} onChange={(event) => void updateLibraryItem(selected.id, { name: event.target.value })} className={inputClass} /></label>
              <label className="grid gap-1.5 text-xs font-medium">说明<textarea value={selected.description} onChange={(event) => void updateLibraryItem(selected.id, { description: event.target.value })} placeholder="说明这个定义包含什么、适合在哪些事件中复用" className="min-h-20 resize-y rounded-lg border bg-background px-2.5 py-2 text-xs leading-5 outline-none" /></label>
            </div>
            <div className="rounded-xl border bg-card p-4">
              <ContentFieldEditor title={selected.kind === "option" ? "选项默认属性" : "分组字段定义"} fields={selected.fields} values={selected.values} onAdd={(label, type) => void addLibraryField(selected.id, label, type)} onValue={(fieldId, value) => void setLibraryValue(selected.id, fieldId, value)} onDelete={(fieldId) => void deleteLibraryField(selected.id, fieldId)} />
            </div>
            <div className="rounded-xl border bg-card p-4">
              <div className="mb-3 flex items-center justify-between"><div><h3 className="text-xs font-medium">参考素材</h3><p className="mt-0.5 text-[10px] text-muted-foreground">关联到共享定义的图片或文件，所有引用该选项的事件都能查看。</p></div><Button size="sm" variant="secondary" onClick={() => uploadRef.current?.click()}><Upload className="h-3.5 w-3.5" />上传</Button></div>
              <input ref={uploadRef} data-library-asset-upload type="file" accept="image/*,video/*,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file && file.size <= 25 * 1024 * 1024) void uploadAssetToLibraryItem(selected.id, file); }} />
              {itemRefs.length > 0 ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{itemRefs.map((ref) => { const asset = assets.find((item) => item.id === ref.assetId); if (!asset) return null; return <div key={ref.id} className="group relative overflow-hidden rounded-lg border bg-background"><div className="grid aspect-[4/3] place-items-center overflow-hidden bg-muted">{asset.kind === "image" ? <img src={assetUrls[asset.id]} alt={asset.name} className="h-full w-full object-cover" /> : asset.kind === "video" ? <video src={assetUrls[asset.id]} muted className="h-full w-full object-cover" /> : <FileText className="h-7 w-7 text-muted-foreground" />}</div><div className="flex items-center gap-1 p-2"><span className="min-w-0 flex-1 truncate text-[10px]">{asset.name}</span><button title="解除素材关联" onClick={() => void removeContentAssetReference(ref.id)} className="p-1 text-destructive"><X className="h-3 w-3" /></button></div></div>; })}</div> : <div className="grid h-24 place-items-center rounded-lg border border-dashed text-xs text-muted-foreground"><span className="flex items-center gap-2"><ImageIcon className="h-4 w-4" />还没有参考素材</span></div>}
              <div className="mt-3 flex gap-1.5"><select value={attachAssetId} onChange={(event) => setAttachAssetId(event.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-[11px] outline-none"><option value="">从统一资料库选择已有素材</option>{assets.filter((asset) => !itemRefs.some((ref) => ref.assetId === asset.id)).map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select><Button size="sm" variant="secondary" disabled={!attachAssetId} onClick={() => { if (attachAssetId) { void attachAssetToLibraryItem(selected.id, attachAssetId); setAttachAssetId(""); } }}>关联</Button></div>
            </div>
          </div>
          <aside className="space-y-4">
            <section className="rounded-xl border bg-card p-4"><h3 className="text-xs font-medium">引用概览</h3><div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-lg bg-muted p-2.5"><strong className="block text-lg font-semibold">{referencedEvents.length}</strong><span className="text-[10px] text-muted-foreground">个事件选用</span></div><div className="rounded-lg bg-muted p-2.5"><strong className="block text-lg font-semibold">{itemRefs.length}</strong><span className="text-[10px] text-muted-foreground">个参考素材</span></div></div>{referencedEvents.length > 0 && <div className="mt-3 space-y-1.5">{referencedEvents.map((event) => event && <div key={event.id} className="truncate rounded-md border bg-background px-2.5 py-2 text-[11px]">{event.title}</div>)}</div>}</section>
            <section className="rounded-xl border bg-card p-4"><h3 className="text-xs font-medium">生命周期</h3><p className="mt-1 text-[11px] leading-5 text-muted-foreground">{selected.archived ? "此项目已停用，不会出现在新事件的可选列表中；历史事件仍能显示。" : "被事件引用的项目不会物理删除。删除操作会改为停用，以保护历史记录。"}</p><div className="mt-3 grid gap-2">{selected.archived ? <Button size="sm" variant="secondary" onClick={() => void updateLibraryItem(selected.id, { archived: false })}><RotateCcw className="h-3.5 w-3.5" />恢复使用</Button> : <Button size="sm" variant="secondary" onClick={() => void updateLibraryItem(selected.id, { archived: true })}><Archive className="h-3.5 w-3.5" />停用项目</Button>}<Button size="sm" variant="destructive" onClick={() => { if (window.confirm(`删除“${selected.name}”？有引用或子项时将改为停用。`)) void deleteLibraryItem(selected.id); }}><Trash2 className="h-3.5 w-3.5" />删除或停用</Button></div></section>
            <section className="rounded-xl border bg-card p-4"><h3 className="flex items-center gap-1.5 text-xs font-medium"><BookOpen className="h-3.5 w-3.5" />个性化规则</h3><p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">这里保存默认属性。某次事件修改品牌、颜色或尺码时，只会写入该事件的选择覆盖值，不会修改这里。</p></section>
          </aside>
        </div> : <div className="grid h-full place-items-center text-center"><div><BookOpen className="mx-auto mb-3 h-9 w-9 text-muted-foreground" /><h2 className="text-sm font-semibold">选择一个可复用内容</h2><p className="mt-1 text-xs text-muted-foreground">管理服装、道具、动作和菜品等可被多个事件重复使用的定义。</p></div></div>}
      </main>
    </div>
  );
}
