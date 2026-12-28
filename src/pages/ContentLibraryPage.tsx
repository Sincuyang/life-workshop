import { hiddenEvent } from "../lib/eventPolicy";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  ChevronRight,
  Search,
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
import { Link } from "react-router-dom";
import { liveQuery } from "dexie";
import { db } from "../db";
import { LibraryThumbnail, libraryEntries, matchesLibraryEntry, useLibraryCovers } from "../components/MaterialPicker";
import { useAppStore } from "../store";
import { Button } from "../components/ui/button";
import { ContentFieldEditor } from "../features/content/ContentFieldEditor";

const inputClass = "h-9 w-full rounded-lg border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring";

type WorkRef = { id: string; name: string; materials: Set<string> };
type ScopedWorks = { scope: string; works: WorkRef[] | null };

// Read only reference IDs and titles. A malformed source cannot establish that an item is unused.
function workReferences(rows: unknown, source: "cards" | "members"): WorkRef[] | null {
  if (!Array.isArray(rows)) return null;
  const works: WorkRef[] = [];
  for (const project of rows) {
    if (typeof project?.id !== "string" || !project.id || typeof project.name !== "string" ||
        !Array.isArray(project[source])) return null;
    const materials = new Set<string>();
    for (const entry of project[source]) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const target = source === "cards" ? entry : entry.note;
      if (target === undefined) continue;
      if (!target || typeof target !== "object" || Array.isArray(target)) return null;
      const ids = target.materialIds;
      if (ids === undefined) continue;
      if (!Array.isArray(ids)) return null;
      for (const id of ids) {
        if (typeof id !== "string" || !id) return null;
        materials.add(id);
      }
    }
    if (materials.size) works.push({ id: project.id, name: project.name, materials });
  }
  return works;
}

function useScopedWorks(workspace: string, collection: string) {
  const scope = collection ? JSON.stringify([workspace, collection]) : "";
  const [studio, setStudio] = useState<ScopedWorks>();
  const [arrangement, setArrangement] = useState<ScopedWorks>();
  useEffect(() => {
    if (!scope) return;
    const subscription = liveQuery(() => db.settings.get("studio.v1." + collection)).subscribe({
      next: row => setStudio({ scope, works: row ? workReferences(row.value, "cards") : [] }),
      error: () => setStudio({ scope, works: null }),
    });
    const key = "lifeWorkshop.arrangement.v1." + scope;
    function readArrangement(event?: StorageEvent) {
      if (event?.key && event.key !== key) return;
      try {
        const raw = localStorage.getItem(key);
        const book = raw === null ? { projects: [] } : JSON.parse(raw);
        const works = book && (book.version === undefined || book.version === 1)
          ? workReferences(book.projects, "members") : null;
        setArrangement({ scope, works });
      } catch {
        setArrangement({ scope, works: null });
      }
    }
    readArrangement();
    window.addEventListener("storage", readArrangement);
    return () => {
      subscription.unsubscribe();
      window.removeEventListener("storage", readArrangement);
    };
  }, [scope, collection]);
  // Never render data from the previous scope, including the first frame after a switch.
  return {
    studio: studio?.scope === scope ? studio.works : undefined,
    arrangement: arrangement?.scope === scope ? arrangement.works : undefined,
  };
}

function WorkReferences({ title, works, included }: {
  title: string; works: WorkRef[] | null | undefined; included: Set<string>;
}) {
  const matches = works?.filter(work => [...work.materials].some(id => included.has(id)));
  return <div className="mt-3 space-y-1.5 text-xs" data-material-usage={title}>
    <h4 className="font-medium">{title}{matches && " · " + matches.length}</h4>
    {works === null ? <p role="alert" className="text-destructive">读取失败，暂时无法确认引用。</p>
      : !matches ? <p className="text-muted-foreground">正在读取…</p>
      : !matches.length ? <p className="text-muted-foreground">当前栏目暂无引用</p>
      : matches.map(work => <p key={work.id} className="rounded-lg bg-muted p-2">{work.name || "未命名"}</p>)}
  </div>;
}

export function ContentLibraryPage() {
  const {
    contentLibraryItems, eventContentNodes, events, assets, assetRefs, assetUrls,
    activeWorkspaceId, activeCollectionId, collections, eventTemplates, templateNodes, templateVersions,
    createLibraryItem, updateLibraryItem, deleteLibraryItem, moveLibraryItem,
    addLibraryField, deleteLibraryField, setLibraryValue,
    attachAssetToLibraryItem, uploadAssetToLibraryItem, removeContentAssetReference,
  } = useAppStore();
  const [selectedId, setSelectedId] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [newName, setNewName] = useState("");
  const [attachAssetId, setAttachAssetId] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [atRoot, setAtRoot] = useState(false);
  const [notice, setNotice] = useState("");
  const cover = useLibraryCovers();
  const tree = useMemo(() => libraryEntries(contentLibraryItems, true), [contentLibraryItems]);
  const visible = useMemo(() => showArchived ? tree : tree.filter(({ item, parents }) =>
    !item.archived && !parents.some(p => p.archived)), [showArchived, tree]);
  const rows = visible.filter(entry => query.trim()
    ? matchesLibraryEntry(entry, query) : !entry.parents.some(p => collapsed.has(p.id)));
  const selectedEntry = visible.find(entry => entry.item.id === selectedId);
  const selected = selectedEntry?.item;
  const archivedParent = selectedEntry?.parents.find(p => p.archived);
  const parentId = atRoot ? null : selected?.kind === "group" ? selected.id : selected?.parentId ?? null;
  const destination = contentLibraryItems.find(item => item.id === parentId);
  const counts = new Map<string, number>();
  for (const { item } of visible) {
    if (item.parentId) counts.set(item.parentId, (counts.get(item.parentId) ?? 0) + 1);
  }
  const siblings = contentLibraryItems.filter((item) => item.parentId === selected?.parentId).sort((a, b) => a.sortOrder - b.sortOrder);
  const selectedIndex = selected ? siblings.findIndex((item) => item.id === selected.id) : -1;
  const itemRefs = selected ? assetRefs.filter((ref) => ref.targetType === "libraryItem" && ref.targetId === selected.id) : [];
  const included = useMemo(() => new Set(tree.filter(entry => entry.item.id === selectedId ||
    entry.parents.some(p => p.id === selectedId)).map(entry => entry.item.id)), [tree, selectedId]);
  const references = eventContentNodes.filter(node => node.selections.some(s => s.libraryItemId && included.has(s.libraryItemId)));
  const usedEvents = new Set(references.map(node => node.eventId));
  const collection = collections.find(c => c.id === activeCollectionId && c.workspaceId === activeWorkspaceId);
  const { studio, arrangement } = useScopedWorks(activeWorkspaceId, collection?.id ?? "");
  const allReferencedEvents = events.filter(event => !hiddenEvent(event) && usedEvents.has(event.id));
  const referencedEvents = collection ? allReferencedEvents.filter(event => event.collectionId === collection.id &&
    (!event.workspaceId || event.workspaceId === activeWorkspaceId)) : [];
  const otherEvents = allReferencedEvents.length - referencedEvents.length;
  const linkedTemplates = useMemo(() => {
    // A choice field may target an ancestor of an option, or any subgroup of the selected group.
    const groups = new Set(selectedEntry?.parents.map(p => p.id));
    for (const entry of tree) {
      if (entry.item.kind === "group" && included.has(entry.item.id)) groups.add(entry.item.id);
    }
    const fields = new Map<string, string[]>();
    for (const node of templateNodes) {
      if (node.kind !== "choice" || !node.config?.libraryGroupId || !groups.has(node.config.libraryGroupId)) continue;
      const titles = fields.get(node.templateVersionId) ?? [];
      titles.push(node.title);
      fields.set(node.templateVersionId, titles);
    }
    const published = new Map(templateVersions.filter(v => v.state === "published").map(v => [v.id, v.templateId]));
    return eventTemplates.flatMap(template => {
      const id = template.publishedVersionId;
      const titles = id && published.get(id) === template.id && fields.get(id);
      return titles ? [{ template, titles }] : [];
    });
  }, [selectedEntry, tree, included, templateNodes, templateVersions, eventTemplates]);

  useEffect(() => {
    if (!selectedEntry && visible.length) setSelectedId(visible[0].item.id);
  }, [selectedEntry, visible]);
  useEffect(() => { setAttachAssetId(""); setNotice(""); }, [selectedId]);

  function select(id: string) {
    setSelectedId(id);
    setAtRoot(false);
  }
  function toggle(id: string) {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  async function add(kind: "group" | "option") {
    if (destination?.archived || (!atRoot && archivedParent)) return;
    const created = await createLibraryItem(parentId, kind, newName.trim() || (kind === "group" ? "新建分组" : "新选项"));
    if (parentId && collapsed.has(parentId)) toggle(parentId);
    setQuery("");
    select(created.id);
    setNewName("");
  }

  return (
    <div className="flex h-full min-h-0 bg-background" data-content-library-page>
      <aside className="mp-library-sidebar flex w-[278px] shrink-0 flex-col border-r bg-card">
        <div className="mp-library-head space-y-2 border-b p-3">
          <div className="flex items-center justify-between">
            <strong className="text-sm font-semibold">可复用内容库</strong>
            <span className="text-xs text-muted-foreground">{visible.length} 项</span>
          </div>
          <label className="mp-search">
            <Search size={15}/>
            <input type="search" aria-label="搜索内容库" value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索分组、选项或说明" />
          </label>
          <div className="flex items-center justify-between gap-1 text-xs">
            <span className="truncate text-muted-foreground">添加到 {destination?.name ?? "顶层"}</span>
            <button type="button" className="shrink-0 px-1 text-primary" onClick={() => setAtRoot(!atRoot)}>
              {atRoot ? "跟随选择" : "改为顶层"}
            </button>
          </div>
          <div className="flex gap-1.5">
            <input value={newName} onChange={event => setNewName(event.target.value)}
              onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) void add("option"); }}
              aria-label="新分组或选项名称" placeholder="新分组或选项名称" className="min-w-0 flex-1 rounded-lg border bg-background px-2 text-xs" />
            <Button disabled={destination?.archived || (!atRoot && !!archivedParent)} size="icon" variant="secondary" title="在当前分组下新建分组" onClick={() => void add("group")}><Folder size={16}/></Button>
            <Button disabled={destination?.archived || (!atRoot && !!archivedParent)} size="icon" title="在当前分组下新建选项" onClick={() => void add("option")}><Plus size={16}/></Button>
          </div>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-auto p-1.5">
          {!rows.length && <p className="mp-hint">{query ? "没有找到匹配项" : "可从上方添加分组或选项"}</p>}
          {rows.map(({ item, parents }) => {
            const count = counts.get(item.id);
            const closed = collapsed.has(item.id);
            return <div key={item.id} className={`flex items-center rounded-xl ${selectedId === item.id ? "bg-accent text-accent-foreground" : "hover:bg-secondary"}`}
              style={{ paddingLeft: query.trim() ? 0 : Math.min(64, parents.length * 14) }}>
              {!!count && !query.trim() && <button type="button" aria-label={(closed ? "展开" : "收起") + item.name}
                aria-expanded={!closed} className="grid h-10 w-7 shrink-0 place-items-center" onClick={() => toggle(item.id)}>
                {closed ? <ChevronRight size={15}/> : <ChevronDown size={15}/>}
              </button>}
              <button type="button" data-library-item={item.id} aria-current={selectedId === item.id}
                onClick={() => select(item.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 p-1.5 text-xs">
                <LibraryThumbnail item={item} cover={cover(item.id)}/>
                <span className="mp-copy">
                  <strong className="truncate">{item.name || "未命名"}</strong>
                  {query.trim() && <small>{parents.map(p => p.name).join(" / ")}</small>}
                </span>
                {item.archived ? <span className="text-muted-foreground">已停用</span> : count && <span>{count}</span>}
              </button>
            </div>;
          })}
        </div>
        <label className="flex h-10 items-center gap-2 border-t px-3 text-xs text-muted-foreground"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />显示已停用项目</label>
      </aside>

      <main className="scrollbar-thin min-w-0 flex-1 overflow-auto">
        {selected ? <div className="mp-detail" key={selected.id}>
          <div className="space-y-5">
            {!!selectedEntry?.parents.length && <div className="mp-path">
              {selectedEntry.parents.map(p => <span key={p.id}><button type="button" onClick={() => select(p.id)}>{p.name}</button><ChevronRight size={13}/></span>)}
            </div>}
            {archivedParent && <p className="text-xs text-muted-foreground">上级分组「{archivedParent.name}」已停用。恢复上级后才能继续取用。</p>}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><span className="text-xs font-medium text-muted-foreground">{selected.kind === "group" ? "分组定义" : "可复用选项"}</span><h2 className="mt-0.5 flex items-center gap-2 text-lg font-semibold">{selected.kind === "group" ? <Folder className="h-4 w-4 text-primary" /> : <Tag className="h-4 w-4 text-primary" />}{selected.name}</h2></div>
              <div className="flex gap-1"><button title="上移" disabled={selectedIndex <= 0} onClick={() => void moveLibraryItem(selected.id, -1)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-secondary disabled:opacity-25"><ChevronUp className="h-3.5 w-3.5" /></button><button title="下移" disabled={selectedIndex < 0 || selectedIndex >= siblings.length - 1} onClick={() => void moveLibraryItem(selected.id, 1)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-secondary disabled:opacity-25"><ChevronDown className="h-3.5 w-3.5" /></button></div>
            </div>
            <div className="grid gap-3 rounded-2xl border bg-card p-4">
              <label className="grid gap-1.5 text-xs font-medium">名称<input value={selected.name} onChange={(event) => void updateLibraryItem(selected.id, { name: event.target.value })} className={inputClass} /></label>
              <label className="grid gap-1.5 text-xs font-medium">说明<textarea value={selected.description} onChange={(event) => void updateLibraryItem(selected.id, { description: event.target.value })} placeholder="说明这个定义包含什么、适合在哪些事件中复用" className="min-h-20 resize-y rounded-lg border bg-background px-2.5 py-2 text-xs leading-5 outline-none" /></label>
            </div>
            <div className="rounded-2xl border bg-card p-4">
              <ContentFieldEditor title={selected.kind === "option" ? "选项默认属性" : "分组字段定义"} fields={selected.fields} values={selected.values} onAdd={(label, type) => void addLibraryField(selected.id, label, type)} onValue={(fieldId, value) => void setLibraryValue(selected.id, fieldId, value)} onDelete={(fieldId) => void deleteLibraryField(selected.id, fieldId)} />
            </div>
            <div className="rounded-2xl border bg-card p-4">
              <div className="mb-3 flex items-center justify-between"><div><h3 className="text-xs font-medium">参考素材</h3><p className="mt-0.5 text-xs text-muted-foreground">关联到共享定义的图片或文件，所有引用该选项的事件都能查看。</p></div><Button size="sm" variant="secondary" onClick={() => uploadRef.current?.click()}><Upload className="h-3.5 w-3.5" />上传</Button></div>
              <input ref={uploadRef} data-library-asset-upload type="file" accept="image/*,video/*,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (!file) return; if (file.size > 25 * 1024 * 1024) { setNotice("文件超过 25 MB，请选择更小的文件。"); return; } setNotice(""); void uploadAssetToLibraryItem(selected.id, file).catch(() => setNotice("上传未成功，请重试。")); }} />
              {notice && <p role="alert" className="mb-2 text-xs text-destructive">{notice}</p>}
              {itemRefs.length > 0 ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{itemRefs.map((ref) => { const asset = assets.find((item) => item.id === ref.assetId); if (!asset) return null; return <div key={ref.id} className="group relative overflow-hidden rounded-lg border bg-background"><div className="grid aspect-[4/3] place-items-center overflow-hidden bg-muted">{asset.kind === "image" ? <img src={assetUrls[asset.id]} alt={asset.name} className="h-full w-full object-cover" /> : asset.kind === "video" ? <video src={assetUrls[asset.id]} muted className="h-full w-full object-cover" /> : <FileText className="h-7 w-7 text-muted-foreground" />}</div><div className="flex items-center gap-1 p-2"><span className="min-w-0 flex-1 truncate text-xs">{asset.name}</span><button title="解除素材关联" onClick={() => void removeContentAssetReference(ref.id)} className="p-1 text-destructive"><X className="h-3 w-3" /></button></div></div>; })}</div> : <div className="grid h-24 place-items-center rounded-lg border border-dashed text-xs text-muted-foreground"><span className="flex items-center gap-2"><ImageIcon className="h-4 w-4" />还没有参考素材</span></div>}
              <div className="mt-3 flex gap-1.5"><select value={attachAssetId} onChange={(event) => setAttachAssetId(event.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs outline-none"><option value="">从统一资料库选择已有素材</option>{assets.filter((asset) => !itemRefs.some((ref) => ref.assetId === asset.id)).map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select><Button size="sm" variant="secondary" disabled={!attachAssetId} onClick={() => { if (attachAssetId) { void attachAssetToLibraryItem(selected.id, attachAssetId); setAttachAssetId(""); } }}>关联</Button></div>
            </div>
          </div>
          <aside className="space-y-4">
            <section className="rounded-2xl border bg-card p-4" data-material-overview>
              <h3 className="text-xs font-medium">引用概览{selected.kind === "group" && " · 含下级选项"}</h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-muted p-2.5">
                  <strong className="block text-lg font-semibold">{allReferencedEvents.length}</strong>
                  <span className="text-xs text-muted-foreground">个事件选用 · 全部</span>
                </div>
                <div className="rounded-lg bg-muted p-2.5">
                  <strong className="block text-lg font-semibold">{itemRefs.length}</strong>
                  <span className="text-xs text-muted-foreground">个参考素材</span>
                </div>
              </div>
              {!!otherEvents && <p className="mt-2 text-xs leading-5 text-muted-foreground">
                另有 {otherEvents} 个事件不在当前范围内。可停用项目，保留历史引用。
              </p>}
              {collection ? <>
                <h4 className="mt-4 border-t pt-3 text-xs font-medium">当前栏目 · {collection.name}</h4>
                <div className="mt-3 space-y-1.5 text-xs" data-material-usage="事件">
                  <h4 className="font-medium">事件 · {referencedEvents.length}</h4>
                  {!referencedEvents.length && <p className="text-muted-foreground">当前栏目暂无引用</p>}
                  {referencedEvents.map(event => <Link key={event.id} to={"/events/" + encodeURIComponent(event.id)}
                    className="block rounded-xl border bg-background p-2.5 hover:border-primary">
                    <strong>{event.title || "未命名事件"}</strong>
                    <span className="mt-1 block text-muted-foreground">{event.date} · {references.filter(node => node.eventId === event.id).map(n => n.title).join(" / ")}</span>
                  </Link>)}
                </div>
                <WorkReferences title="画布作品" works={studio} included={included} />
                <WorkReferences title="时间编排" works={arrangement} included={included} />
              </> : <p role="alert" className="mt-3 text-xs text-muted-foreground">无法确认当前栏目，已隐藏引用详情。</p>}
              <div className="mt-4 space-y-1.5 border-t pt-3 text-xs" data-material-usage="已发布模板">
                <h4 className="font-medium">已发布模板 · {linkedTemplates.length}</h4>
                <p className="text-muted-foreground">以下选择字段关联了此分组范围，实际选用见事件记录。</p>
                {linkedTemplates.map(({ template, titles }) => <div key={template.id} className="rounded-lg bg-muted p-2">
                  <strong>{template.name}{template.status === "archived" && "（已归档）"}</strong>
                  <p className="mt-1 text-muted-foreground">{titles.join(" / ")}</p>
                </div>)}
              </div>
            </section>
            <section className="rounded-2xl border bg-card p-4"><h3 className="text-xs font-medium">生命周期</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{selected.archived ? "此项目已停用，不会出现在新事件的可选列表中；历史事件仍能显示。" : "被事件引用的项目不会物理删除。删除操作会改为停用，以保护历史记录。"}</p><div className="mt-3 grid gap-2">{selected.archived ? <Button size="sm" variant="secondary" onClick={() => void updateLibraryItem(selected.id, { archived: false })}><RotateCcw className="h-3.5 w-3.5" />恢复使用</Button> : <Button size="sm" variant="secondary" onClick={() => void updateLibraryItem(selected.id, { archived: true })}><Archive className="h-3.5 w-3.5" />停用项目</Button>}<Button size="sm" variant="destructive" onClick={() => { if (window.confirm(`删除“${selected.name}”？有引用或子项时将改为停用。`)) void deleteLibraryItem(selected.id); }}><Trash2 className="h-3.5 w-3.5" />删除或停用</Button></div></section>
            <section className="rounded-2xl border bg-card p-4"><h3 className="flex items-center gap-1.5 text-xs font-medium"><BookOpen className="h-3.5 w-3.5" />个性化规则</h3><p className="mt-1.5 text-xs leading-5 text-muted-foreground">这里保存默认属性。某次事件修改品牌、颜色或尺码时，只会写入该事件的选择覆盖值，不会修改这里。</p></section>
          </aside>
        </div> : <div className="grid h-full place-items-center text-center"><div><BookOpen className="mx-auto mb-3 h-9 w-9 text-muted-foreground" /><h2 className="text-sm font-semibold">选择一个可复用内容</h2><p className="mt-1 text-xs text-muted-foreground">管理服装、道具、动作和菜品等可被多个事件重复使用的定义。</p></div></div>}
      </main>
    </div>
  );
}
