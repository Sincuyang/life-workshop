import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../../components/ui/button";

// Keep thumbnail observers and object URLs bounded even after browsing many pages.
export function useAlbumPages<T>(rows:T[], name:string, size=24) {
  const [page,setPage]=useState(0);
  const start=useRef<HTMLDivElement>(null);
  const pages=Math.ceil(rows.length/size);
  const current=Math.max(0,Math.min(pages-1,page));
  const offset=current*size;
  function go(next:number) {
    setPage(next);
    start.current?.scrollIntoView({block:"nearest"});
  }
  const nav=pages>1 && <nav className="mt-2 flex flex-wrap items-center justify-center gap-1" aria-label={name+"分页"}>
    <Button type="button" className="h-11 w-11" size="icon" variant="ghost" disabled={!current}
      aria-label={name+"上一页"} onClick={()=>go(current-1)}><ChevronLeft size={18}/></Button>
    <select className="h-11 rounded-xl border bg-background px-2 text-sm" aria-label={name+"页码"} data-album-page={name}
      value={current} onChange={e=>go(Number(e.target.value))}>
      {Array.from({length:pages},(_,i)=><option key={i} value={i}>第 {i+1} / {pages} 页</option>)}
    </select>
    <Button type="button" className="h-11 w-11" size="icon" variant="ghost" disabled={current===pages-1}
      aria-label={name+"下一页"} onClick={()=>go(current+1)}><ChevronRight size={18}/></Button>
  </nav>;
  return {rows:rows.slice(offset,offset+size), offset, setPage, nav, start};
}
