import { hiddenEvent } from "../lib/eventPolicy";
import { useEffect, useMemo, useRef, useState } from "react";
import { liveQuery } from "dexie";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Compass, FileText,
  Folder, Frame, ImageIcon, Layers, Network, Palette, Search, Tag, X,
} from "lucide-react";
import { useAppStore } from "../store";
import { readExploreCatalog, readExploreStudioWorks } from "../lib/exploreRepository";
import { buildRelations, kindLabels, relationKey, relationNeighborhood,
  type RelationInput, type RelationNode, type Neighbor } from "../lib/contentRelations";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Button } from "./ui/button";
import "./contentRelations.css";

const icons = {
  asset: ImageIcon, event: FileText, work: Frame, plan: CalendarDays, theme: Compass,
  collection: Folder, workspace: Layers, option: Tag, scheme: Palette,
};
const states = { active: "", archived: "已归档或停用", recycled: "已回收", missing: "已失效" };
const filters = ["全部", "直接", "间接", "非活跃"] as const;
const statusOf = (item: Neighbor) => states[item.node.status] || (item.via.length ? "间接" : "直接");
const uid = (item: Neighbor) => item.direction + ":" + item.node.key;

function Thumbnail({ node }: { node: RelationNode }) {
  const url = useAppStore(s => node.kind === "asset" && node.status === "active" &&
    s.assets.find(a => a.id === node.id)?.kind === "image" ? s.assetUrls[node.id] : undefined);
  const [failed, fail] = useState("");
  const Icon = icons[node.kind];
  return <span className="cr-icon" data-kind={node.kind} aria-hidden="true">
    {url && url !== failed ? <img alt="" src={url} onError={() => fail(url)}/> : <Icon size={19}/>}
  </span>;
}

function Branch({ sources, items, active, pick }: {
  sources?: boolean; items: Neighbor[]; active: string; pick: (id: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  const page = Math.min(offset, Math.max(0, Math.ceil(items.length / 3) - 1));
  const visible = items.slice(page * 3, page * 3 + 3);
  const label = sources ? "来源" : "去处";
  return <section className={"cr-side " + (sources ? "cr-left" : "cr-right")} aria-label={label}>
    <header><strong>{label} · {items.length}</strong>
      {items.length > 3 && <span>
        <button aria-label={label + "上一页"} disabled={!page} onClick={() => { pick(""); setOffset(page - 1); }}><ChevronLeft size={16}/></button>
        {page + 1}/{Math.ceil(items.length / 3)}
        <button aria-label={label + "下一页"} disabled={(page + 1) * 3 >= items.length} onClick={() => { pick(""); setOffset(page + 1); }}><ChevronRight size={16}/></button>
      </span>}
    </header>
    <div className="cr-branches">
      {visible.map(item => <button key={uid(item)} data-cr-neighbor={item.node.kind}
        data-cr-status={item.node.status} data-indirect={!!item.via.length}
        aria-pressed={uid(item) === active} className="cr-tile" onClick={() => pick(uid(item))}>
        <Thumbnail node={item.node}/>
        <span><strong>{item.node.title}</strong><small>{kindLabels[item.node.kind]} · {statusOf(item)}</small></span>
        <ArrowRight className="cr-arrow" size={14} aria-hidden/>
      </button>)}
      {!visible.length && <p>暂无{label}</p>}
    </div>
  </section>;
}

function useRelations(workspace: RelationInput["workspace"]) {
  const { collections, events, assets, assetRefs, contentRelations, importantEvents,
    eventContentNodes, contentLibraryItems, presentations } = useAppStore();
  const [data, setData] = useState<Pick<RelationInput, "themes" | "works"> | null>();
  useEffect(() => {
    const subscription = liveQuery(async () => {
      const [catalog, works] = await Promise.all([readExploreCatalog(workspace.id), readExploreStudioWorks(workspace.id)]);
      return { themes: catalog.themes, works };
    }).subscribe({ next: setData, error: () => setData(null) });
    return () => subscription.unsubscribe();
  }, [workspace.id]);
  const graph = useMemo(() => buildRelations({ workspace, collections, events:events.filter(e=>!hiddenEvent(e)), assets, assetRefs,
    contentRelations, importantEvents, eventContentNodes, contentLibraryItems, presentations,
    themes: data?.themes ?? [], works: data?.works ?? [],
  }), [workspace, collections, events, assets, assetRefs, contentRelations, importantEvents,
    eventContentNodes, contentLibraryItems, presentations, data]);
  return { graph, loading: data === undefined, partial: data === null };
}

function RelationsMap({ workspace, initial, close }: {
  workspace: RelationInput["workspace"]; initial?: string; close: () => void;
}) {
  const { graph, loading, partial } = useRelations(workspace);
  const navigate = useNavigate();
  const currentCollection = useAppStore(s => s.activeCollectionId);
  const [path, setPath] = useState<string[]>([]);
  const scroll = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<typeof filters[number]>("全部");
  const [active, pick] = useState("");
  const [start, setStart] = useState("");
  useEffect(() => {
    if (start || loading) return;
    const event = [...graph.nodes.values()].find(node =>
      node.kind === "event" && node.status === "active" && graph.links.get(node.key)!.sources.size > 0);
    setStart(initial || event?.key || relationKey("workspace", workspace.id));
  }, [initial, start, graph, loading, workspace.id]);
  const center = path[path.length - 1] || start;
  const node = graph.nodes.get(center);
  const neighbors = useMemo(() => relationNeighborhood(graph, center), [graph, center]);
  const visible = neighbors.filter(item => filter === "全部" || (filter === "非活跃"
    ? item.node.status !== "active" : statusOf(item) === filter))
    .sort((a, b) => Number(a.node.status !== "active") - Number(b.node.status !== "active"));
  const selection = visible.find(item => uid(item) === active);
  const detail = selection?.node ?? node;
  const search = query.trim().toLowerCase();
  const matches = search ? [...graph.nodes.values()].filter(n => n.status === "active" &&
    (n.title + " " + n.detail + " " + kindLabels[n.kind]).toLowerCase().includes(search)) : [];
  function move(next?: RelationNode) {
    scroll.current?.scrollTo(0, 0);
    setPath(prev => next ? next.key === center ? prev : [...prev, next.key] : prev.slice(0, -1));
    setFilter("全部"); pick(""); setQuery("");
  }
  const destination = detail?.status === "active" ? (
    detail.kind === "event" ? "/events/" + encodeURIComponent(detail.id)
    : detail.kind === "asset" ? "/library?asset=" + encodeURIComponent(detail.id)
    : detail.kind === "theme" ? "/explore?theme=" + encodeURIComponent(detail.id)
    : detail.kind === "work" && detail.collectionId === currentCollection ? "/studio?board=" + encodeURIComponent(detail.id)
    : ""
  ) : "";
  const valid = node?.status === "active";
  return <>
    <div className="cr-heading">
      <DialogTitle>内容关联图</DialogTitle>
      <DialogDescription>{workspace.name} · 仅查看此空间及共享内容。实线为直接引用，虚线为间接引用。</DialogDescription>
    </div>
    <div className="cr-scroll" ref={scroll}>
    <div className="cr-tools">
      <button className="cr-back" type="button" aria-label="返回上个中心" disabled={!path.length} onClick={() => move()}><ArrowLeft size={17}/></button>
      <label><Search size={16}/><input aria-label="查找关联中心" placeholder="查找事件、照片、主题或作品" type="search" value={query}
        onChange={e => setQuery(e.target.value)} onKeyDown={e => {
          if (e.key === "Enter" && matches.length === 1 && !e.nativeEvent.isComposing) move(matches[0]);
        }}/>
        {query && <button aria-label="清空查找" onClick={() => setQuery("")}><X size={15}/></button>}
      </label>
      <div className="cr-filters">{filters.map(label => <button key={label} data-cr-filter={label} aria-pressed={filter === label}
        onClick={() => { setFilter(label); pick(""); setQuery(""); }}>{label}</button>)}</div>
    </div>
    {partial && <p className="cr-warning" role="status">未能读取主题和作品，部分关系暂不可用。</p>}
    {loading ? <p className="cr-blank" role="status">正在读取关联…</p> :
      search ? <div className="cr-results">
        <p>{matches.length ? matches.length > 80 ? "显示前 80 项，请细化查找" : "选择一项作为中心" : "未找到可用内容，试试其他名称"}</p>
        {matches.slice(0, 80).map(n => <button key={n.key} onClick={() => move(n)} data-cr-result={n.kind}>
          <Thumbnail node={n}/><span><strong>{n.title}</strong><small>{kindLabels[n.kind]} · {n.detail}</small></span>
        </button>)}
      </div> : !valid ? <p className="cr-blank" role="status">
        {node ? states[node.status] : "该内容已移除或不在当前工作空间"}，请查找其他内容。
      </p> :
      <>
        <div className="cr-plot">
          <Branch key={center + "l" + filter} sources items={visible.filter(n => n.direction === "sources")} active={active} pick={pick}/>
          <button className="cr-center" data-cr-center={node.kind} aria-label={"当前中心 " + node.title} onClick={() => pick("")}>
            <Thumbnail node={node}/><strong>{node.title}</strong><small>{kindLabels[node.kind]} · 中心</small>
          </button>
          <Branch key={center + "r" + filter} items={visible.filter(n => n.direction === "uses")} active={active} pick={pick}/>
        </div>
        {detail && <section className="cr-detail" data-cr-detail aria-live="polite">
          <div>
            <small>{kindLabels[detail.kind]} · {selection ? statusOf(selection) : "当前中心"}</small>
            <h3>{detail.title}</h3><p>{detail.detail}</p>
            {selection ? <>
              {selection.via.length ? <div className="cr-via">
                经过 {selection.via.map(entry => <button key={entry.key} onClick={() => move(entry)}>{entry.title}</button>)}
              </div> : <p>{selection.direction === "sources" ? "来源" : "去处"} · {selection.reasons.join("、")}</p>}
              {detail.status !== "active" && <p>仅展示保留的引用，不参与间接关联。</p>}
            </> : <p>{neighbors.length ? "点选相邻内容查看关系，或查找新的中心。" : "暂未发现与此内容相关的记录。"}</p>}
          </div>
          <div className="cr-actions">
            {destination && <Button variant="secondary" data-cr-open onClick={() => { close(); navigate(destination); }}>打开原件</Button>}
            {selection && detail.status === "active" && <Button data-cr-move onClick={() => move(detail)}>设为中心</Button>}
          </div>
        </section>}
      </>}
    </div>
  </>;
}

export function ContentRelations({ target, compact = false }: { target?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const workspace = useAppStore(state => state.workspaces.find(w => w.id === state.activeWorkspaceId));
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button disabled={!workspace} data-content-relations={target ?? "browse"} variant={compact ? "ghost" : "secondary"}
        aria-label="查看内容关联图" title="查看内容关联图" className="shrink-0" size={compact ? "icon" : "sm"}>
        <Network size={17}/>{!compact && "内容关联图"}
      </Button>
    </DialogTrigger>
    {open && workspace && <DialogContent className="cr-dialog" data-relations-dialog onOpenAutoFocus={e => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).focus();
    }}>
      <RelationsMap key={workspace.id} workspace={workspace} initial={target} close={() => setOpen(false)}/>
    </DialogContent>}
  </Dialog>;
}

