import { useMemo, useState, type PointerEvent } from "react";
import { Check, ChevronRight, Folder, GripVertical, Search, Tag, Video } from "lucide-react";
import { useAppStore } from "../store";
import type { ContentLibraryItemRecord as Item } from "../types";
import "./materialPicker.css";

interface Props {
  onPick: (item: Item) => void;
  onGrab?: (item: Item, event: PointerEvent<HTMLElement>) => void;
  groupId?: string;
  selectedIds?: string[];
}

type Entry = { item: Item; parents: Item[] };

// Walk from the root even for scoped fields. An archived ancestor hides its
// subtree from new choices, while saved event selections keep their own IDs.
export function libraryEntries(items: Item[], showArchived = false) {
  const children = new Map<string | null, Item[]>();
  for (const item of items) {
    if (item.archived && !showArchived) continue;
    const siblings = children.get(item.parentId) ?? [];
    siblings.push(item);
    children.set(item.parentId, siblings);
  }
  const entries: Entry[] = [];
  const pending: Entry[] = [];
  const seen = new Set<string>();
  function enqueue(id: string | null, parents: Item[]) {
    const siblings = children.get(id) ?? [];
    siblings.sort((a, b) => a.sortOrder - b.sortOrder);
    for (let i = siblings.length - 1; i >= 0; i--) pending.push({ item: siblings[i], parents });
  }
  enqueue(null, []);
  while (pending.length) {
    const entry = pending.pop()!;
    if (seen.has(entry.item.id)) continue;
    seen.add(entry.item.id);
    entries.push(entry);
    if (entry.item.kind === "group") enqueue(entry.item.id, [...entry.parents, entry.item]);
  }
  return entries;
}

export function matchesLibraryEntry({ item, parents }: Entry, query: string) {
  return [item.name, item.description, ...parents.map(parent => parent.name)]
    .some(text => text.toLowerCase().includes(query.trim().toLowerCase()));
}

export function useLibraryCovers() {
  const assets = useAppStore(s => s.assets);
  const refs = useAppStore(s => s.assetRefs);
  const urls = useAppStore(s => s.assetUrls);
  return useMemo(() => {
    const media = new Map(assets.map(asset => [asset.id, asset]));
    const covers = new Map<string, string>();
    for (const ref of refs) {
      if (ref.targetType !== "libraryItem" || !ref.targetId || !urls[ref.assetId]) continue;
      const kind = media.get(ref.assetId)?.kind;
      if (kind === "image" || (kind === "video" && !covers.has(ref.targetId))) {
        covers.set(ref.targetId, ref.assetId);
      }
    }
    return (id: string) => {
      const asset = media.get(covers.get(id) ?? "");
      return asset && { url: urls[asset.id], video: asset.kind === "video" };
    };
  }, [assets, refs, urls]);
}

export function LibraryThumbnail({ item, cover }: {
  item: Item; cover?: { url: string; video: boolean };
}) {
  const [failed, setFailed] = useState("");
  const Icon = item.kind === "group" ? Folder : cover?.video ? Video : Tag;
  return <span className="mp-thumbnail" aria-hidden>
    {cover && failed !== cover.url ? cover.video
      ? <video muted playsInline preload="metadata" src={cover.url} onError={() => setFailed(cover.url)} />
      : <img alt="" loading="lazy" draggable={false} src={cover.url} onError={() => setFailed(cover.url)} />
      : <Icon size={16}/>}
  </span>;
}

export function MaterialPicker({ groupId, selectedIds = [], onPick, onGrab }: Props) {
  const items = useAppStore(s => s.contentLibraryItems);
  const cover = useLibraryCovers();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState("");
  const entries = useMemo(() => libraryEntries(items), [items]);
  const root = groupId ? entries.find(e => e.item.id === groupId && e.item.kind === "group") : undefined;
  const current = entries.find(e => e.item.id === open && e.item.kind === "group" &&
    (!groupId || e.parents.some(p => p.id === groupId))) ?? root;
  const path = current ? [...current.parents, current.item].slice(root?.parents.length ?? 0) : [];
  const id = current?.item.id ?? null;
  const search = query.trim();
  const unavailable = groupId && !root;
  const results = unavailable ? [] : entries.filter(entry => search
    ? (!id || entry.parents.some(p => p.id === id)) && matchesLibraryEntry(entry, search)
    : entry.item.parentId === id);
  const visit = (next: string) => { setOpen(next); setQuery(""); };
  return <div className="mp-picker" data-material-picker>
    <label className="mp-search">
      <Search size={15}/>
      <input type="search" aria-label="搜索可复用内容" placeholder="搜索名称、说明或分组" value={query}
        onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}/>
    </label>
    <div className="mp-path" aria-label="当前分组">
      {!groupId && <button type="button" onClick={() => visit("")}>全部</button>}
      {path.map((p, i) => <span key={p.id}>
        {(!groupId || i > 0) && <ChevronRight size={13}/>}
        <button type="button" title={p.name} onClick={() => visit(p.id)}>{p.name}</button>
      </span>)}
    </div>
    <div className="mp-list" key={id}>
      {results.length === 0 && <p className="mp-hint">{unavailable ? "原分组已停用或不可用" : search
        ? "此范围内没有匹配项目" : "这里暂无可用选项"}</p>}
      {results.map(({ item, parents }) => {
        const group = item.kind === "group";
        const selected = !group && selectedIds.includes(item.id);
        return <div key={item.id} className="mp-row" data-picked={selected}>
          <button type="button" className="mp-pick" data-material-item={item.id} disabled={selected}
            onClick={() => group ? visit(item.id) : onPick(item)}>
            <LibraryThumbnail item={item} cover={cover(item.id)}/>
            <span className="mp-copy">
              <strong>{item.name || "未命名"}</strong>
              {item.description && <span>{item.description}</span>}
              {search && parents.length > 0 && <small>{parents.map(p => p.name).join(" / ")}</small>}
            </span>
            {group && <ChevronRight size={16}/>}
            {selected && <Check size={16} aria-label="已选"/>}
          </button>
          {!group && !selected && onGrab && <button type="button" className="mp-grip" aria-label={"拖动 " + item.name}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              event.stopPropagation();
              onGrab(item, event);
            }}
            onClick={e => { if (!e.detail) onPick(item); }}><GripVertical size={16}/></button>}
        </div>;
      })}
    </div>
  </div>;
}
