import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Route, Star, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { useAppStore } from "../../store";
import { active, type Album } from "../../lib/memory/schema";
import { addAssets, albumPhotos, excludedPhotos, moveAsset, removeAsset, restoreExcluded, setCover, type Shelf } from "../../lib/memory/albumRepository";
import { AlbumPicker, Thumb } from "./AlbumPicker";
import { AlbumImport } from "./AlbumImport";
import { AlbumTimeline } from "./AlbumTimeline";
import { useAlbumPages } from "./AlbumPages";
import { describeRule } from "./AlbumRules";
import type { Run } from "./AlbumEditor";

export function AlbumDetail({shelf,item,run,initial,consumed}: {
  shelf:Shelf;item:Album;run:Run;initial:string[];consumed:()=>void;
}) {
  const [picking,setPicking]=useState(false);
  const [viewing,setViewing]=useState("");
  const [timeline,setTimeline]=useState<string[]>([]);
  const [showExcluded,setShowExcluded]=useState(false);
  const {rows,excluded,ids,missing,automatic,available}=useMemo(()=>{
    const rows=albumPhotos(shelf,item);
    const ids=new Set(rows.map(p=>p.asset.id));
    return {rows,ids,excluded:item.rule ? excludedPhotos(shelf,item) : [],
      missing:shelf.members.filter(link=>link.albumId===item.id && active(link)).length-rows.length,
      automatic:rows.filter(p=>p.link.automatic).length,
      available:shelf.originals.filter(a=>!ids.has(a.id))};
  },[shelf,item]);
  const grid=useAlbumPages(rows,"相册素材");
  const photos=useMemo(()=>{
    if (!timeline.length) return [];
    const members=new Map(rows.map(row=>[row.asset.id,row.asset]));
    return timeline.flatMap(id=>members.get(id)??[]);
  },[rows,timeline]);
  const omitted=useAlbumPages(excluded,"已排除",12);
  const selected = initial.filter(id=>!ids.has(id));
  const preview = viewing ? rows.find(row=>row.asset.id===viewing)?.asset : undefined;
  const url = useAppStore(s=>preview && s.assetUrls[preview.id]);
  const cover = item.coverAssetId && ids.has(item.coverAssetId) ? item.coverAssetId : rows[0]?.asset.id;
  const removeLabel=item.rule?"从本相册排除":"移出相册";
  return <section data-album-detail={item.id} className="min-w-0">
    {item.rule && <div className="mb-4 rounded-2xl bg-accent p-4 text-sm text-accent-foreground" data-album-source={item.rule.kind}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{item.rule.kind==="smart"?"智能相册":"跟随时间线"}</strong>
        <span className="text-xs">自动 {automatic} 份 · 手动固定 {rows.length-automatic} 份</span>
      </div>
      <p className="mt-2 break-words">{describeRule(item.rule,shelf)}</p>
      <p className="mt-1 text-xs leading-5">手动加入或设为封面的素材会固定保留。移出只影响此相册，可在「已排除」中恢复跟随。</p>
      {!!excluded.length && <>
        <Button variant="secondary" className="mt-2 h-11 rounded-xl" data-show-excluded aria-expanded={showExcluded}
          onClick={()=>setShowExcluded(prev=>!prev)}>{showExcluded?"收起":"查看"}已排除 · {excluded.length}</Button>
        {showExcluded && <div className="mt-2 rounded-xl bg-card p-3 text-foreground" ref={omitted.start}>
          <p className="text-xs leading-5 text-muted-foreground">恢复后，符合当前条件的素材才会再次出现。也可通过「加入素材」固定保留。</p>
          {omitted.rows.map(asset=><div key={asset.id} className="mt-2 flex items-center gap-2">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg"><Thumb asset={asset}/></div>
            <span className="min-w-0 flex-1 truncate" title={asset.name}>{asset.name}</span>
            <Button variant="secondary" className="h-11 shrink-0 px-2" data-restore-excluded={asset.id}
              onClick={()=>void run(()=>restoreExcluded(shelf.space,item.id,asset.id),"已恢复跟随，符合条件时会自动收录")}>恢复跟随</Button>
          </div>)}
          {omitted.nav}
        </div>}
      </>}
    </div>}
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="mr-auto font-semibold">素材 · {rows.length}</h3>
      <span className="text-xs text-muted-foreground">{item.sortMode==="capture"?"按拍摄日期":"手动排序"}</span>
    </div>
    <AlbumImport space={shelf.space} albumId={item.id} initialCount={selected.length} members={ids}
      chooseLibrary={()=>setPicking(true)} timeline={setTimeline}/>
    {!!timeline.length && <AlbumTimeline album={item} photos={photos} events={shelf.events} close={()=>setTimeline([])}/>}
    {!!initial.length && !selected.length && <p className="mt-2 text-sm text-primary">资料库选中的内容已全部在本相册。</p>}
    {missing>0 && <p className="mt-2 text-sm text-muted-foreground">{missing} 份素材暂不可用，已隐藏预览。</p>}
    {!rows.length && <p className="my-5 rounded-2xl border border-dashed p-7 text-center text-sm leading-6 text-muted-foreground">
      {item.rule?"暂时没有符合条件的素材。可以编辑收录条件，或手动加入素材。":"还没有素材。试试挑选第一张照片作为封面。"}</p>}
    <div ref={grid.start}/>
    <ul className={item.rule?"mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(164px,1fr))]":
      "mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,186px),1fr))] gap-3"}>
      {grid.rows.map(({link,asset},i)=><li key={link.id} data-album-asset={asset.id} data-album-auto={link.automatic || undefined}
        className="min-w-0 overflow-hidden rounded-2xl border bg-card">
        <button type="button" className="relative block w-full text-left" data-view-asset={asset.id} onClick={()=>setViewing(asset.id)}>
          <div className="aspect-[4/3]"><Thumb asset={asset}/></div>
          {asset.id===cover && <span className="absolute left-2 top-2 rounded-full bg-background/95 px-2.5 py-1 text-xs font-medium">封面</span>}
          {item.rule && <span className="absolute right-2 top-2 rounded-full bg-background/95 px-2 py-1 text-xs font-medium">{link.automatic?"自动":"固定"}</span>}
          <span className="block truncate px-3 pt-3 text-sm font-medium" title={asset.name}>{asset.name}</span>
          <span className="block truncate px-3 pt-1 text-xs text-muted-foreground">{asset.captureDay || "未注明拍摄日期"}</span>
        </button>
        <div className="flex justify-between p-1">
          {!item.rule && item.sortMode==="manual" && ([-1,1] as const).map(delta=><Button size="icon" variant="ghost" key={delta}
            className="h-11 w-11" data-move-asset={delta} disabled={!rows[grid.offset+i+delta]} aria-label={delta<0?"前移":"后移"} title={delta<0?"前移":"后移"}
            onClick={()=>void run(()=>moveAsset(shelf.space,item,link.id,delta),"已调整本相册顺序")}>{delta<0?<ArrowLeft size={16}/>:<ArrowRight size={16}/>}</Button>)}
          <Button data-cover-asset={asset.id} className="h-11 w-11" size="icon" variant="ghost"
            title={link.automatic?"设为封面并固定":"设为封面"} aria-label={link.automatic?"设为封面并固定":"设为封面"}
            aria-pressed={asset.id===item.coverAssetId} onClick={()=>void run(()=>setCover(shelf.space,item,asset.id),
              link.automatic?"已设为封面并固定保留":"已设为本相册封面")}>
            <Star size={16} className={asset.id===cover?"fill-primary text-primary":""}/></Button>
          <Button data-remove-asset={asset.id} className="h-11 w-11" size="icon" variant="ghost" title={removeLabel} aria-label={removeLabel}
            onClick={()=>void run(()=>removeAsset(shelf.space,item.id,asset.id),item.rule?"已排除，原件仍在资料库":"已移出相册，原件仍在资料库")}><X size={17}/></Button>
        </div>
      </li>)}
    </ul>
    {grid.nav}
    {picking && <AlbumPicker type="assets" fixed={!!item.rule} items={available} initial={selected} close={()=>setPicking(false)}
      save={async ids=>{await addAssets(shelf.space,item.id,ids);consumed();}}/>}
    {!!preview && <Dialog open onOpenChange={open=>{if(!open)setViewing("");}}>
      <DialogContent className="max-h-[92dvh] w-[min(920px,calc(100vw-24px))] overflow-auto">
        <DialogHeader><DialogTitle className="break-words">{preview.name}</DialogTitle>
          <DialogDescription>{preview.captureDay || "未注明拍摄日期"} · {preview.type || "文件"}</DialogDescription></DialogHeader>
        {url && preview.kind==="image" ? <img src={url} alt={preview.name} className="mx-auto max-h-[68dvh] max-w-full object-contain"/> :
          url && preview.kind==="video" ? <video controls playsInline className="mx-auto max-h-[68dvh] max-w-full" src={url}/> :
          <p className="p-6 text-sm text-muted-foreground">请在资料库查看原件。</p>}
        {preview.kind==="image" && <Button className="m-3 h-11" data-album-photo-timeline
          onClick={()=>{setViewing("");setTimeline([preview.id]);}}><Route size={16}/>显示在时间线</Button>}
      </DialogContent>
    </Dialog>}
  </section>;
}
