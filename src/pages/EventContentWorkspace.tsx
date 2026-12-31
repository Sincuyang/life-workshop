import { hiddenEvent } from "../lib/eventPolicy";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  FolderTree,
  GripVertical,
  Hash,
  Image,
  Link2,
  ListChecks,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useAppStore } from "../store";
import type { ContentFieldDefinition, ContentSelection, TemplateNodeKind } from "../types";
import { libraryEntries, MaterialPicker } from "../components/MaterialPicker";
import { Button } from "../components/ui/button";
import { ContentFieldEditor, FieldControl } from "../features/content/ContentFieldEditor";

const nodeKinds: Array<{ value: TemplateNodeKind; label: string; icon: typeof FileText }> = [
  { value: "section", label: "分组", icon: FolderTree },
  { value: "text", label: "文本", icon: FileText },
  { value: "number", label: "数字", icon: Hash },
  { value: "rating", label: "评分", icon: Star },
  { value: "link", label: "链接", icon: Link2 },
  { value: "choice", label: "可复用选项", icon: ListChecks },
  { value: "assets", label: "素材集合", icon: Image },
];

const inputClass = "h-9 w-full rounded-lg border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring";

export function EventContentWorkspace() {
  const { eventId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const source = location.state?.fromJournal;
  const journalLabel = source === "card" ? "返回卡片" : source === "calendar" ? "返回日历" : "";
  const [savingStructure,setSavingStructure]=useState(false);
  const {
    events, eventContentNodes, templateVersions, eventTemplates, contentLibraryItems, assets, assetRefs, assetUrls,
    addEventNode, updateEventNode, setEventNodeValue, deleteEventNode, moveEventNode, reorderEventNode,
    addEventField, deleteEventField, addEventSelection, setEventSelectionValue, deleteEventSelection,
    attachAssetToContentNode, uploadAssetToContentNode, removeContentAssetReference, selectEvent,
  } = useAppStore();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [selectedNodeId, setSelectedNodeId] = useState("");
  const [rootKind, setRootKind] = useState<TemplateNodeKind>("section");
  const [childKind, setChildKind] = useState<TemplateNodeKind>("text");
  const [draggedId, setDraggedId] = useState("");
  const [optionToAdd, setOptionToAdd] = useState("");
  const [customLabel, setCustomLabel] = useState("");
  const [attachAssetId, setAttachAssetId] = useState("");

  const event = events.find((item) => !hiddenEvent(item) && item.id === eventId);
  const nodes = useMemo(() => eventContentNodes.filter((node) => node.eventId === eventId), [eventContentNodes, eventId]);
  const selected = nodes.find((node) => node.id === selectedNodeId) ?? null;
  const version = templateVersions.find((item) => item.id === event?.templateVersionId);
  const template = eventTemplates.find((item) => item.id === version?.templateId);
  const selectedChildren = selected ? nodes.filter((node) => node.parentId === selected.id).sort((a, b) => a.order - b.order) : [];
  const nodeRefs = selected ? assetRefs.filter((ref) => ref.targetType === "contentNode" && ref.targetId === selected.id) : [];
  const groupId = selected?.config.libraryGroupId;
  const availableOptions = useMemo(() => libraryEntries(contentLibraryItems)
    .filter(({ item, parents }) => item.kind === "option" && (!groupId || parents.some(group => group.id === groupId)))
    .map(({ item }) => item), [contentLibraryItems, groupId]);
  const selectedIds = selected?.selections.flatMap(s => s.libraryItemId ? [s.libraryItemId] : []) ?? [];
  const eligible = availableOptions.filter(item => !selectedIds.includes(item.id));
  const selectionId = eligible.some(item => item.id === optionToAdd) ? optionToAdd : "";
  const selecting = useRef(false);
  async function pick(id: string) {
    if (!selected || selecting.current || !eligible.some(item => item.id === id)) return;
    selecting.current = true;
    try {
      await addEventSelection(selected.id, id);
      setOptionToAdd("");
    } finally { selecting.current = false; }
  }
  useEffect(() => {
    if (!nodes.some((node) => node.id === selectedNodeId)) setSelectedNodeId(nodes.filter((node) => node.parentId === null).sort((a, b) => a.order - b.order)[0]?.id ?? "");
  }, [nodes, selectedNodeId]);
  useEffect(() => {
    setOptionToAdd("");
    setCustomLabel("");
    setAttachAssetId("");
  }, [selectedNodeId]);

  function childrenOf(parentId: string | null) {
    return nodes.filter((node) => node.parentId === parentId).sort((a, b) => a.order - b.order);
  }

  function renderTree(parentId: string | null, depth = 0): JSX.Element[] {
    return childrenOf(parentId).flatMap((node) => {
      const meta = nodeKinds.find((kind) => kind.value === node.kind) ?? nodeKinds[0];
      const Icon = meta.icon;
      const siblings = childrenOf(parentId);
      const index = siblings.findIndex((item) => item.id === node.id);
      return [
        <div
          key={node.id}
          data-event-content-node={node.id}
          data-node-kind={node.kind}
          draggable
          onDragStart={() => setDraggedId(node.id)}
          onDragEnd={() => setDraggedId("")}
          onDragOver={(event) => { if (draggedId && draggedId !== node.id) event.preventDefault(); }}
          onDrop={(event) => {
            event.preventDefault();
            if (!draggedId || draggedId === node.id) return;
            const rect = event.currentTarget.getBoundingClientRect();
            void reorderEventNode(draggedId, node.id, event.clientY < rect.top + rect.height / 2 ? "before" : "after");
            setDraggedId("");
          }}
          className={`group flex h-9 items-center gap-1 border-l-2 pr-1 text-xs ${selectedNodeId === node.id ? "border-primary bg-accent text-accent-foreground" : "border-transparent hover:bg-secondary/70"}`}
          style={{ paddingLeft: 8 + depth * 18 }}
        >
          <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-muted-foreground/50" />
          <button type="button" onClick={() => setSelectedNodeId(node.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left"><Icon className="h-3.5 w-3.5 shrink-0 opacity-65" /><span className="truncate">{node.title}</span>{node.origin === "custom" && <span className="rounded bg-secondary px-1 text-xs opacity-70">本地</span>}</button>
          <div className="hidden items-center group-hover:flex"><button title="上移" disabled={index === 0} onClick={() => void moveEventNode(node.id, -1)} className="rounded p-1 hover:bg-card disabled:opacity-25"><ChevronUp className="h-3 w-3" /></button><button title="下移" disabled={index === siblings.length - 1} onClick={() => void moveEventNode(node.id, 1)} className="rounded p-1 hover:bg-card disabled:opacity-25"><ChevronDown className="h-3 w-3" /></button></div>
        </div>,
        ...renderTree(node.id, depth + 1),
      ];
    });
  }

  function goBack() {
    if (journalLabel) {
      if (window.history.state?.idx > 0) navigate(-1);
      else navigate("/journal", {replace:true});
      return;
    }
    if (event) selectEvent(event.id);
    navigate("/timeline");
  }

  if (!event) {
    return <div className="grid h-full place-items-center text-center"><div><FolderTree className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><h2 className="text-sm font-semibold">找不到这个事件</h2><Button className="mt-4" variant="secondary" onClick={goBack}>{journalLabel || "返回时间线"}</Button></div></div>;
  }

  return (
    <div className="flex h-full min-h-0 bg-background" data-event-content-workspace={event.id}>
      <aside className="flex w-[272px] shrink-0 flex-col border-r bg-card">
        <div className="border-b p-3">
          <button type="button" data-save-structure disabled={!nodes.length||savingStructure} className="float-right text-xs text-primary disabled:opacity-40" onClick={async()=>{
            const name=window.prompt("另存为模板草稿。保留分类、模块和字段定义，不复制填写的值、关联人物及附件。",event.title.slice(0,45)+" · 模板");
            if(!name?.trim())return;
            setSavingStructure(true);
            try{
              const id=await useAppStore.getState().saveEventStructure(event.id,name);
              navigate("/materials?tab=templates&draft="+encodeURIComponent(id));
            }catch{setSavingStructure(false);window.alert("另存失败，请确认有内容模块后重试。")}
          }}>另存为模板</button>
          <button type="button" data-content-return onClick={goBack} className="mb-2 min-h-11 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3 w-3" />{journalLabel || "返回事件画布"}</button>
          <h2 className="truncate text-sm font-semibold">{event.title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{template ? `${template.name} · v${version?.version}` : "自由事件 · 未使用模板"} · {nodes.length} 个内容节点</p>
        </div>
        <div className="border-b p-2.5"><div className="flex gap-1.5"><select aria-label="新增根模块类型" value={rootKind} onChange={(change) => setRootKind(change.target.value as TemplateNodeKind)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs outline-none">{nodeKinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select><Button data-add-root size="sm" variant="secondary" className="h-8 px-2 text-xs" onClick={() => void addEventNode(event.id, null, rootKind).then((node) => { if (node) setSelectedNodeId(node.id); })}><Plus className="h-3 w-3" />根模块</Button></div></div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-auto py-1" data-event-content-tree>{nodes.length ? renderTree(null) : <div className="p-5 text-center"><p className="text-xs text-muted-foreground">这个事件还没有结构化内容。</p><p className="mt-1 text-xs leading-4 text-muted-foreground">添加根模块，或从已发布模板创建新事件。</p></div>}</div>
        <div className="border-t p-3 text-xs leading-4 text-muted-foreground">拖动节点可在同一层级排序。模板内容已经复制到本次事件，这里的修改不会回写模板。</div>
      </aside>

      <main className="scrollbar-thin min-w-0 flex-1 overflow-auto">
        {selected ? <div className="mx-auto max-w-[820px] px-6 py-6 lg:px-9">
          <div className="mb-5 flex items-start gap-3 border-b pb-5">
            <span className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">{(() => { const Icon = nodeKinds.find((kind) => kind.value === selected.kind)!.icon; return <Icon className="h-4 w-4" />; })()}</span>
            <div className="min-w-0 flex-1"><div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><span>{nodeKinds.find((kind) => kind.value === selected.kind)?.label}</span><span>·</span><span>{selected.origin === "template" ? "来自模板快照" : "事件本地内容"}</span></div><input aria-label="内容节点标题" defaultValue={selected.title} key={`${selected.id}-${selected.title}`} onBlur={(change) => { const title = change.target.value.trim(); if (title && title !== selected.title) void updateEventNode(selected.id, { title }); }} className="w-full bg-transparent text-xl font-semibold tracking-tight outline-none" /></div>
            <div className="flex shrink-0 items-center gap-0.5">
              <button title="上移同级节点" onClick={() => void moveEventNode(selected.id, -1)} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronUp className="h-3.5 w-3.5" /></button>
              <button title="下移同级节点" onClick={() => void moveEventNode(selected.id, 1)} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="h-3.5 w-3.5" /></button>
              <button title="删除节点及全部子级" onClick={() => { if (window.confirm(`删除“${selected.title}”${selectedChildren.length ? "及全部子级" : ""}？`)) { void deleteEventNode(selected.id); setSelectedNodeId(""); } }} className="grid h-8 w-8 place-items-center rounded-md text-destructive hover:bg-destructive/10"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>

          {selected.config.description && <p className="mb-4 rounded-lg bg-muted/60 px-3 py-2 text-xs leading-5 text-muted-foreground">{selected.config.description}</p>}
          <section className="space-y-4">
            {selected.kind === "section" && <div className="rounded-xl border border-dashed bg-card px-4 py-7 text-center"><FolderTree className="mx-auto mb-2 h-6 w-6 text-muted-foreground" /><p className="text-xs text-muted-foreground">这是一个分组节点。可以从下方继续添加任意层级的子模块。</p></div>}
            {selected.kind === "text" && <label className="grid gap-1.5 text-xs font-medium">文字内容<textarea data-node-primary-value key={`${selected.id}-${String(selected.values.value ?? "")}`} defaultValue={String(selected.values.value ?? "")} onBlur={(change) => void setEventNodeValue(selected.id, "value", change.target.value)} placeholder={selected.config.placeholder ?? "记录这件事的详细内容…"} className="min-h-44 resize-y rounded-xl border bg-card px-3 py-3 text-sm font-normal leading-6 outline-none focus:ring-2 focus:ring-ring" /></label>}
            {selected.kind === "number" && <label className="grid max-w-sm gap-1.5 text-xs font-medium">数值<input data-node-primary-value type="number" key={`${selected.id}-${String(selected.values.value ?? "")}`} defaultValue={Number(selected.values.value ?? 0)} onBlur={(change) => void setEventNodeValue(selected.id, "value", Number(change.target.value))} placeholder={selected.config.placeholder} className={`${inputClass} h-11 text-lg`} /></label>}
            {selected.kind === "rating" && <label className="grid max-w-sm gap-1.5 text-xs font-medium">评分<select data-node-primary-value value={Number(selected.values.value ?? 5)} onChange={(change) => void setEventNodeValue(selected.id, "value", Number(change.target.value))} className={`${inputClass} h-11`}>{[1, 2, 3, 4, 5].map((score) => <option key={score} value={score}>{score} 星</option>)}</select></label>}
            {selected.kind === "link" && <div className="grid max-w-xl gap-3"><label className="grid gap-1.5 text-xs font-medium">链接标题<input key={`${selected.id}-link-label`} defaultValue={String(selected.values.label ?? "")} onBlur={(change) => void setEventNodeValue(selected.id, "label", change.target.value.trim())} placeholder="链接显示的标题" className={inputClass} /></label><label className="grid gap-1.5 text-xs font-medium">网址<input data-node-primary-value type="url" key={`${selected.id}-link-url`} defaultValue={String(selected.values.value ?? "")} onBlur={(change) => void setEventNodeValue(selected.id, "value", change.target.value.trim())} placeholder="https://…" className={inputClass} /></label>{String(selected.values.value ?? "").startsWith("http") && <a href={String(selected.values.value)} target="_blank" rel="noreferrer" className="text-xs font-medium text-primary hover:underline">打开链接 ↗</a>}</div>}
            {selected.kind === "choice" && <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-xs"><label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(selected.config.multiple)} onChange={(change) => void updateEventNode(selected.id, { config: { ...selected.config, multiple: change.target.checked } })} />允许多选</label><label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(selected.config.allowCustom)} onChange={(change) => void updateEventNode(selected.id, { config: { ...selected.config, allowCustom: change.target.checked } })} />允许临时新增</label><span className="ml-auto text-xs text-muted-foreground">已选 {selected.selections.length} 项</span></div>
              {selected.selections.length > 0 ? <div className="space-y-3">{selected.selections.map((selection) => <SelectionEditor key={selection.id} selection={selection} item={contentLibraryItems.find((item) => item.id === selection.libraryItemId)} onValue={(fieldId, value) => void setEventSelectionValue(selected.id, selection.id, fieldId, value)} onDelete={() => void deleteEventSelection(selected.id, selection.id)} />)}</div> : <div className="rounded-xl border border-dashed bg-card px-4 py-8 text-center"><ListChecks className="mx-auto mb-2 h-6 w-6 text-muted-foreground" /><p className="text-xs text-muted-foreground">还没有选择内容。可从人生素材箱添加已有选项。</p></div>}
              <div className="grid min-w-0 gap-3 rounded-xl border bg-card p-3">
                <p data-option-source className="text-sm font-medium">人生素材箱 · 内容库</p>
                <MaterialPicker key={selected.id} groupId={groupId} selectedIds={selectedIds} onPick={item => void pick(item.id)} />
                <div className="flex min-w-0 gap-1.5">
                  <select data-add-selection aria-label="从人生素材箱的内容库选择一个选项" value={selectionId}
                    onChange={change => setOptionToAdd(change.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-2 text-xs">
                    <option value="">从内容库选择一个选项</option>
                    {eligible.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                  <Button size="sm" disabled={!selectionId} onClick={() => void pick(selectionId)}><Plus className="h-3.5 w-3.5" />添加</Button>
                </div>
                {selected.config.allowCustom && <div className="flex gap-1.5 border-t pt-2"><input value={customLabel} onChange={(change) => setCustomLabel(change.target.value)} onKeyDown={(change) => { if (change.key === "Enter" && customLabel.trim()) { void addEventSelection(selected.id, undefined, customLabel); setCustomLabel(""); } }} placeholder="本次事件的临时选项名称" className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2.5 text-xs outline-none" /><Button data-add-custom-selection size="sm" variant="secondary" disabled={!customLabel.trim()} onClick={() => { void addEventSelection(selected.id, undefined, customLabel); setCustomLabel(""); }}>仅本事件使用</Button></div>}</div>
            </div>}
            {selected.kind === "assets" && <div className="space-y-3">
              <div className="flex items-center justify-between"><div><h3 className="text-xs font-medium">关联素材</h3><p className="mt-0.5 text-xs text-muted-foreground">素材仍保存在统一资料库，这里只记录本次内容的引用关系。</p></div><Button size="sm" variant="secondary" onClick={() => uploadRef.current?.click()}><Upload className="h-3.5 w-3.5" />上传素材</Button></div>
              <input ref={uploadRef} data-node-asset-upload type="file" accept="image/*,video/*,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip" className="hidden" onChange={(change) => { const file = change.target.files?.[0]; change.target.value = ""; if (file && file.size <= 25 * 1024 * 1024) void uploadAssetToContentNode(selected.id, file); }} />
              {nodeRefs.length > 0 ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{nodeRefs.map((ref) => { const asset = assets.find((item) => item.id === ref.assetId); if (!asset) return null; return <div key={ref.id} className="overflow-hidden rounded-xl border bg-card"><div className="grid aspect-[4/3] place-items-center overflow-hidden bg-muted">{asset.kind === "image" ? <img src={assetUrls[asset.id]} alt={asset.name} className="h-full w-full object-cover" /> : asset.kind === "video" ? <video src={assetUrls[asset.id]} muted preload="metadata" className="h-full w-full object-cover" /> : <FileText className="h-8 w-8 text-muted-foreground" />}</div><div className="flex items-center gap-2 p-2.5"><span className="min-w-0 flex-1 truncate text-xs font-medium">{asset.name}</span><button title="从此节点移除素材" onClick={() => void removeContentAssetReference(ref.id)} className="p-1 text-destructive hover:bg-destructive/10"><X className="h-3.5 w-3.5" /></button></div></div>; })}</div> : <div className="rounded-xl border border-dashed bg-card px-4 py-9 text-center"><Image className="mx-auto mb-2 h-7 w-7 text-muted-foreground" /><p className="text-xs text-muted-foreground">还没有关联图片或附件</p></div>}
              <div className="flex gap-1.5"><select value={attachAssetId} onChange={(change) => setAttachAssetId(change.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border bg-card px-2 text-xs outline-none"><option value="">从统一资料库选择已有素材</option>{assets.filter((asset) => !nodeRefs.some((ref) => ref.assetId === asset.id)).map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select><Button size="sm" variant="secondary" disabled={!attachAssetId} onClick={() => { void attachAssetToContentNode(selected.id, attachAssetId); setAttachAssetId(""); }}>关联</Button></div>
            </div>}
          </section>

          <div className="mt-6 rounded-2xl border bg-card p-4"><ContentFieldEditor title="当前节点字段" fields={selected.fields} values={selected.values} onAdd={(label, type) => void addEventField(selected.id, label, type)} onValue={(fieldId, value) => void setEventNodeValue(selected.id, fieldId, value)} onDelete={(fieldId) => void deleteEventField(selected.id, fieldId)} /></div>

          <section className="mt-6 border-t pt-5"><div className="mb-3 flex items-center justify-between"><div><h3 className="text-xs font-medium">子级内容</h3><p className="mt-0.5 text-xs text-muted-foreground">任意节点都可以继续向下扩展，层级不设固定上限。</p></div><div className="flex gap-1.5"><select aria-label="新增子级类型" value={childKind} onChange={(change) => setChildKind(change.target.value as TemplateNodeKind)} className="h-8 rounded-md border bg-card px-2 text-xs outline-none">{nodeKinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select><Button size="sm" variant="secondary" onClick={() => void addEventNode(event.id, selected.id, childKind).then((node) => { if (node) setSelectedNodeId(node.id); })}><Plus className="h-3.5 w-3.5" />添加子级</Button></div></div>{selectedChildren.length > 0 ? <div className="overflow-hidden rounded-lg border bg-card">{selectedChildren.map((child, index) => { const Icon = nodeKinds.find((kind) => kind.value === child.kind)!.icon; return <button key={child.id} onClick={() => setSelectedNodeId(child.id)} className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs hover:bg-secondary/60 ${index ? "border-t" : ""}`}><Icon className="h-3.5 w-3.5 text-muted-foreground" /><span className="flex-1 truncate">{child.title}</span><span className="text-xs text-muted-foreground">{nodeKinds.find((kind) => kind.value === child.kind)?.label}</span></button>; })}</div> : <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">这个节点暂时没有子级</p>}</section>
        </div> : <div className="grid h-full place-items-center text-center"><div><FolderTree className="mx-auto mb-3 h-9 w-9 text-muted-foreground" /><h2 className="text-sm font-semibold">{nodes.length ? "选择一个内容节点" : "为事件开始搭建内容"}</h2><p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">从左侧添加根模块，之后可以在任意节点下继续添加分组、字段和可复用选项。</p></div></div>}
      </main>
    </div>
  );
}

function SelectionEditor({
  selection,
  item,
  onValue,
  onDelete,
}: {
  selection: ContentSelection;
  item?: ReturnType<typeof useAppStore.getState>["contentLibraryItems"][number];
  onValue: (fieldId: string, value: unknown) => void;
  onDelete: () => void;
}) {
  const fields: ContentFieldDefinition[] = item?.fields ?? [];
  return <div className="rounded-xl border bg-card p-3" data-selection-id={selection.id}>
    <div className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-primary" /><strong className="min-w-0 flex-1 truncate text-xs font-medium">{selection.label}</strong>{item ? <span className="text-xs text-muted-foreground">人生素材箱 · 内容库 · {item.name}{item.archived ? "（已停用）" : ""}</span> : <span className="rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">{selection.libraryItemId ? "原选项已失效" : "仅本事件"}</span>}<button title="移除此选项" onClick={onDelete} className="grid h-7 w-7 place-items-center rounded text-destructive hover:bg-destructive/10"><X className="h-3.5 w-3.5" /></button></div>
    {fields.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2.5">{fields.map((field) => <label key={field.id} className="grid gap-1 text-xs text-muted-foreground"><span>{field.label}{selection.overrides[field.id] !== undefined && <em className="ml-1 not-italic text-primary">已个性化</em>}</span><FieldControl field={field} value={selection.overrides[field.id] ?? item?.values[field.id]} onCommit={(value) => onValue(field.id, value)} compact /></label>)}</div>}
  </div>;
}
