import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { addTag, labelsFor, renameTag, unlinkTag, type TagTarget } from "../../lib/memory/tagRepository";
import type { Shelf } from "../../lib/memory/albumRepository";
import type { Tag } from "../../lib/memory/schema";
import { field, type Run } from "./AlbumEditor";

export function TagEditor({shelf, target, run}: {shelf:Shelf;target:TagTarget;run:Run}) {
  const [value,setValue] = useState(""), [editing,setEditing] = useState<Tag>();
  const list = useId();
  const labels = labelsFor(shelf,target);
  function reset(){ setValue("");setEditing(undefined); }
  return <section className="grid gap-3 rounded-2xl border bg-card p-4">
    <h3 className="font-semibold">标签</h3>
    {!!labels.length && <div className="flex flex-wrap gap-2">{labels.map(tag=>
      <div key={tag.id} className="flex max-w-full items-center rounded-xl bg-accent text-sm text-accent-foreground">
        <button className="min-h-10 min-w-0 truncate pl-3" data-edit-tag={tag.id} title="重命名标签" onClick={()=>{setValue(tag.displayName);setEditing(tag);}}>#{tag.displayName}</button>
        <button className="grid h-10 w-10 shrink-0 place-items-center" data-remove-tag={tag.id} aria-label={"移除标签 "+tag.displayName}
          onClick={()=>void run(async()=>{await unlinkTag(shelf.space,target,tag.id);if(editing?.id===tag.id)reset();},"已移除此处标签")}><X size={14}/></button>
      </div>)}</div>}
    {editing && <p className="text-xs leading-5 text-muted-foreground">重命名会更新所有使用此标签的相册和时间线。</p>}
    <form className="flex items-center gap-2" onSubmit={e=>{
      e.preventDefault();
      if(!value.trim())return;
      void run(async()=>{
        if(editing) await renameTag(shelf.space,editing,value);
        else await addTag(shelf.space,target,value);
        reset();
      },editing?"标签已重命名":"标签已添加");
    }}>
      <input className={field} data-tag-input list={editing?undefined:list} value={value} onChange={e=>setValue(e.target.value)}
        aria-label={editing?"新标签名称":"添加标签"} placeholder={editing?"标签名称":"输入或选择标签"} maxLength={32} />
      <datalist id={list}>{shelf.tags.map(tag=><option key={tag.id} value={tag.displayName}/>)}</datalist>
      <Button className="h-11 px-3" data-tag-add variant="secondary" disabled={!value.trim()} aria-label={editing?"保存标签":"添加标签"}>{editing?"保存":<Plus size={17}/>}</Button>
    </form>
    {editing ? <button className="text-left text-sm text-primary" onClick={reset}>取消重命名</button> :
      !!labels.length && <p className="text-xs text-muted-foreground">点标签可改名，点 × 只解除此处标注。</p>}
  </section>;
}
