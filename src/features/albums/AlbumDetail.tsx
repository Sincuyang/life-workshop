import { useState } from "react";
import { ArrowLeft, ArrowRight, Plus, Star, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { useAppStore } from "../../store";
import { active, type Album } from "../../lib/memory/schema";
import { addAssets, albumPhotos, moveAsset, removeAsset, setCover, type Shelf } from "../../lib/memory/albumRepository";
import { AlbumPicker, Thumb } from "./AlbumPicker";
import type { Run } from "./AlbumEditor";

export function AlbumDetail({shelf,item,run,initial,consumed}: {
  shelf:Shelf;item:Album;run:Run;initial:string[];consumed:()=>void;
}) {
  const [picking,setPicking]=useState(false);
  const [viewing,setViewing]=useState("");
  const rows = albumPhotos(shelf,item);
  const missing = shelf.members.filter(link=>link.albumId===item.id && active(link)).length - rows.length;
  const ids = new Set(rows.map(p=>p.asset.id));
  const available = shelf.originals.filter(a=>!ids.has(a.id));
  const selected = initial.filter(id=>!ids.has(id));
  const preview = rows.find(row=>row.asset.id===viewing)?.asset;
  const url = useAppStore(s=>preview && s.assetUrls[preview.id]);
  const cover = rows.some(r=>r.asset.id===item.coverAssetId) ? item.coverAssetId : rows[0]?.asset.id;
  return <section data-album-detail={item.id} className="min-w-0">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="mr-auto font-semibold">素材 · {rows.length}</h3>
      <span className="text-xs text-muted-foreground">{item.sortMode==="capture"?"按拍摄日期":"手动排序"}</span>
      <Button className="h-11 px-3" data-album-add onClick={()=>setPicking(true)}><Plus size={16}/>加入素材</Button>
    </div>
    {!!initial.length && !selected.length && <p className="mt-2 text-sm text-primary">资料库选中的内容已全部在本相册。</p>}
    {missing>0 && <p className="mt-2 text-sm text-muted-foreground">{missing} 份素材暂不可用，已隐藏预览。</p>}
    {!rows.length && <p className="my-5 rounded-2xl border border-dashed p-7 text-center text-sm leading-6 text-muted-foreground">还没有素材。试试挑选第一张照片作为封面。</p>}
    <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,186px),1fr))] gap-3">
      {rows.map(({link,asset},i)=><li key={link.id} data-album-asset={asset.id} className="min-w-0 overflow-hidden rounded-2xl border bg-card">
        <button type="button" className="relative block w-full text-left" data-view-asset={asset.id} onClick={()=>setViewing(asset.id)}>
          <div className="aspect-[4/3]"><Thumb asset={asset}/></div>
          {asset.id===cover && <span className="absolute left-2 top-2 rounded-full bg-background/95 px-2.5 py-1 text-xs font-medium">封面</span>}
          <span className="block truncate px-3 pt-3 text-sm font-medium" title={asset.name}>{asset.name}</span>
          <span className="block truncate px-3 pt-1 text-xs text-muted-foreground">{asset.captureDay || "未注明拍摄日期"}</span>
        </button>
        <div className="flex justify-between p-1">
          {item.sortMode==="manual" && ([-1,1] as const).map(delta=><Button size="icon" variant="ghost" key={delta}
            className="h-11 w-11" data-move-asset={delta} disabled={!rows[i+delta]} aria-label={delta<0?"前移":"后移"} title={delta<0?"前移":"后移"}
            onClick={()=>void run(()=>moveAsset(shelf.space,item,link.id,delta),"已调整本相册顺序")}>{delta<0?<ArrowLeft size={16}/>:<ArrowRight size={16}/>}</Button>)}
          <Button data-cover-asset={asset.id} className="h-11 w-11" size="icon" variant="ghost" title="设为封面" aria-label="设为封面"
            aria-pressed={asset.id===item.coverAssetId} onClick={()=>void run(()=>setCover(shelf.space,item,asset.id),"已设为本相册封面")}>
            <Star size={16} className={asset.id===cover?"fill-primary text-primary":""}/></Button>
          <Button data-remove-asset={asset.id} className="h-11 w-11" size="icon" variant="ghost" title="移出相册" aria-label="移出相册"
            onClick={()=>void run(()=>removeAsset(shelf.space,item.id,asset.id),"已移出相册，原件仍在资料库")}><X size={17}/></Button>
        </div>
      </li>)}
    </ul>
    {picking && <AlbumPicker type="assets" items={available} initial={selected} close={()=>setPicking(false)}
      save={async ids=>{await addAssets(shelf.space,item.id,ids);consumed();}}/>}
    {!!preview && <Dialog open onOpenChange={open=>{if(!open)setViewing("");}}>
      <DialogContent className="max-h-[92dvh] w-[min(920px,calc(100vw-24px))] overflow-auto">
        <DialogHeader><DialogTitle className="break-words">{preview.name}</DialogTitle>
          <DialogDescription>{preview.captureDay || "未注明拍摄日期"} · {preview.type || "文件"}</DialogDescription></DialogHeader>
        {url && preview.kind==="image" ? <img src={url} alt={preview.name} className="mx-auto max-h-[68dvh] max-w-full object-contain"/> :
          url && preview.kind==="video" ? <video controls playsInline className="mx-auto max-h-[68dvh] max-w-full" src={url}/> :
          <p className="p-6 text-sm text-muted-foreground">请在资料库查看原件。</p>}
      </DialogContent>
    </Dialog>}
  </section>;
}
