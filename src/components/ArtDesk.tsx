import {useEffect,useMemo,useState} from "react";
import {Palette,Play,Pause,ChevronLeft,ChevronRight} from "lucide-react";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "./ui/dialog";
import {useAppStore} from "../store";
import {db,createId} from "../db";
import {usePeople} from "./BondBook";
import {resolveEventMedia} from "../features/timeline/eventMedia";
import {localDateValue} from "../lib/localDate";
import type {TimelineEvent,ImportantEventRecord} from "../types";
import {ArtScene} from "./ArtScene";
import {preset,shapes,modes,textures,markers,finishes,themes,lanes,usesDynamicNodeColors,type Art,type ArtItem,type ArtNode} from "../lib/axisArt";
import "./artDesk.css";

type Scheme={name:string;id:string;art:Art};
type Library={list:Scheme[];chosen:string};
const stages=["#f7ce72","#abd674","#74c4eb","#5466bd","#9b75d1","#ed865e","#187a7a","#a97954"];
const tabs=["主题","形状","色彩","材质","节点"];
const pageSize=6;

function Range({label,value,min=0,max=100,change}:{label:string;value:number;min?:number;max?:number;change:(v:number)=>void}){
 return <label>{label}<input type="range" aria-label={label} value={value} min={min} max={max} onChange={e=>change(+e.target.value)}/><output>{value}</output></label>
}
function Options({values,value,change}:{values:string[];value:number;change:(v:number)=>void}){
 return <div className="art-options">{values.map((label,i)=><button key={label} aria-pressed={value===i} onClick={()=>change(i)}>{label}</button>)}</div>
}
function usePhotoPalette(url?:string){
 const [colors,set]=useState<string[]>([]);
 useEffect(()=>{
  set([]);if(!url||!url.startsWith("blob:"))return;
  const img=new Image();
  img.onload=()=>{
   const canvas=document.createElement("canvas");canvas.width=48;canvas.height=18;
   const ctx=canvas.getContext("2d");if(!ctx)return;
   ctx.drawImage(img,0,0,48,18);
   const palette=Array.from({length:6},(_,i)=>{
    const data=ctx.getImageData(i*8,0,8,18).data;
    const rgb=[0,0,0];
    for(let j=0;j<data.length;j+=4)for(let k=0;k<3;k++)rgb[k]+=data[j+k];
    return "#"+rgb.map(n=>Math.round(n/144).toString(16).padStart(2,"0")).join("");
   });
   set(palette);
  };
  img.src=url;return ()=>{img.onload=null};
 },[url]);
 return colors;
}
export function ArtDesk({events,important,close,openItem}:{events:TimelineEvent[];important:ImportantEventRecord[];close:()=>void;openItem:(id:string)=>void}){
 const collection=useAppStore(s=>s.activeCollectionId),urls=useAppStore(s=>s.assetUrls),assets=useAppStore(s=>s.assets);
 const {people}=usePeople();
 const key="axis.art.v1."+collection;
 const photos=assets.filter(a=>a.kind==="image");
 const items=useMemo<ArtItem[]>(()=>[...events.filter(e=>e.collectionId===collection).map(e=>({
  id:e.id,title:e.title,date:e.date,note:e.description,photo:resolveEventMedia(e,assets,urls).imageUrl,
  type:e.eventType||"normal",important:["anniversary","milestone","memory"].includes(e.eventType||""),
  mood:e.mood?.valence,person:e.personId,avatar:people.find(p=>p.id===e.personId)?.avatar,done:e.specialConfig?.completed
 })),...important.map(e=>({id:e.id,title:e.title,date:e.startDate,type:e.kind,note:e.description,important:true}))]
 .sort((a,b)=>a.date.localeCompare(b.date)),[events,important,collection,assets,urls,people]);
 const [lib,setLib]=useState<Library>({chosen:"",list:[]}),[ready,setReady]=useState(false);
 const [art,setArt]=useState<Art>(()=>preset(0)),[title,name]=useState("我的时间线"),[active,setActive]=useState("");
 const [tab,setTab]=useState(0),[index,seek]=useState(0),[playing,play]=useState(false),[single,only]=useState(false);
 const [viewOnly,read]=useState(false),[status,report]=useState(""),[saving,busy]=useState(false);
 const page=Math.floor(index/pageSize),start=page*pageSize,visible=items.slice(start,start+pageSize);
 const current=items[index],individual=single&&current;
 const node={...art.node,...(individual?art.overrides[current.id]:{})};
 const sample=usePhotoPalette(urls[art.photo]);
 function choose(s:Scheme){
  setActive(s.id);setArt(s.art);name(s.name);report("");play(false);
 }
 useEffect(()=>{
  let live=true;
  Promise.all([db.settings.get(key),db.settings.get("lifeBirthday")]).then(([row,birth])=>{
   if(!live)return;
   const library=row?.value as Library|undefined;
   if(library?.list?.length){
    setLib(library);choose(library.list.find(s=>s.id===library.chosen)??library.list[0]);
   }else if(birth?.value)setArt({...preset(0),birth:Number(String(birth.value).slice(0,4))||2000});
   setReady(true);
  }).catch(()=>report("无法读取方案，请关闭后重试"));
  return ()=>{live=false};
 },[key]);
 useEffect(()=>{
  if(!playing||items.length<2)return;
  const timer=window.setInterval(()=>seek(i=>(i+1)%items.length),3200);
  return ()=>clearInterval(timer);
 },[playing,items.length]);
 useEffect(()=>{if(index>=items.length)seek(0)},[items.length,index]);
 function change(v:Partial<Art>){setArt(a=>({...a,...v}));report("")}
 function editNode(patch:Partial<ArtNode>){
  if(individual)change({overrides:{...art.overrides,[current.id]:{...art.overrides[current.id],...patch}}});
  else change({node:{...art.node,...patch}});
 }
 async function save(copy:boolean){
  if(!title.trim()||saving||!ready)return;
  const entry={id:copy||!active?createId("style"):active,name:title.trim(),art};
  busy(true);
  try{
   const next=await db.transaction("rw",db.settings,async()=>{
    const row=await db.settings.get(key);
    const before=(row?.value as Library|undefined)?.list??[];
    const data={list:[entry,...before.filter(s=>s.id!==entry.id)],chosen:entry.id};
    await db.settings.put({key,value:data});return data;
   });
   setLib(next);setActive(entry.id);report("方案已保存");
  }catch{report("保存失败，请检查本机存储空间")}
  finally{busy(false)}
 }
 function theme(i:number){
  const base=preset(i);
  setArt({...base,birth:art.birth,photo:art.photo,points:art.points});
  setActive("");name(themes[i][1]);report("");only(false);
 }
 function go(i:number){play(false);seek(Math.max(0,Math.min(items.length-1,i)))}
 function stop(i:number,v:Partial<Art["stops"][number]>){
  change({stops:art.stops.map((s,j)=>j===i?{...s,...v}:s)});
 }
 return <Dialog open onOpenChange={v=>{if(!v)close()}}>
  <DialogContent className="art-desk w-[min(1440px,calc(100vw-20px))]" onKeyDown={e=>e.stopPropagation()}>
   <header><DialogTitle><Palette size={19}/>时间轴设计</DialogTitle>
    <DialogDescription className="sr-only">实时预览当前栏目筛选后的事件。保存方案不改变日期和卡片位置。</DialogDescription>
    <select aria-label="切换美术方案" value={active} onChange={e=>{const s=lib.list.find(t=>t.id===e.target.value);if(s)choose(s)}}>
     <option value="" disabled>我的方案 · {lib.list.length}</option>{lib.list.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
    </select>
    <button onClick={()=>read(!viewOnly)}>{viewOnly?"继续设计":"沉浸浏览"}</button>
   </header>
   <div className={"art-main"+(viewOnly?" reading":"")}>
    <section className="art-view">
     <div className="art-scroll"><ArtScene art={art} items={visible} selected={current?.id||""} select={id=>go(items.findIndex(e=>e.id===id))}
      edit={!viewOnly&&tab===1} change={change} assets={urls} sample={sample}/></div>
     <div className="art-controls">
      <button aria-label="上一条" disabled={!index} onClick={()=>go(index-1)}><ChevronLeft size={17}/></button>
      <button disabled={items.length<2} onClick={()=>play(!playing)}>{playing?<Pause size={16}/>:<Play size={16}/>} {playing?"暂停":"播放回忆"}</button>
      <button aria-label="下一条" disabled={index>=items.length-1} onClick={()=>go(index+1)}><ChevronRight size={17}/></button>
      <button disabled={!items.length} onClick={()=>{
       const i=items.findIndex(e=>e.date>=localDateValue());go(i<0?items.length-1:i);
      }}>今天</button>
      <span>{items.length?index+1+" / "+items.length:"示例"}</span>
     </div>
     {current&&<div className="art-caption">
      {current.photo&&<img src={current.photo} alt=""/>}
      <div><b>{current.date}　{current.title}</b><p>{current.note}</p></div>
      <button onClick={()=>openItem(current.id)}>打开记录</button>
     </div>}
    </section>
    {!viewOnly&&<section className="art-tools">
     <nav>{tabs.map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>setTab(i)}>{t}</button>)}</nav>
     <div className="art-settings">
      {tab===0&&<>
       <div className="art-themes">{themes.map(([icon,label,bg,a,b],i)=><button key={label} aria-pressed={art.theme===i} onClick={()=>theme(i)}>
        <span style={{background:bg}}><i style={{background:`linear-gradient(90deg,${a},${b})`}}/>{icon}</span>{label}</button>)}</div>
       <label>背景色<input type="color" value={art.bg} onChange={e=>change({bg:e.target.value})}/></label>
       <label>背景照片<select value={art.photo} onChange={e=>change({photo:e.target.value})}><option value="">无</option>{photos.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
       <label>自动适配背景<input type="checkbox" checked={art.adapt} onChange={e=>change({adapt:e.target.checked})}/></label>
      </>}
      {tab===1&&<>
       <Options values={shapes} value={art.shape} change={shape=>change({shape})}/>
       <Range label="弯曲程度" value={art.bend} change={bend=>change({bend})}/>
       {art.shape===11&&<><p>点空白处延长路径，拖动圆形控制点改变曲线。</p>
        <button disabled={art.points.length<=2} onClick={()=>change({points:art.points.slice(0,-1)})}>撤回一点</button>
        <button onClick={()=>change({points:preset(0).points})}>重置路径</button></>}
       {lanes(art.shape)>1&&art.tracks.slice(0,lanes(art.shape)).map((v,i)=><label key={i}>轨道 {i+1}<input value={v} onChange={e=>change({tracks:art.tracks.map((t,j)=>j===i?e.target.value:t)})}/></label>)}
      </>}
      {tab===2&&<>
       <Options values={modes} value={art.palette} change={palette=>change({palette,...(palette===6&&art.stops.length===2?{stops:stages.map((color,i)=>({color,age:[0,6,12,15,18,22,30,40][i],at:i*100/7}))}:{})})}/>
       <label>渐变方式<select value={art.finish} onChange={e=>change({finish:+e.target.value})}>{finishes.map((v,i)=><option value={i} key={v}>{v}</option>)}</select></label>
       {(art.palette===5||art.palette===6||art.theme===3)&&<label>出生年份<input type="number" min={1} max={9999} value={art.birth} onChange={e=>change({birth:+e.target.value})}/></label>}
       {(art.palette<5&&art.palette!==3||art.palette===6)&&<>
        {art.stops.map((s,i)=><div key={i} className="art-stop">
         <input type="color" aria-label={"颜色 "+(i+1)} value={s.color} onChange={e=>stop(i,{color:e.target.value})}/>
         {art.palette===6?<label>起始年龄<input type="number" min={0} value={s.age} onChange={e=>stop(i,{age:+e.target.value})}/></label>:
          <><input type="range" min={0} max={100} value={s.at} aria-label="颜色位置" onChange={e=>{stop(i,{at:+e.target.value});change({palette:4})}}/>{Math.round(s.at)}%</>}
         <button disabled={art.stops.length<=2} onClick={()=>change({stops:art.stops.filter((_,j)=>i!==j)})}>移除</button>
        </div>)}
        <button onClick={()=>change({palette:art.palette===6?6:4,stops:[...art.stops,{at:50,color:"#e88c81",age:Math.max(...art.stops.map(s=>s.age))+5}]})}>＋ 添加颜色节点</button>
       </>}
       {art.palette===11&&<p>{sample.length?"已从背景提取 6 种颜色":"先在主题中选择图库背景照片"}</p>}
       {art.palette>=5&&art.palette<11&&<p>按当前页事件日期和内容生成颜色。密度按同月事件数计算。</p>}
      </>}
      {tab===3&&<Options values={textures} value={art.texture} change={texture=>change({texture})}/>}
      {tab===4&&<>
       <button aria-pressed={!single} onClick={()=>only(false)}>所有节点</button>
       <button disabled={!current} aria-pressed={single} onClick={()=>only(true)}>当前事件</button>
       {individual&&<p>{current.title}</p>}
       <Options values={markers} value={node.marker} change={marker=>editNode({marker})}/>
       <Range label="节点大小" min={6} max={36} value={node.radius} change={radius=>editNode({radius})}/>
       <Range label="节点光晕" max={20} value={node.halo} change={halo=>editNode({halo})}/>
       <Range label="节点透明度" value={node.alpha} change={alpha=>editNode({alpha})}/>
        <label className={!individual&&usesDynamicNodeColors(art.palette)?"opacity-45":""}>节点颜色<input type="color" value={node.fill} disabled={!individual&&usesDynamicNodeColors(art.palette)} onChange={e=>editNode({fill:e.target.value})}/></label>
        {!individual&&usesDynamicNodeColors(art.palette)&&<p>当前色彩模式会按规则自动着色；选择“当前事件”后可单独指定节点颜色。</p>}
       <label>边框颜色<input type="color" value={node.border} onChange={e=>editNode({border:e.target.value})}/></label>
       <label>指定照片<select value={node.asset||""} onChange={e=>editNode({asset:e.target.value})}><option value="">跟随节点类型</option>{photos.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
       {individual&&lanes(art.shape)>1&&<label>所属轨道<select value={node.track??index%lanes(art.shape)} onChange={e=>editNode({track:+e.target.value})}>{art.tracks.slice(0,lanes(art.shape)).map((v,i)=><option key={i} value={i}>{v}</option>)}</select></label>}
       {individual&&<button onClick={()=>{const overrides={...art.overrides};delete overrides[current.id];change({overrides})}}>清除单独设置</button>}
      </>}
      {tab!==4&&<>
       <Range label="轴线粗细" min={1} max={36} value={art.width} change={width=>change({width})}/>
       <Range label="透明度" value={art.alpha} change={alpha=>change({alpha})}/>
       <Range label="光晕强度" max={24} value={art.halo} change={halo=>change({halo})}/>
      </>}
      <label>动态效果<input type="checkbox" checked={art.motion} onChange={e=>change({motion:e.target.checked})}/></label>
     </div>
     <footer><input aria-label="方案名称" placeholder="方案名称" value={title} onChange={e=>name(e.target.value)}/>
      <button onClick={()=>theme(0)}>恢复默认</button>
      {active&&<button onClick={()=>void save(true)} disabled={saving||!title.trim()}>另存</button>}
      <button className="art-save" onClick={()=>void save(false)} disabled={!ready||saving||!title.trim()}>保存方案</button>
      {status&&<small role="status">{status}</small>}
     </footer>
    </section>}
   </div>
  </DialogContent>
 </Dialog>
}
