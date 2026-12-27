import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { db } from "../db";
import { useAppStore } from "../store";
import { preset, type Art } from "../lib/axisArt";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";

export type Scheme = { id: string; name: string; art: Art };
export type Library = { chosen: string; list: Scheme[] };
export type SavedArt = Scheme & { source: string; label: string; refId: string };

export function useArtLibrary(enabled: boolean) {
  const collections = useAppStore(state => state.collections);
  const presentations = useAppStore(state => state.presentations);
  const [entries, setEntries] = useState<SavedArt[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const subscription = liveQuery(async () => {
      const rows = await db.settings.bulkGet(collections.map(c => "axis.art.v1." + c.id));
      return rows.flatMap((row, index) => {
        const source = collections[index];
        const list = (row?.value as Library | undefined)?.list;
        if (!Array.isArray(list)) return [];
        return list.filter(s => s?.art?.node && s.art.stops?.length && typeof s.name === "string")
          .map(s => ({ ...s, source: source.id, label: source.name, refId: JSON.stringify([source.id, s.id]) }));
      });
    }).subscribe({ next: list => { setEntries(list); setError(false); }, error: () => setError(true) });
    return () => subscription.unsubscribe();
  }, [collections, enabled]);
  const saved = enabled ? presentations.flatMap(p => {
    const source = collections.find(c => c.id === p.collectionId);
    const art = p.display?.art;
    return source && art && p.display?.preset === "art"
      ? [{ id: p.id, name: p.name, art, source: source.id, label: source.name + " · 展示方案", refId: "presentation:" + p.id }]
      : [];
  }) : [];
  return { entries: [...saved, ...entries], error };
}

export function portableArt(art: Art): Art {
  const { asset: _asset, ...node } = art.node;
  return { ...art, overrides: {}, photo: "", birth: preset(0).birth, node,
    tracks: preset(0).tracks, palette: [5, 6, 11].includes(art.palette) ? 1 : art.palette };
}

export function ArtLibrary({ entries, select, close, error }: {
  entries: SavedArt[]; select: (entry: SavedArt) => void; close: () => void; error: boolean;
}) {
  const [query, search] = useState("");
  const [source, filter] = useState("");
  const matches = entries.filter(s => (!source || s.source === source) &&
    (s.name + " " + s.label).toLowerCase().includes(query.trim().toLowerCase()));
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="max-h-[85dvh] overflow-auto p-5" onKeyDown={e => e.stopPropagation()}>
      <DialogTitle>艺术轴方案库</DialogTitle>
      <DialogDescription>选择设计，用当前内容播放。跨栏目仅复用通用样式。</DialogDescription>
      <div className="flex flex-wrap gap-2">
        <input className="min-w-0 flex-1 rounded-lg border bg-background p-2" type="search" placeholder="搜索方案或栏目" value={query} onChange={e => search(e.target.value)} />
        <select className="max-w-[45%] rounded-lg border bg-background" aria-label="来源栏目" value={source} onChange={e => filter(e.target.value)}>
          <option value="">全部栏目</option>
          {Array.from(new Map(entries.map(s => [s.source, s.label])), ([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select>
      </div>
      {matches.map(s => <button key={s.refId} className="flex w-full items-center gap-3 rounded-xl border p-3 text-left hover:bg-secondary" onClick={() => select(s)}>
        <span className="h-10 w-14 shrink-0 rounded-lg" style={{background: s.art.bg, borderBottom: "5px solid " + s.art.node.fill}}/>
        <span className="min-w-0 break-words">{s.name}<small className="block text-muted-foreground">{s.label}</small></span>
      </button>)}
      {!matches.length && <p>{error ? "方案读取失败，请重新打开" : entries.length ? "没有匹配的方案" : "请先在时间轴设计中保存方案"}</p>}
    </DialogContent>
  </Dialog>;
}
