import { useState } from "react";
import { useAppStore } from "../../store";
import { Dialog,DialogTitle,DialogDescription,DialogContent } from "../../components/ui/dialog";
import type {TimelineEvent} from "../../types";

// Coordinates on the illustrated travel board, not geographic coordinates.
const pins:Record<string,[number,number]>={
  广州:[814,183],深圳:[818,186],上海:[840,161],北京:[825,134],重庆:[795,165],成都:[785,162],
  青岛:[838,146],三亚:[806,200],西安:[801,151],杭州:[837,164],哈尔滨:[850,116],香港:[817,188],
  澳门:[813,189],长白山:[855,127],九寨沟:[781,155],川西:[772,164],塔里木:[730,138],呼伦贝尔:[830,105],
  张家界:[806,167],黄山:[831,165],珠穆朗玛峰:[741,173],阿勒泰:[746,110],青海湖:[768,146],桂林:[804,177],
  西藏:[752,165],巴黎:[505,111],纽约:[294,135],京都:[875,151],东京:[888,148],冰岛:[449,67],
  瑞士:[523,120],挪威:[528,80],马尔代夫:[702,242],埃及:[583,178],罗马:[535,134],伦敦:[496,104],巴厘岛:[820,276]
};
export const pin=(e:TimelineEvent)=>e.travelPin??pins[e.title];
export function TravelMap(){
 return <>
            <defs><pattern id="ocean-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="#b9d5df" strokeWidth=".8"/></pattern></defs>
            <rect width="1000" height="500" fill="url(#ocean-grid)"/>
            <g fill="#fff9e8" stroke="#cecfb6" strokeWidth=".7" strokeLinejoin="round">
              <path d="M22 77L86 48 165 60 197 41 280 38 304 79 346 97 318 113 294 137 265 160 269 181 250 158 227 166 237 190 255 185 265 211 278 223 255 216 221 192 193 175 164 145 146 109 118 89 71 83 52 100 17 108 41 88Z"/>
              <path d="M313 24L412 17 401 52 350 87 329 61Z"/>
              <path d="M269 224L300 216 329 228 348 248 397 268 373 313 351 324 337 360 314 396 310 432 288 417 296 378 290 318 264 283 253 250Z"/>
              <path d="M465 155L487 139 524 145 551 150 592 157 615 190 647 219 615 259 620 297 578 345 552 337 533 292 537 260 515 229 473 225 451 199Z"/>
              <path d="M476 146L471 128 492 124 511 102 538 96 559 78 600 82 656 56 713 64 751 44 791 63 871 52 976 70 961 92 935 82 889 121 876 111 861 126 858 146 849 132 831 151 847 160 831 177 807 197 797 215 804 230 783 241 764 204 741 193 719 235 699 213 683 179 662 177 626 206 597 162 565 143 548 131 531 114 502 118 496 141Z"/>
              <path d="M507 89L534 53 563 48 549 85 535 100 530 73Z M483 110L492 84 502 108Z M437 62L462 60 453 73 432 72Z M870 155L890 139 894 124 898 145 877 159Z M847 199L861 219 852 230Z M788 245L840 249 826 267 868 281 797 278 763 241Z M627 297L642 282 638 319 623 327Z"/>
              <path d="M815 326L853 298 875 304 893 286 930 330 913 369 881 380 859 354 817 363Z M950 401L980 364 971 395Z"/>
            </g>
 </>
}
const wishes=["想去","已计划","想再去"];
const visited=["已到访","想再去","曾经居住"];
const color=(s:string)=>visited.includes(s)?"#146b60":wishes.includes(s)?"#b14c28":"#69588b";

export function TravelBoard(){
  const [open,setOpen]=useState(false);
  const [filter,setFilter]=useState("全部");
  const [selected,setSelected]=useState("");
  const [edit,setEdit]=useState(false);
  const [zoom,setZoom]=useState(false);
  const [error,setError]=useState("");
  const {events,activeCollectionId,assetUrls,openEditEvent,moveTravelPin}=useAppStore();
  const places=events.filter(e=>e.collectionId===activeCollectionId&&e.eventType==="place")
    .sort((a,b)=>b.date.localeCompare(a.date));
  const items=places.filter(e=>{
    const s=e.specialConfig?.placeStatus??"想去";
    return filter==="全部"|| (filter==="想去"?wishes.includes(s):filter==="去过"?visited.includes(s):!pin(e));
  });
  const current=items.find(e=>e.id===selected)??items[0];
  const focus=current&&pin(current);
  const w=zoom?185:1000,h=w/2;
  const x=zoom?Math.max(0,Math.min(1000-w,(focus?.[0]??800)-w/2)):0;
  const y=zoom?Math.max(0,Math.min(500-h,(focus?.[1]??155)-h/2)):0;
  async function move(point?:[number,number]){
    if(!current)return;
    try{await moveTravelPin(current,point);setEdit(false);setError("");if(filter==="未标记")setFilter("全部")}
    catch{setError("记录已变化，请重新选择。")}
  }
  return <>
    <button data-travel-board className="rounded-lg bg-secondary px-2 py-1 text-xs" onClick={()=>{setOpen(true);setEdit(false);setZoom(false);setFilter("全部");setSelected("");setError("")}}>足迹</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl overflow-y-auto p-4">
        <DialogTitle>我的足迹</DialogTitle>
        <DialogDescription>离线旅行示意图 · 标点为示意位置，可手动调整。</DialogDescription>
        <div className="flex flex-wrap gap-1">{["全部","去过","想去","未标记"].map(v=><button key={v} aria-pressed={filter===v} className="rounded-lg bg-muted px-3 py-2 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={()=>{setFilter(v);setEdit(false);setSelected("")}}>{v}</button>)}</div>
        <div data-travel-map className="relative aspect-[2/1] overflow-hidden rounded-xl bg-[#dcecf2]" style={{cursor:edit?"crosshair":"default"}} onClick={e=>{
          if(!edit)return;
          const r=e.currentTarget.getBoundingClientRect();
          void move([x+w*(e.clientX-r.left)/r.width,y+h*(e.clientY-r.top)/r.height]);
        }}>
          <svg viewBox={[x,y,w,h].join(" ")} className="absolute inset-0 h-full w-full">
            <TravelMap/>
          </svg>
          {!edit&&items.slice().reverse().map(e=>{
            const p=pin(e);
            if(!p)return null;
            return <button key={e.id} title={e.title} aria-label={e.title} data-map-pin={e.id} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{left:(p[0]-x)/w*100+"%",top:(p[1]-y)/h*100+"%",background:color(e.specialConfig?.placeStatus??"想去"),width:current===e?20:13,height:current===e?20:13,zIndex:current===e?3:1}} onClick={()=>setSelected(e.id)}/>;
          })}
        </div>
        {current&&<div className="flex flex-wrap items-center gap-2 text-xs">
          <strong className="mr-auto">{edit?"点图标记 · ":""}{current.title}</strong>
          <button className="rounded-lg bg-secondary p-2" onClick={()=>setZoom(!zoom)}>{zoom?"全景":"放大"}</button>
          <button data-pin-move className="rounded-lg bg-secondary p-2" onClick={()=>setEdit(!edit)}>{edit?"取消":focus?"调整位置":"标记位置"}</button>
          {current.travelPin&&<button onClick={()=>move()}>重置</button>}
        </div>}
        {error&&<p role="alert">{error}</p>}
        {!items.length&&<p className="py-6 text-center text-sm">暂无匹配地点。可从素材箱的「地点」添加。</p>}
        <div className="grid max-h-[32dvh] gap-2 overflow-y-auto">
          {items.map(e=><div key={e.id} className="flex gap-2 rounded-xl border p-2" style={{borderColor:current===e?"#6eaea3":undefined}}>
            <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={()=>{setSelected(e.id);setEdit(false)}}>
              {e.coverAssetId&&assetUrls[e.coverAssetId]?<img className="h-11 w-11 rounded-lg object-cover" src={assetUrls[e.coverAssetId]} alt=""/>:<span className="text-2xl">{e.specialConfig?.glyph??"📍"}</span>}
              <span className="min-w-0"><strong className="block truncate text-sm">{e.title} {e.specialConfig?.landmark}</strong><small>{e.date} · {e.specialConfig?.placeStatus??"想去"} {!pin(e)&&"· 未标记"}</small></span>
            </button>
            <button className="px-2 text-xs text-primary" onClick={()=>{setOpen(false);openEditEvent(e.id)}}>编辑</button>
          </div>)}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
