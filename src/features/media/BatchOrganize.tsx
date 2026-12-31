import { useEffect, useRef, useState } from "react";
import { Images, Layers, Tags } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import { useAppStore } from "../../store";
import { assetCategories, organizeBatch, readBatch, splitAssetTags, type BatchSelection } from "../../lib/memory/batchOrganize";
import "./BatchOrganize.css";

type Props = { ids: string[]; close: () => void; done: (message: string) => void };
const sections = [
  {id:"albums", name:"相册", Icon:Images},
  {id:"tags", name:"标签", Icon:Tags},
  {id:"category", name:"分类", Icon:Layers},
] as const;
const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(item => item !== id) : [...ids,id];
const explain = (error: unknown) => error instanceof Error && error.name === "Error" ? error.message : "无法整理，请检查存储空间或重新打开。";

export function BatchOrganize({ids,close,done}: Props) {
  const space = useAppStore(s => s.activeWorkspaceId);
  const [initial] = useState(() => ({space, ids:[...new Set(ids)]}));
  const [data,setData] = useState<BatchSelection>();
  const [section,setSection] = useState<typeof sections[number]["id"]>("albums");
  const [albumIds,setAlbums] = useState<string[]>([]);
  const [addTags,setAdd] = useState("");
  const [removeTags,setRemove] = useState<string[]>([]);
  const [category,setCategory] = useState("");
  const [query,setQuery] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const saving = useRef(false);
  const changed = initial.space !== space || JSON.stringify(initial.ids) !== JSON.stringify([...new Set(ids)]);
  useEffect(() => {
    let live = true;
    readBatch(initial.space,initial.ids).then(snapshot => {
      if (live) setData(snapshot);
    }, e => { if (live) setError(explain(e)); });
    return () => { live = false; };
  },[initial]);

  const adding = splitAssetTags(addTags);
  const counts = {albums:albumIds.length, tags:adding.length + removeTags.length, category:Number(!!category)};
  const pending = counts.albums + counts.tags + counts.category;
  const filtered = data?.albums.filter(album => album.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const warning = changed ? "工作空间或选择已变化，请取消后重新整理。"
    : adding.some(tag => removeTags.includes(tag)) ? "不能同时添加和移除同一个标签。" : error;
  async function apply() {
    if (!data || changed || !pending || saving.current) return;
    saving.current = true;
    setBusy(true);
    let result;
    try {
      result = await organizeBatch(data,{albumIds,addTags,removeTags,category});
    } catch (err) {
      saving.current = false;
      setBusy(false);
      setError(explain(err));
      return;
    }
    done([result.updated && "已更新 " + result.updated + " 项素材",
      result.changedAlbums && "已向 " + result.changedAlbums + " 个相册添加 " + result.links + " 项关联"]
      .filter(Boolean).join("，") || "所选素材已符合整理条件");
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving.current) close(); }}>
    <DialogContent data-batch-organize="" onOpenAutoFocus={e => {
      e.preventDefault();
      e.currentTarget instanceof HTMLElement && e.currentTarget.focus();
    }}>
      <div className="bo-heading">
        <DialogTitle>批量整理</DialogTitle>
        <DialogDescription>已选 {initial.ids.length} 项素材 · 可组合操作后一起应用</DialogDescription>
      </div>
      <div className="bo-sections" role="group" aria-label="整理方式">
        {sections.map(({id,name,Icon}) => <button type="button" key={id} data-organize-section={id}
          aria-pressed={section===id} disabled={busy} onClick={()=>setSection(id)}>
          <Icon size={16}/>{name}{!!counts[id] && <span>{counts[id]}</span>}
        </button>)}
      </div>
      <fieldset key={section} className="bo-body" disabled={busy || changed} onChange={()=>setError("")}>
        {!data && !error && <p role="status">正在读取素材…</p>}
        {data && section==="albums" && <>
          {!data.albums.length ? <p>当前工作空间还没有相册。可先整理标签和分类。</p> : <>
            <p>可多选。自动收录的素材会继续跟随规则，其余手动加入。</p>
            {data.albums.length > 6 && <input type="search" value={query} onChange={e=>setQuery(e.target.value)}
              placeholder="搜索相册" aria-label="搜索相册"/>}
            {!filtered.length && <p>没有找到匹配的相册。</p>}
            {filtered.map(album => <label key={album.id} className="bo-option">
              <input type="checkbox" data-organize-album={album.id} checked={albumIds.includes(album.id)}
                onChange={()=>setAlbums(toggle(albumIds,album.id))}/>
              <strong>{album.name}</strong>
              {album.rule && <span>{album.rule.kind==="timeline"?"跟随时间线":"智能相册"}</span>}
            </label>)}
          </>}
        </>}
        {data && section==="tags" && <>
          <label className="bo-field">添加标签<input data-organize-add-tags="" value={addTags}
            placeholder="例如 旅行、雪山" onChange={e=>setAdd(e.target.value)}/></label>
          <p>多个标签用空格或逗号隔开，每项最多 12 个。已有标签会保留。</p>
          {!!data.tagCounts.size && <><h3>勾选要移除的标签</h3>
            {Array.from(data.tagCounts, ([tag,count]) => <label key={tag} className="bo-option">
              <input type="checkbox" data-organize-remove-tag={tag} checked={removeTags.includes(tag)}
                onChange={()=>setRemove(toggle(removeTags,tag))}/>
              <strong>{tag}</strong><span>{count} 项</span>
            </label>)}
          </>}
        </>}
        {data && section==="category" && <>
          <label className="bo-field">统一分类
            <select data-organize-category="" value={category} onChange={e=>setCategory(e.target.value)}>
              <option value="">保留原分类</option>
              {assetCategories.map(name=><option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <p>选择后会替换所选素材的原分类，事件分类保持不变。</p>
        </>}
      </fieldset>
      {warning && <p role="alert" className="bo-error">{warning}</p>}
      <div className="bo-actions">
        <Button type="button" variant="secondary" disabled={busy} onClick={close}>取消</Button>
        <Button type="button" data-organize-apply="" disabled={busy||!data||!pending||changed||!!warning}
          onClick={apply}>{busy ? "整理中…" : "应用整理"}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
