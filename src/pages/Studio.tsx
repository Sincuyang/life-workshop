import { Ruler } from "lucide-react";
import { positionMaterialPreview } from "../lib/materialDrag";
import { pressFeedback, releaseFeedback } from "../lib/pressFeedback";
import { ArrangementPage } from "../features/arrangement/ArrangementPage";
import {ArrowLeft, Scan} from "lucide-react";
import {CanvasFocus, snapshotFocus, useCanvasLens} from "../components/CanvasFocus";
import {projectView, foldBranch, partialGroup, restoreCamera, type Scope} from "../lib/canvasFocus";
import "./canvasFocus.css";
import {Assistant} from "./Assistant";
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {appendStroke,createCanvasFrame,translateCards} from "../features/arrangement/canvasMotion";
import {liveQuery} from "dexie";
import {Link,useSearchParams} from "react-router-dom";
import {Copy,ClipboardPaste,Group,Link2,MousePointer2,PenLine,LockKeyhole,Unlink,Eye,Maximize2} from "lucide-react";
import { ArtLibrary, useArtLibrary } from "../components/ArtLibrary";
import { ArtDesk } from "../components/ArtDesk";
import {CanvasModeBar} from "../components/CanvasModeBar";
import {contentBoundsFromClientRects,fitContentToViewport,unionBounds,type CanvasViewMode,type ContentBounds} from "../lib/canvasModes";
import {stringify} from "yaml";
import {db,createId} from "../db";
import {useAppStore} from "../store";
import {checkSyncRecordSave,syncRecordLength,stableStringify,SYNC_RECORD_CHAR_LIMIT} from "../sync/payload";
import {StudioLine,axisOffset} from "../components/StudioLine";
import {modes,skins,skin,layout,blueprint,readBoard,isAxis,isNode,axisLayout,afterRemoval,duplicateSelection,wireAnchor,type Board,type Card,type Style,type Point} from "../lib/studio";
import {TopicCreator,fresh,topicIcon} from "./TopicCreator";
import {PinBoard,CropTools,InsertTools,Photo,Ink,InkCard,inkSize,readMedia,FileTool} from "./StudioTools";
import {StudioBox} from "./StudioBox";
import "./studio.css";

import "./topic.css";
import {useLibraryCovers} from "../components/MaterialPicker";
import {WorkflowBuilder} from "../components/WorkflowBuilder";
import {saveRecipe} from "../lib/creativeRecipes";
import {makeWork,materialLabels} from "../lib/sharedMaterials";
import {TreeCreator,TreeBranches,TreeControls} from "./LifeTree";
import {grow,parts,limbsFor,nearestBranch,classify,defaultsFor,onLimb,makeTree,movesTreeNode} from "../lib/lifeTree";
import {spaces,newSpace,SaveWorkflow,useRecipes,useSources,SpaceActions,SpaceMap} from "./CreativeSpaces";
import {pin} from "../features/timeline/TravelBoard";
const labels=["按日期回看生活","从一个起点长出分支","沿途串起每一站","照片与文字自由拼贴","围绕中心建立联系","按页讲述一次经历","把目标拆成台阶","按自己的顺序串联节点"];
const glyphs=["◷","♧","⌁","▦","✧","▤","↗","⊷"];
const seed=[0,3,2,6,4,1,7,2];
type Project=Board&{id:string};
const syncLimit=SYNC_RECORD_CHAR_LIMIT.toLocaleString("en-US");
const syncSaveBlocked=`当前创作空间超过云同步单条 ${syncLimit} 字符上限，本次改动未保存。请删除或压缩照片或视频以减小体积后再试。`;
const syncStillLarge=`已保存这次精简；当前创作空间仍超过云同步单条 ${syncLimit} 字符上限，请继续删除或压缩照片或视频后再同步。`;
const syncLoadedTooLarge=`当前创作空间已超过云同步单条 ${syncLimit} 字符上限，请删除或压缩照片或视频后再同步。`;
const studioExternalUpdate=`检测到其他设备或同步更新了此创作空间，已重新载入最新数据，请确认后再编辑。`;
const studioWriteConflict=`检测到其他设备或同步更新了此创作空间，本次改动未保存。已重新载入最新数据，请确认后再编辑。`;
const boundZoom=(z:number)=>Math.min(6,Math.max(.005,z));
const middle=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
function make(i:number):Board{
 if(modes[i]==="人生树")return {name:"我的人生树",mode:"人生树",space:"人生树",treeMode:"自动生长",treeTemplate:"人生成长树",style:skin(3),...makeTree("人生成长树",fresh)};
 const cards=["起点","第二站","第三站"].map((name,j)=>fresh(i===1?["我的成长","学习","生活"][j]:i===4?["我的世界","朋友","兴趣"][j]:i===6?["起步","实践","目标"][j]:i===5?"第 "+(j+1)+" 页":name,["✦","✎","♡"][j]));
 cards[1].parent=cards[2].parent=cards[0].id;
 return {name:"我的"+modes[i],mode:modes[i],style:skin(seed[i]),cards:i===3?[]:layout(cards,modes[i])};
}
export function Studio(){
 const id=useAppStore(s=>s.activeCollectionId);
 const [params]=useSearchParams();
 if(params.get("arrange")==="1") return <ArrangementPage key={id} preview={params.get("mode")==="showcase"}/>;
 return <Editor key={id} storage={"studio.v1."+id}/>
}
function Editor({storage}:{storage:string}){
 const [artRef,setArtRef]=useState("");
 const [libraryOpen,setLibraryOpen]=useState(false);
 const artLibrary=useArtLibrary(libraryOpen || !!artRef);
 const selectedArt=artLibrary.entries.find(s=>s.refId===artRef);
 const [projects,setProjects]=useState<Project[]>([]),[ready,setReady]=useState(false),[active,setActive]=useState(""),[message,msg]=useState(""),[history,remember]=useState<Project[]>([]),[redoHistory,rememberRedo]=useState<Project[]>([]);
 const [search,setSearch]=useSearchParams();
 const [workflow,setWorkflow]=useState("");
 const [savingRecipe,setSavingRecipe]=useState(false);
 useEffect(()=>{
  if(!search.has("workflow"))return;
  setWorkflow(search.get("workflow")||"pick");
  const next=new URLSearchParams(search);next.delete("workflow");setSearch(next,{replace:true});
 },[search,setSearch]);
 const [panel,show]=useState(""),[ids,setIds]=useState<string[]>([]),[code,setCode]=useState("");
 const selected=ids[ids.length-1],select=(id:string)=>setIds(id?[id]:[]);
 const [multi,setMulti]=useState(false),[tool,chooseTool]=useState(""),[snap,setSnap]=useState(true);
 const [clip,copy]=useState<Pick<Board,"cards"|"wires">>();
 const [stroke,setStroke]=useState<Point[]>([]);
 const [guide,setGuide]=useState<Partial<Point>>({});
 const touches=useRef(new Map<number,Point>());
 const pinch=useRef<{anchor:Point;distance:number;z:number}|null>(null);
 const pending=useRef<Promise<unknown>>(Promise.resolve());
 const [cam,setCamState]=useState({x:180,y:180,z:.85}),stage=useRef<HTMLDivElement>(null);
 const camRef=useRef(cam);
 const [cameraFrame]=useState(()=>createCanvasFrame());
 const [dragFrame]=useState(()=>createCanvasFrame());
 const [fitFrame]=useState(()=>createCanvasFrame());
 useLayoutEffect(()=>()=>fitFrame.discard(),[fitFrame]);
 const [viewMode,setViewModeState]=useState<CanvasViewMode>("edit"),[modeNotice,setModeNotice]=useState("");
 const viewModeRef=useRef<CanvasViewMode>("edit");
 const modeTransactionRef=useRef(0);
 const stageSizeRef=useRef({width:0,height:0});
 const modeSnapshot=useRef<{camera:{x:number;y:number;z:number};viewport:{width:number;height:number};panel:string;ids:string[];multi:boolean;tool:string;ai:boolean}|null>(null);
 const modeRestoreRef=useRef<{token:number;snapshot:NonNullable<typeof modeSnapshot.current>}|null>(null);
 const modeFitRequestRef=useRef<number|null>(null);
 // The only camera writer: ref is synchronously authoritative; React state mirrors it for rendering.
 function commitCamera(next:{x:number;y:number;z:number}|((current:{x:number;y:number;z:number})=>{x:number;y:number;z:number}),continuous=false){
  const value=typeof next==="function"?next(camRef.current):next;
  const previous=camRef.current;
  if(value.x===previous.x&&value.y===previous.y&&value.z===previous.z){
   if(!continuous)cameraFrame.flush();
   return;
  }
  camRef.current=value;
  if(continuous)cameraFrame.schedule(()=>setCamState(camRef.current));
  else {cameraFrame.discard();setCamState(value)}
 }
 function commitViewMode(next:CanvasViewMode){
  if(viewModeRef.current===next)return;
  viewModeRef.current=next;setViewModeState(next);
 }
 const drag=useRef<{pointer:number;start:Point;id:string;origin:Point;before:Project;add?:Card;moved:boolean;moving:string[];partial:boolean;path?:Point[];preview?:Card[]}|null>(null);
 const current=useRef(projects);current.current=projects;
 const savedProjects=useRef<Project[]>([]),savedChars=useRef(0),savedRaw=useRef("");
 const materialGhost=useRef<HTMLSpanElement>(null);
 const materialSource=useRef<HTMLElement>();
 function releaseMaterial(){
  const source=materialSource.current;
  if(!source)return;
  releaseFeedback(source);
  source.closest("aside")?.classList.remove("faded");
  if(materialGhost.current)materialGhost.current.hidden=true;
  materialSource.current=undefined;
 }
 useEffect(()=>{
  let live=true;
  db.settings.get(storage).then(v=>{
   if(!live)return;
   const loaded=(v?.value as Project[])??[];
   setProjects(loaded);savedProjects.current=loaded;savedRaw.current=stableStringify(loaded);savedChars.current=syncRecordLength({key:storage,value:loaded});setReady(true);
   if(savedChars.current>SYNC_RECORD_CHAR_LIMIT)msg(syncLoadedTooLarge);
  }).catch(e=>msg(String(e)));
  return ()=>{live=false};
 },[storage]);
 useEffect(()=>{
  if(!ready)return;
  let live=true;
  const sub=liveQuery(()=>db.settings.get(storage)).subscribe(()=>{
   const waiting=pending.current;
   void waiting.catch(()=>undefined).then(async()=>{
    if(!live||pending.current!==waiting)return;
    try{
     const row=await db.settings.get(storage);
     if(!live||pending.current!==waiting)return;
     const latest=(row?.value as Project[])??[];
     const raw=stableStringify(latest);
     if(raw===savedRaw.current)return;
     abortGesture();
     savedProjects.current=latest;savedChars.current=syncRecordLength({key:storage,value:latest});savedRaw.current=raw;current.current=latest;setProjects(latest);
      remember([]);rememberRedo([]);setIds([]);setMulti(false);show("");setActive(prev=>latest.some(b=>b.id===prev)?prev:"");
     msg(studioExternalUpdate);
    }catch(e){if(live)msg("读取最新画布失败 "+String(e))}
   });
  });
  return ()=>{live=false;sub.unsubscribe()};
 },[ready,storage]);
 const p=projects.find(a=>a.id===active);
 // A drag preview is never a saved board or a history entry. An external
 // replacement of the board invalidates the preview by object identity.
 const [dragPreview,setDragPreview]=useState<{source:Project;cards:Card[]}>();
 const visualCards=p&&dragPreview?.source===p?dragPreview.cards:p?.cards;
 const sources=useSources(projects);
 const cover=useLibraryCovers();
 const [generatedFrom,trackSources]=useState<string[]>([]);
 const draftRestricted=!!p&&generatedFrom.some(id=>!sources.records.has(id));
 function readCurrentBlueprint(board:Board){
   trackSources(board.cards.flatMap(c=>c.source?.type==="event"&&!sources.restricted(c)?[c.source.id]:[]));
   setCode(JSON.stringify(portableBoard(board),null,2));
 }
 const restricted=useMemo(()=>p?.cards.some(sources.restricted)??false,[p?.cards,sources.records]);
 // A blueprint, AI prompt or workflow could otherwise copy an old reference label
 // after stripping its source. Only use placeholders for these read-only projections.
 const safeCard=(c:Card)=>sources.restricted(c)?sources.resolve(c):c;
 const safeBoard=p&&restricted?{...p,cards:p.cards.map(safeCard)}:p;
 function portableBoard(b:Board){
   return blueprint({...b,cards:b.cards.map(c=>c.materialIds?.length||sources.restricted(c)?sources.resolve(c):c)});
 }
 const lensModel=useCanvasLens(storage,p,stage,cam,viewMode==="edit");
 const {lens,capabilities,level}=lensModel;
 // useSources creates new callbacks per render. Track their source records,
 // including privacy and media changes, independently from camera updates.
 const display=useMemo(()=>(visualCards??[]).map(c=>{
  const resolved=sources.resolve(c);
  // Never persist or export object URLs for library covers.
  const preview=!resolved.photo&&!resolved.video&&resolved.materialIds?.map(cover).find(Boolean);
  return preview?{...resolved,...(preview.video?{video:preview.url}:{photo:preview.url})}:resolved;
 }),[visualCards,projects,sources.records,sources.people,sources.photos,sources.urls,sources.materials,cover]);

 const projection=useMemo(()=>projectView(display,display.filter(isNode),capabilities,lens),[display,capabilities,lens]);
 const {counts}=projection;
 const visible=useMemo(()=>restricted&&viewMode!=="edit"
   ?new Set(display.filter(c=>!sources.restricted(c)&&projection.visible.has(c.id)).map(c=>c.id))
   :projection.visible,[projection,display,restricted,viewMode]);
 const focusStep=lens.path[lens.path.length-1];
 const visibleKey=useMemo(()=>JSON.stringify([...visible]),[visible]);
 const pages=useMemo(()=>visualCards?.filter(c=>visible.has(c.id))??[],[visualCards,visible]);
 const byId=useMemo(()=>new Map(pages.map(c=>[c.id,c])),[pages]);
 const tree=p?.mode==="人生树"&&!!p.treeMode;
 const limbs=useMemo(()=>tree&&visualCards?limbsFor(visualCards.filter(isNode).map(c=>c.parent&&!projection.tree.parent.has(c.id)?{...c,parent:undefined}:c))
   .filter(l=>visible.has(l.card.id)&&(!l.card.parent||visible.has(l.card.parent))):[],[tree,visualCards,projection.tree,visible]);
 const {layers,ordered}=useMemo(()=>{
   const ordered=[...(visualCards??[])].sort((a,b)=>(a.layer??0)-(b.layer??0));
   return {ordered,layers:new Map(ordered.map((c,i)=>[c.id,i+1]))};
 },[visualCards]);
 const requestFocusFit=useRef(false);
 const reveal=()=>{
   if(focusStep||lens.folds.length)lensModel.set({...lens,folds:[],path:[]});
 };
 useLayoutEffect(()=>{
   if(!p||!projection.valid||ids.some(id=>!projection.visible.has(id)&&p.cards.some(c=>c.id===id))){
     if(p)reveal();
     return;
   }
   if(requestFocusFit.current&&stage.current){
     requestFocusFit.current=false;
     fitVisible();
   }
 },[visibleKey,selected,lens]);
 function fitVisible(){
   const el=stage.current;
   if(!el||!p)return;
   const rect=el.getBoundingClientRect();
   const bottom=el.parentElement?.querySelector(".camera")?.getBoundingClientRect().top??rect.bottom;
   const bounds=contentBoundsFromClientRects([...el.querySelectorAll<HTMLElement>("[data-leaf]")].map(n=>n.getBoundingClientRect()),rect,
     {zoom:camRef.current.z,panX:camRef.current.x,panY:camRef.current.y});
   const result=fitContentToViewport(bounds,{width:el.clientWidth,height:el.clientHeight},
     {minZoom:.005,maxZoom:1,insets:{top:60,right:20,bottom:Math.max(20,rect.bottom-bottom+12),left:20}});
   commitCamera({x:result.panX,y:result.panY,z:result.zoom});
 }
 function focusOn(scope:Scope){
   if(!stage.current)return;
   const next=snapshotFocus(stage.current,camRef.current,lens,scope,selected);
   requestFocusFit.current=true;
   lensModel.set(next);show("");select("");setMulti(false);chooseTool("");
 }
 function focusBack(){
   if(!focusStep||!stage.current)return;
   const {clientWidth,clientHeight}=stage.current;
   commitCamera(restoreCamera(focusStep,clientWidth,clientHeight));
   lensModel.set({...lens,path:lens.path.slice(0,-1),folds:focusStep.folds});
   select(focusStep.selected??"");show("");setMulti(false);chooseTool("");
 }
 function changeFolds(folds:string[],id?:string){
   lensModel.set({...lens,folds});select(id??"");show("");setMulti(false);chooseTool("");
   requestFocusFit.current=true;
 }
 const [branchHit,highlight]=useState<Point>();
 const [boxes,setBoxes]=useState(new Map<string,{width:number;height:number}>());
 const watched=useMemo(()=>JSON.stringify(p?.wires?.flatMap(w=>[w.from,w.to])??[]),[p?.wires]);
 useEffect(()=>{
  const el=stage.current;
  if(!el||watched==="[]")return;
  const keys=new Set<string>(JSON.parse(watched));
  const observer=new ResizeObserver(entries=>{
   setBoxes(old=>{
    const sizes=new Map(old);
    for(const {target} of entries){
     const leaf=target as HTMLElement;
     sizes.set(leaf.dataset.leaf!,{width:leaf.offsetWidth,height:leaf.offsetHeight});
    }
    return sizes;
   });
  });
  el.querySelectorAll<HTMLElement>("[data-leaf]").forEach(leaf=>{if(keys.has(leaf.dataset.leaf!))observer.observe(leaf)});
  return ()=>observer.disconnect();
 },[active,watched,visibleKey,level]);
 useEffect(()=>{
  const el=stage.current;if(!el)return;
  const measure=()=>({width:el.clientWidth,height:el.clientHeight});
  stageSizeRef.current=measure();
  const observer=new ResizeObserver(()=>{
   const previous=stageSizeRef.current,next=measure();
   stageSizeRef.current=next;
   if(next.width!==previous.width||next.height!==previous.height)abortGesture();
   if(viewModeRef.current!=="edit")return;
   const restore=modeRestoreRef.current;
   if(restore){
    if(restore.token!==modeTransactionRef.current){modeRestoreRef.current=null;return}
    if(previous.width===restore.snapshot.viewport.width&&previous.height===restore.snapshot.viewport.height)modeRestoreRef.current=null;
    else return;
   }
   const dx=(next.width-previous.width)/2,dy=(next.height-previous.height)/2;
   if(dx||dy)commitCamera(current=>({...current,x:current.x+dx,y:current.y+dy}));
  });
  observer.observe(el);return ()=>observer.disconnect();
 },[active]);
 useLayoutEffect(()=>{
  setDragPreview(undefined);
  if(!active)return;
  const hidden=()=>{if(document.hidden)abortGesture()};
  window.addEventListener("blur",abortGesture);
  window.addEventListener("pagehide",abortGesture);
  document.addEventListener("visibilitychange",hidden);
  return ()=>{
   window.removeEventListener("blur",abortGesture);
   window.removeEventListener("pagehide",abortGesture);
   document.removeEventListener("visibilitychange",hidden);
   releaseMaterial();
   cameraFrame.discard();dragFrame.discard();touches.current.clear();pinch.current=null;drag.current=null;
  };
 },[active]);
 const target=search.get("board");
 useEffect(()=>{
  if(!ready)return;
  const b=current.current.find(a=>a.id===target);
  if(b&&b.id!==active)enter(b);
  else if(!b){setActive("");if(target)msg("当前栏目中没有这幅画布")}
 },[ready,target]);
 function save(list:Project[]){
  const check=checkSyncRecordSave(storage,list,savedChars.current);
  if(!check.allowed){msg(syncSaveBlocked);return false}
  const expectedRaw=savedRaw.current,nextRaw=stableStringify(list);
  current.current=list;setProjects(list);
  savedProjects.current=list;savedChars.current=check.chars;
  savedRaw.current=nextRaw;
  const write=pending.current.catch(()=>undefined).then(async()=>{
   await db.transaction("rw",db.settings,async()=>{
    const stored=(await db.settings.get(storage))?.value as Project[]|undefined;
    if(stableStringify(stored??[])!==expectedRaw){
     const conflict=new Error("Studio settings changed outside this editor");
     conflict.name="StudioWriteConflictError";throw conflict;
    }
    await db.settings.put({key:storage,value:list});
   });
  });
  pending.current=write;
  void write.catch(async e=>{
   if(e instanceof Error&&e.name==="StudioWriteConflictError"){
    try{
     const latest=((await db.settings.get(storage))?.value as Project[])??[];
     abortGesture();
     savedProjects.current=latest;savedChars.current=syncRecordLength({key:storage,value:latest});savedRaw.current=stableStringify(latest);current.current=latest;setProjects(latest);
      remember([]);rememberRedo([]);setIds([]);setMulti(false);show("");setActive(prev=>latest.some(b=>b.id===prev)?prev:"");
     msg(studioWriteConflict);
    }catch(readError){msg("保存冲突后重新读取失败 "+String(readError))}
   }else msg("保存失败，请导出备份 "+String(e));
  });
  if(check.overLimit)msg(syncStillLarge);
  return true;
 }
 function fit(cards:Card[],reading=false,map=false){
 const w=stage.current?.clientWidth||Math.min(window.innerWidth,960),h=stage.current?.clientHeight||400;
 const xs:number[]=[],ys:number[]=[];
 if(map){xs.push(0,2000);ys.push(0,1000)}
 for(const c of cards){
  const {width,height}=c.points?inkSize(c.points):{width:180,height:220};
  xs.push(c.x-width*c.size/2,c.x+width*c.size/2);ys.push(c.y-height*c.size/2,c.y+height*c.size/2);
 }
 if(!xs.length){xs.push(0);ys.push(0)}
 const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);
 if(reading&&w<700&&cards.length&&right-left>w){
  const z=Math.min(1,(w-32)/386,Math.max(.65,(h-92)/(bottom-top+12)));
  commitCamera({x:Math.min(w/2,16+83*z)-cards[0].x*z,y:h/2-(top+bottom)*z/2,z});return;
 }
 const z=boundZoom(Math.min(1,(w-32)/(right-left+80),(h-108)/(bottom-top+12)));
 commitCamera({x:w/2-(left+right)*z/2,y:h/2-(top+bottom)*z/2,z});
 }
 function enter(b:Project){
 abortGesture();
 trackSources([]);setCode("");
 if(target!==b.id)setSearch({board:b.id});
 setMulti(false);chooseTool("");setStroke([]);setGuide({});
 setActive(b.id);select("");show("");remember([]);rememberRedo([]);msg("");fitFrame.schedule(()=>{
  if(!stage.current||viewModeRef.current!=="edit")return;
  const saved=lensModel.cameraFor(b);
  if(saved)commitCamera(saved);else fit(b.cards,isAxis(b.mode),b.space==="足迹地图")
 });
 }
 function create(b:Board){
  const n={...b,id:createId("board")};if(!save([n,...projects]))return;enter(n)
 }
 async function createFromWorkflow(b:Board){
   const n={...b,id:createId("board")};
   if(!save([n,...projects]))throw Error(syncSaveBlocked);
   await pending.current;
   enter(n);
 }
 function update(patch:Partial<Board>,before=p){
  if(!p||!before)return false;
  const next=projects.map(a=>a===p?{...a,...patch}:a);
  if(!save(next)){current.current=savedProjects.current;setProjects(savedProjects.current);return false}
  remember(h=>[before,...h].slice(0,30));rememberRedo([]);return true;
 }
 function applyAssistant(next:Board){
  if(!p)return false;
  const ok=update(next as Partial<Board>);
  if(ok){select("");show("");setMulti(false)}
  return ok;
 }
 async function attach(file:File,key:"photo"|"video"|"background",id?:string){
  try{
   const value=await readMedia(file,key==="video");
   const latest=current.current.find(v=>v.id===active);
   if(!latest||latest.id!==new URLSearchParams(location.search).get("board"))return;
   const next=key==="background"?{...latest,background:value}:{...latest,cards:latest.cards.map(c=>c.id===id&&!c.locked?{...c,[key]:value,...(key==="photo"?{crop:undefined}:{})}:c)};
   if(new Blob([JSON.stringify(blueprint(next),null,2)]).size>24000000)return msg("媒体超出 24 MB 蓝图限制，请换用较小文件");
   if(!save(current.current.map(v=>v===latest?next:v)))return;
    remember(h=>[latest,...h].slice(0,30));rememberRedo([]);
   }catch(e){msg("读取失败 "+String(e))}
 }
 function zoom(k:number,continuous=false){
  const current=camRef.current,x=(stage.current?.clientWidth??0)/2,y=(stage.current?.clientHeight??0)/2,z=Math.min(6,Math.max(viewModeRef.current==="edit"?.005:.08,current.z*k));
  commitCamera({x:x-(x-current.x)*z/current.z,y:y-(y-current.y)*z/current.z,z},continuous);
 }
 function studioContentBounds():ContentBounds|null{
  const el=stage.current;if(!el)return null;
  const origin=el.getBoundingClientRect();
  const rects=[...el.querySelectorAll<HTMLElement>("[data-leaf]")].map(node=>node.getBoundingClientRect()).filter(rect=>rect.width>0&&rect.height>0);
  const latest=camRef.current;
  const dom=contentBoundsFromClientRects(rects,origin,{zoom:latest.z,panX:latest.x,panY:latest.y});
  const extras:ContentBounds[]=[];
  if(map&&!focusStep)extras.push({left:0,top:0,right:2000,bottom:1000});
  if(axis&&!focusStep)extras.push({left:left-8,top:-14,right:right+8,bottom:14});
  const measured=unionBounds([dom,...extras]);
  if(measured)return measured;
  return unionBounds(cards.map(c=>({left:c.x-95*c.size,top:c.y-100*c.size,right:c.x+95*c.size,bottom:c.y+100*c.size})));
 }
 function fitModeCanvas(token=modeTransactionRef.current){
  if(token!==modeTransactionRef.current||viewModeRef.current==="edit")return;
  const el=stage.current;if(!el)return;
  const result=fitContentToViewport(studioContentBounds(),{width:el.clientWidth,height:el.clientHeight},{minZoom:.08,maxZoom:1,insets:{top:64,right:24,bottom:24,left:24}});
  if(token!==modeTransactionRef.current)return;
  setModeNotice(result.fullyVisible?"":"内容较大，已保留可读比例");
  commitCamera({x:result.panX,y:result.panY,z:result.zoom});
 }
 function enterCanvasMode(mode:"overview"|"presentation"){
  if(!p||viewModeRef.current===mode)return;
  abortGesture();
  if(viewModeRef.current==="edit"&&!modeSnapshot.current){
    modeSnapshot.current={camera:{...camRef.current},viewport:{...stageSizeRef.current},panel,ids:[...ids],multi,tool,ai};
  }
  const token=++modeTransactionRef.current;
  modeRestoreRef.current=null;modeFitRequestRef.current=token;
  setModeNotice("");setAi(false);show("");chooseTool("");setMulti(false);setStroke([]);setGuide({});
  commitViewMode(mode);
 }
 function exitCanvasMode(){
  if(viewModeRef.current==="edit")return;
  abortGesture();
  const saved=modeSnapshot.current;
  modeSnapshot.current=null;
  const token=++modeTransactionRef.current;
  modeFitRequestRef.current=null;
  modeRestoreRef.current=saved?{token,snapshot:saved}:null;
  setModeNotice("");
  if(saved){commitCamera(saved.camera);show(saved.panel);setIds([...saved.ids]);setMulti(saved.multi);chooseTool(saved.tool);setAi(saved.ai)}
  commitViewMode("edit");
 }
 function act(fn:()=>void){try{fn()}catch(e){msg(String(e))}}
 const io=<><p>蓝图含文字、照片、背景和视频，分享前请检查。最多 24 MB，导入会创建副本。引用只保留添加时的名称等本地展示信息，原始记录、关联文件和跳转不会导出。</p>
 <input aria-label="导入蓝图" type="file" accept=".json,.yaml,.yml" onChange={async e=>{const f=e.target.files?.[0];if(f){if(f.size>24000000)return msg("文件过大");const value=await f.text();trackSources([]);setCode(value)}}}/>
 {draftRestricted&&<p role="status">当前草稿引用了不可见的记录。请重新读取蓝图，或先恢复原记录的可见性。</p>}
 <textarea aria-label="画布蓝图" disabled={draftRestricted} value={draftRestricted?"":code} onChange={e=>setCode(e.target.value)} placeholder="在这里粘贴 JSON / YAML"/>
 <button disabled={draftRestricted} onClick={()=>act(()=>create(readBoard(code)))}>导入为新画布</button>
 {p&&(["json","yaml"] as const).map(ext=><button key={ext} onClick={()=>act(()=>{
 const data=portableBoard(p),value=ext==="json"?JSON.stringify(data,null,2):stringify(data,{aliasDuplicateObjects:false,lineWidth:0});
 if(new Blob([value]).size>24000000)throw Error("蓝图超过 24 MB，请减少媒体后导出");
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([value]));a.download=p.name+".life."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 })}>导出 {ext.toUpperCase()}</button>)}</>;
 const [ai,setAi]=useState(false);
 const {sources:recipes,recipes:forms,workflows}=useRecipes(ai||!!workflow);
 const collection=useAppStore(s=>s.activeCollectionId);
 function templateCopy(b:Board):Board{
   if(!b.cards.length)throw Error("请先添加作品内容。");
   // Keep editable structure and local shared options. Never carry live event links into a new work.
   return {...b,cards:b.cards.map(safeCard).map(({source,destination,fileIds,...card})=>card)};
 }
 useLayoutEffect(()=>{
  const el=stage.current;if(!el)return;
  const measure=()=>({width:el.clientWidth,height:el.clientHeight});
  if(viewModeRef.current==="edit"){
   const restore=modeRestoreRef.current;
   if(restore&&restore.token===modeTransactionRef.current){
    modeRestoreRef.current=null;
    const next=measure();stageSizeRef.current=next;
    const saved=restore.snapshot,dx=(next.width-saved.viewport.width)/2,dy=(next.height-saved.viewport.height)/2;
    if(dx||dy)commitCamera({x:saved.camera.x+dx,y:saved.camera.y+dy,z:saved.camera.z});
   }else stageSizeRef.current=measure();
   return;
  }
  const token=modeFitRequestRef.current;
  if(token===null||token!==modeTransactionRef.current)return;
  modeFitRequestRef.current=null;stageSizeRef.current=measure();
  fitModeCanvas(token);
 },[viewMode]);
 const assistant=<><button className="ai-open" onClick={()=>setAi(true)}>{p?"✦ AI":"✦ AI 创作助手"}</button>{ai&&<Assistant workflows={workflows} saveWorkflow={b=>{saveRecipe(collection,templateCopy(b))}}
  original={safeBoard} selectedId={selected} create={createFromWorkflow} apply={p&&!restricted?applyAssistant:undefined} close={()=>setAi(false)}/> } </>;
 const status=message&&<button role="status" onClick={()=>msg("")}>{message} ×</button>;
 if(!p)return <div className="studio lobby"><main><small>STUDIO　/　创作空间</small><h2>把经历放进画布</h2>{status}
 {ready&&<><div className="topic-launch"><TopicCreator create={create}/>
 <button type="button" data-studio-arrangement className="inline-flex items-center gap-2" onClick={()=>setSearch({arrange:"1"})}><Ruler size={16}/>时间编排</button><TreeCreator create={create}/>
 <button type="button" data-studio-workflow onClick={()=>setWorkflow("pick")}>套用工作流</button>{assistant}</div>
 {workflow&&<WorkflowBuilder destination="studio" recipes={forms} initialId={workflow==="pick"?undefined:workflow} onClose={()=>setWorkflow("")} onGenerate={async draft=>{
   await createFromWorkflow(makeWork(draft,()=>createId("leaf"),recipes.find(r=>r.id===draft.templateId)?.board));
 }}/>}
 <h3>主题画布与更多空间</h3>
 <div className="space-grid">{spaces.map(([icon,name],i)=><button key={name} data-space={name} onClick={()=>create(newSpace(i,sources.events))}><span>{icon}</span>{name}</button>)}</div>
 <h3>按布局快速开始</h3><div className="boards">{modes.map((m,i)=><button key={m} onClick={()=>create(make(i))} style={{background:skins[seed[i]][3],color:i===4?"white":"#203340"}}><b style={{color:skins[seed[i]][1]}}>{glyphs[i]}</b><strong>{m}</strong>{labels[i]}</button>)}</div>
 <h3>我的作品 · {projects.length}</h3>
 {projects.map(b=><div className="work" key={b.id}><button onClick={()=>enter(b)}>{b.topic&&topicIcon(b.topic)} {b.name}　·　{b.mode}　{b.cards.length} 项</button><button onClick={()=>create({...b,name:b.name+" 副本"})}>复制</button><button onClick={()=>{
 const linked=useAppStore.getState().events.some(e=>e.studioId===b.id&&storage==="studio.v1."+e.collectionId);
 if(confirm("删除作品「"+b.name+"」？"+(linked?"时间线摘要会保留，但将无法再打开此画布。":"")))save(projects.filter(a=>a!==b))
 }}>删除</button></div>)}
 <details><summary>＋ 导入画布蓝图</summary>{io}</details></>}</main></div>;
 const {style:s,mode,wires=[]}=p,cards=visualCards??p.cards,card=cards.find(c=>c.id===selected);
 const map=p.space==="足迹地图"&&mode==="自由画布",free=p.treeMode==="自由塑形";
 const others=projects.filter(b=>b.id!==active);
 const view=card&&sources.resolve(card);
 const record=card?.source?.type==="event"?sources.records.get(card.source.id):undefined;
 const destination=card?.destination||(card?.source?.type==="board"?card.source.id:record?.studioId);
 function openBoard(id:string){
  const target=others.find(b=>b.id===id);
  if(target)enter(target);else msg("当前栏目中未找到该作品");
 }
 function treeList(list:Card[],manual:boolean){
  return [...grow(list.filter(isNode),manual),...list.filter(c=>!isNode(c))];
 }
 function shape(manual:boolean,list=cards){
  const next=treeList(list,manual);
  if(!update({cards:next,treeMode:manual?"自由塑形":"自动生长"}))return false;
  fit(next);show("");return true;
 }
 function branch(parent:Card|undefined,item:Card,at=1){
  if(cards.length>=500){msg("每幅画布最多 500 个元素");return false}
  const limb=limbs.find(l=>l.card.id===parent?.id);
  const base=limb?onLimb(limb,at):parent??center();
  const side=cards.filter(c=>c.parent===parent?.id).length%2?1:-1;
  const pos={x:base.x+side*147,y:base.y-150};
  const part=parent?classify(item):"种子";
  const n={...item,parent:parent?.id,...pos,fields:item.fields?.length?item.fields:defaultsFor(p?.treeTemplate||""),
   branch:{...item.branch,at,part,manual:free?pos:undefined}};
  const list=[...cards,n],next=free?list:treeList(list,false);
  const twin=p?.treeTemplate==="双生情感树"&&item.source?.type==="event"&&cards.find(c=>c.branch?.part==="树干"&&c.id!==parent?.id);
  if(!update({cards:next,wires:twin&&wires.length<2000?[...wires,{from:twin.id,to:n.id}]:wires}))return false;
  select(n.id);show("");setMulti(false);if(!free)fit(next);return true;
 }
 const chosen=cards.filter(c=>ids.includes(c.id)),partial=partialGroup(cards,ids,visible),locked=chosen.some(c=>c.locked);
 const partialHint="组合有隐藏成员，请先展开或返回上层";

 const nodes=cards.filter(isNode),axis=isAxis(mode);
 const pair=wires.find(w=>ids.includes(w.from)&&ids.includes(w.to));
 const change=(patch:Partial<Card>)=>update({cards:cards.map(c=>c===card?{...c,...patch}:c)});
 const batch=(patch:Partial<Card>)=>update({cards:cards.map(c=>ids.includes(c.id)?{...c,...patch}:c)});
 function style(v:Partial<Style>){update({style:{...s,...v}})}
 function arrange(nextMode:string,list=cards){
  if(list.some(c=>c.locked)){msg("重新排列前请先解锁元素");return false}
  if(nextMode==="人生树"&&p?.treeMode){const next=treeList(list,free);if(!update({mode:nextMode,cards:next}))return false;fit(next);show("");return true}
  const dated=nextMode==="时间轴"?list.map(c=>c.source&&!sources.restricted(c)?{...c,date:sources.resolve(c).date}:c):list;
  const next=isAxis(nextMode)?axisLayout(dated,nextMode):layout(list,nextMode);
  if(!update({mode:nextMode,cards:next}))return false;
  fit(next,isAxis(nextMode));show("");return true;
 }
 function reorder(by:number){
  if(!card)return;
  const order=[...nodes],index=order.indexOf(card);
  order.splice(index,1);order.splice(index+by,0,card);
  arrange(mode,[...order,...cards.filter(c=>!isNode(c))]);
 }
 function world(x:number,y:number){
  const r=stage.current!.getBoundingClientRect(),current=camRef.current;
  return {x:(x-r.left-current.x)/current.z,y:(y-r.top-current.y)/current.z};
 }
 function center(){
  const r=stage.current!.getBoundingClientRect();
  return world(r.left+r.width/2,r.top+r.height/2);
 }
 function add(c:Card,point?:Point){
  if(sources.restricted(c)){msg("这条记录已不可见");return false}
  if(cards.length>=500){msg("每幅画布最多 500 个元素");return false}
  if(tree&&isNode(c))return branch(card&&isNode(card)?card:cards.find(isNode),c);
  if(map&&!point&&c.source?.type==="event"){
   const event=sources.records.get(c.source.id),pos=event&&pin(event);
   if(pos)point={x:pos[0]*2,y:pos[1]*2};
  }
  const anchor=card??cards[cards.length-1];
  const parent=mode==="星系图"?cards[0]:mode==="人生树"?card??cards[0]:anchor;
  const n={...c,parent:parent?.id,...point};
  if(point){if(!update({cards:[...cards,n]}))return false}
  else if(mode==="自由画布"||!isNode(c)||cards.some(c=>c.locked)){
   Object.assign(n,center());
   while(cards.some(a=>Math.abs(a.x-n.x)<60&&Math.abs(a.y-n.y)<60)){n.x+=46;n.y+=46}
   if(!update({cards:[...cards,n]}))return false;
  }else {
   if(!arrange(mode,[...cards,n]))return false;
   if(axis&&stage.current&&stage.current.clientWidth<700){
    const next=axisLayout([...cards,n],mode).find(v=>v.id===n.id)!;
    const z=Math.min(1,Math.max(.65,camRef.current.z));
    commitCamera({x:stage.current.clientWidth/2-next.x*z,y:stage.current.clientHeight/2,z});
   }
  }
  select(n.id);show("");setMulti(false);chooseTool("");return true;
 }
 function copySelected(){
  copy({cards:chosen,wires:wires.filter(w=>ids.includes(w.from)&&ids.includes(w.to))});
 }
 function paste(source=clip){
  if(!source?.cards.length)return;
  if(cards.length+source.cards.length>500||wires.length+(source.wires?.length??0)>2000)return msg("超过画布容量");
  const target=center(),first=source.cards[0];
  const delta={x:target.x-first.x,y:target.y-first.y};
  while(cards.some(c=>Math.abs(c.x-first.x-delta.x)<38&&Math.abs(c.y-first.y-delta.y)<38)){delta.x+=42;delta.y+=42}
  const next=duplicateSelection(source.cards,source.wires??[],()=>createId("leaf"),delta);
  if(!update({cards:[...cards,...next.cards],wires:[...wires,...next.wires]}))return;
  setIds(next.cards.map(c=>c.id));setMulti(next.cards.length>1);show("");
 }
 function remove(){
  if(!p||locked||partial)return;
  if(!update(afterRemoval(p,new Set(ids))))return;
  select("");show("");setMulti(false);
 }
 function layer(top:boolean){
  const ordered=[...cards].sort((a,b)=>(a.layer??0)-(b.layer??0));
  const rest=ordered.filter(c=>!ids.includes(c.id)),picked=ordered.filter(c=>ids.includes(c.id));
  const next=top?[...rest,...picked]:[...picked,...rest];
  update({cards:cards.map(c=>({...c,layer:next.indexOf(c)}))});
 }
 function toggleWire(){
  if(pair)update({wires:wires.filter(w=>w!==pair)});
  else if(wires.length>=2000)msg("最多 2000 条连线");
  else update({wires:[...wires,{from:ids[0],to:ids[1]}]});
 }
 function undo(){
  if(!history.length||!p)return;
  const previous=history[0],snapshot=p;
  if(!save(projects.map(b=>b===p?previous:b)))return;
  remember(history.slice(1));rememberRedo(h=>[snapshot,...h].slice(0,30));show("");select("");
  if(previous.mode!==mode||(!focusStep&&!lens.folds.length))fit(previous.cards);
 }
 function redo(){
  if(!redoHistory.length||!p)return;
  const next=redoHistory[0],snapshot=p;
  if(!save(projects.map(b=>b===p?next:b)))return;
  rememberRedo(redoHistory.slice(1));remember(h=>[snapshot,...h].slice(0,30));show("");select("");
  if(next.mode!==mode||(!focusStep&&!lens.folds.length))fit(next.cards);
 }
 function keydown(e:React.KeyboardEvent){
  if(e.key==="Escape"&&(drag.current||pinch.current)){abortGesture();e.preventDefault();return}
  if((e.target as HTMLElement).closest("input,textarea,select,[contenteditable],dialog")||drag.current)return;
  if(viewModeRef.current!=="edit"){if(e.key==="Escape"){e.preventDefault();exitCanvasMode()}return}
  if(e.key==="Escape"&&!panel&&!tool&&focusStep){focusBack();return}
  if(e.key==="Escape"){show("");chooseTool("");setMulti(false);select("");return}
  if(e.ctrlKey||e.metaKey){
   const key=e.key.toLowerCase();
   if(key==="c"&&chosen.length)copySelected();
   else if(key==="v"&&clip)paste();
    else if(key==="z"){if(e.shiftKey)redo();else undo()}
    else if(key==="y")redo();
   else return;
   e.preventDefault();
  }else if(e.key==="Delete"&&chosen.length)remove();
 }
 function cancelDrag(){
  const d=drag.current;
  dragFrame.discard();
  cameraFrame.flush();
  if(d?.preview)setDragPreview(undefined);
  releaseMaterial();drag.current=null;highlight(undefined);setGuide({});setStroke([]);
 }
 function abortGesture(){
  touches.current.clear();pinch.current=null;
  if(drag.current)cancelDrag();else cameraFrame.flush();
 }
 function begin(e:React.PointerEvent,id="",add?:Card){
  if(e.button!==0||touches.current.size>=2)return;
  if(add && (drag.current || touches.current.size || (e.pointerType && !e.isPrimary)))return;
  fitFrame.flush();cameraFrame.flush();
  if(viewModeRef.current==="presentation"&&id)id="";
  e.stopPropagation();
  if(e.isTrusted)e.currentTarget.setPointerCapture(e.pointerId);
  const start={x:e.clientX,y:e.clientY};
  if(e.pointerType==="touch"&&!add){
   touches.current.set(e.pointerId,start);
   if(touches.current.size>=2){
    cancelDrag();
    const [a,b]=touches.current.values(),m=middle(a,b);
    pinch.current={anchor:world(m.x,m.y),distance:Math.max(1,distance(a,b)),z:camRef.current.z};
    return;
   }
  }
  if(drag.current)return;
  if(add){
   const source=e.currentTarget as HTMLElement;
   materialSource.current=source;
   pressFeedback(source);
  }
  const origin=cards.find(c=>c.id===id);
  const members=origin?.group?cards.filter(c=>visible.has(c.id)&&c.group===origin.group).map(c=>c.id):[id];
  const toggle=multi||e.shiftKey||e.ctrlKey||e.metaKey;
  const moving=toggle&&ids.includes(id)?ids:members;
  const path=tool&&!add?[world(e.clientX,e.clientY)]:undefined;
  if(id&&!path&&!toggle)setIds([...members.filter(k=>k!==id),id]);
  drag.current={pointer:e.pointerId,start,id,origin:origin??camRef.current,before:p!,add,moved:false,moving,path,partial:!!id&&partialGroup(cards,moving,visible)};
 }
 function motion(e:React.PointerEvent,final=false){
  const pos={x:e.clientX,y:e.clientY};const current=camRef.current;
  if(touches.current.has(e.pointerId))touches.current.set(e.pointerId,pos);
  const gesture=pinch.current;
  if(gesture&&touches.current.size>=2){
   const [a,b]=touches.current.values(),m=middle(a,b),r=stage.current!.getBoundingClientRect();
   const z=Math.min(6,Math.max(viewModeRef.current==="edit"?.005:.08,gesture.z*distance(a,b)/gesture.distance));
   return commitCamera({x:m.x-r.left-gesture.anchor.x*z,y:m.y-r.top-gesture.anchor.y*z,z},true);
  }
  const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
  const dx=e.clientX-d.start.x,dy=e.clientY-d.start.y;
  if(d.path){
   const rect=stage.current!.getBoundingClientRect();
   const sample=(event:globalThis.PointerEvent,last=false)=>{
    if(!d.moved&&Math.hypot(event.clientX-d.start.x,event.clientY-d.start.y)<5)return;
    d.moved=true;
    const pt={x:(event.clientX-rect.left-current.x)/current.z,y:(event.clientY-rect.top-current.y)/current.z};
    if(appendStroke(d.path!,pt,current.z,last))dragFrame.schedule(()=>setStroke([...d.path!]));
   };
   if(!final)for(const packet of e.nativeEvent.getCoalescedEvents?.()??[])sample(packet);
   sample(e.nativeEvent,final);
   return;
  }
  if(!d.moved&&Math.hypot(dx,dy)<5)return;
  d.moved=true;
  if(d.add){
   dragFrame.schedule(()=>{
    if(tree)highlight(nearestBranch(limbs,world(pos.x,pos.y),32/current.z)?.point);
    const ghost=materialGhost.current;
    const source=materialSource.current;
    if(!ghost||!source)return;
    if(ghost.hidden){
     releaseFeedback(source);
     source.closest("aside")?.classList.add("faded");
     ghost.textContent=d.add!.icon||"＋";
     ghost.hidden=false;
    }
    positionMaterialPreview(ghost,pos.x,pos.y);
   });
   return;
  }
  if(!d.id)return commitCamera({...current,x:d.origin.x+dx,y:d.origin.y+dy},true);
  if(d.partial)return;
  const altKey=e.altKey;
  dragFrame.schedule(()=>{
   const result=translateCards(d.before.cards,d.moving,visible,d.origin,dx,dy,current.z,snap&&!altKey,tree?isNode:undefined);
   if(!result)return;
   setGuide(result.guides);
   d.preview=result.cards;
   if(!final)setDragPreview({source:d.before,cards:result.cards});
  });
 }
 function end(e:React.PointerEvent){
  if(e.pointerId!==drag.current?.pointer&&!touches.current.has(e.pointerId))return;
  motion(e,true);
  cameraFrame.flush();
  if(drag.current?.id&&!drag.current?.path)dragFrame.flush();
  else dragFrame.discard();
  touches.current.delete(e.pointerId);
  const leavingPinch=pinch.current;
  if(touches.current.size<2)pinch.current=null;
  if(leavingPinch&&touches.current.size===1&&p){
   // One finger remains on the canvas. Continue from the final pinch camera
   // as a pan only, even if that finger first landed on a card or pen tool.
   const [pointer,start]=[...touches.current][0];
   drag.current={pointer,start,id:"",origin:camRef.current,before:p,moved:true,moving:[],partial:false};
   return;
  }
  const d=drag.current;if(!d||e.pointerId!==d.pointer)return;
  releaseMaterial();drag.current=null;highlight(undefined);setGuide({});
  if(d.preview)setDragPreview(undefined);
  if(p!==d.before)return;
  if(d.path){
   setStroke([]);
   if(d.path.length<2)return;
   const xs=d.path.map(p=>p.x),ys=d.path.map(p=>p.y);
   const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;
   add({...fresh(tool,""),kind:tool==="手绘箭头"?"arrow":"ink",points:d.path.map(pt=>({x:pt.x-x,y:pt.y-y})),color:s.a},{x,y});
   return;
  }
  if(d.add){
   if(!d.moved)return add(d.add);
   const r=stage.current!.getBoundingClientRect();
   if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)return;
   const {x,y}=world(e.clientX,e.clientY);
   const under=(document.elementsFromPoint(e.clientX,e.clientY).find(el=>el.hasAttribute("data-leaf")) as HTMLElement|undefined)?.dataset.leaf;
   const hit=cards.find(c=>c.id===under)??(!tree?cards.find(c=>visible.has(c.id)&&Math.abs(c.x-x)<85*c.size&&Math.abs(c.y-y)<67*c.size):undefined);
   if(tree){
    const near=nearestBranch(limbs,{x,y},32/camRef.current.z);
    if(hit&&isNode(hit))branch(hit,d.add);
    else if(near)branch(near.limb.card,d.add,near.at);
    else add(d.add);
   }else if(hit&&mode==="人生树"){
    const n={...d.add,parent:hit.id};if(cards.length>=500)return;arrange(mode,[...cards,n]);select(n.id);
   }else add(d.add,{x,y});
  }else if(d.id&&d.moved){
   if(d.partial){msg(partialHint);return}
   if(!d.before.cards.some(c=>d.moving.includes(c.id)&&c.locked)){
    const movedNode=movesTreeNode(d.before.cards,d.moving,tree);
    // A release can precede the scheduled render. Save the final sample once.
    const finalCards=d.preview??cards;
    update(movedNode?{cards:finalCards,treeMode:"自由塑形"}:{cards:finalCards},d.before);
   }
  }else if(!d.moved){
   if(viewModeRef.current!=="edit"){if(viewModeRef.current==="overview"&&d.id)select(d.id);return}
   if(d.id&&(multi||e.shiftKey||e.ctrlKey||e.metaKey)){
    const item=cards.find(c=>c.id===d.id);
    const group=cards.filter(c=>visible.has(c.id)&&(c===item||item?.group&&item.group===c.group)).map(c=>c.id);
    setIds(ids.includes(d.id)?ids.filter(v=>!group.includes(v)):[...new Set([...ids,...group])]);setMulti(true);show("");
   }else if(d.id){
    const c=cards.find(c=>c.id===d.id);
    const related=c?.source?.type==="event"?sources.records.get(c.source.id)?.studioId:undefined;
    if(c?.destination||c?.source?.type==="board")openBoard(c.destination||c.source!.id);
    else if(tree&&related&&related!==active&&others.some(b=>b.id===related))openBoard(related);
    else show("编辑");
   }
   else {show("");select("")}
  }
 }
 const edge=(a:Point,b:Point,key:string)=><StudioLine key={key} x={a.x} y={a.y} u={b.x} v={b.y} s={s}/>;
 const prev=(c:Card,i:number)=>mode==="人生树"?cards.find(a=>a.id===c.parent):mode==="星系图"?cards[0]:cards[i-1];
 const index=pages.findIndex(c=>c===card);
 function page(i:number){
 const c=pages[i];if(!c)return;select(c.id);show("");fit([c]);
 }
 const toolbar=["插入","素材","主题","布局","蓝图"];
 const left=(nodes.length?Math.min(...nodes.map(c=>c.x)):0)-125,right=(nodes.length?Math.max(...nodes.map(c=>c.x)):0)+125;
 const period=[p.start,p.end].filter(Boolean).join(" — ");
 const desc=mode==="自定义轴"?p.axisLabel:mode==="时间轴"?period:"";
 function align(key:"x"|"y"){
  const value=chosen.reduce((n,c)=>n+c[key],0)/chosen.length;
  batch({[key]:value});
 }
 return <div className="studio editor" data-canvas-focus={viewMode!=="edit"?true:undefined} data-canvas-mode={viewMode} data-studio-view-mode={viewMode} tabIndex={-1} onKeyDown={keydown}
 onPointerDownCapture={e=>{
  if(!drag.current?.add||drag.current.pointer===e.pointerId)return;
  abortGesture();e.stopPropagation();e.preventDefault();
 }} onPointerMove={motion} onPointerUp={end} onPointerCancel={abortGesture} onLostPointerCapture={e=>{if(drag.current?.pointer===e.pointerId||touches.current.has(e.pointerId))abortGesture()}}>
 {savingRecipe&&<SaveWorkflow name={p.name} build={()=>templateCopy(p)}
   hint="保留卡片、图层、连线、内嵌媒体和共享选项。事件与作品引用只留卡片本地文字，不带关联文件和跳转。"
   onClose={()=>setSavingRecipe(false)} onSaved={()=>msg("已保存到人生素材箱 · 创作工作流")}/>}
 <header><button onClick={()=>{setSearch({});setActive("");show("");setCode("")}}>‹ 作品</button>
 <input aria-label="作品名" value={p.name} onChange={e=>update({name:e.target.value})} onBlur={()=>{if(!p.name.trim())update({name:mode})}}/>
 <button disabled={!history.length} onClick={undo}>撤销</button><button disabled={!redoHistory.length} onClick={redo}>重做</button>{assistant}
 <button data-save-workflow onClick={()=>setSavingRecipe(true)}>另存为工作流</button>
 <button className="prime" onClick={()=>show("人生时间线")}>人生时间线</button>{status}</header>
 <div className="scene" data-scene ref={stage} style={{backgroundColor:s.bg,
  backgroundImage:p.background?'url("'+p.background+'")':s.name==="星空轨迹"?"radial-gradient(#ffffff40 1px, transparent 1px)":"radial-gradient(#27324a20 1px,transparent 1px)",
  backgroundSize:p.background?"cover":undefined,backgroundPosition:p.background?"center":cam.x+"px "+cam.y+"px",cursor:tool?"crosshair":"grab"}}
  onPointerDown={e=>begin(e)} onWheel={e=>{if(!drag.current&&!pinch.current)zoom(e.deltaY<0?1.1:1/1.1,true)}}>
 <div style={{transform:"translate("+cam.x+"px,"+cam.y+"px) scale("+cam.z+")",transformOrigin:"0 0"}}>
 {map&&<SpaceMap/>}
 <svg width="1" height="1" style={{overflow:"visible",position:"absolute",pointerEvents:"none"}}>
 {tree&&<TreeBranches limbs={limbs} blossom={p.treeTemplate==="樱花回忆树"||p.treeTemplate==="双生情感树"} world={world} ink={!!tool} onAdd={(c,at)=>{
  if(branch(c,{...fresh("新分枝","🌿"),branch:{part:"分枝"}},at))show("编辑")
 }}/>}
 {branchHit&&<circle data-tree-snap cx={branchHit.x} cy={branchHit.y} r={12/cam.z} fill="#ffe883" stroke="#137b6b" strokeWidth={3/cam.z}/>}
 {axis?<><g data-topic-axis>
 {edge({x:left,y:0},{x:right,y:0},"axis")}
 {p.ticks!==false&&nodes.map((node,i)=>{
  if(!visible.has(node.id))return null;
  const c=sources.resolve(node),start=p.start||display.find(n=>n.date&&isNode(n))?.date;
  const day=c.date&&start?Math.round((Date.parse(c.date)-Date.parse(start))/86400000)+1:0;
  const offset=axisOffset(c.x-left,right-left,s.shape);
  return <g key={c.id} data-topic-tick>
   <path stroke={s.a} strokeDasharray="4 4" d={"M"+c.x+" "+offset+" V"+c.y}/><circle cx={c.x} cy={offset} r={s.dot} fill={s.b}/>
   <text x={c.x} y={offset+(c.y<0?35:-24)} fill={s.a} stroke={s.bg} strokeWidth={4} paintOrder="stroke" textAnchor="middle" fontSize="14" fontWeight="bold">
    {mode==="时间轴"&&day>0?"第 "+day+" 天":String(i+1).padStart(2,"0")}
   </text>
  </g>})}</g>
 </>:!tree&&mode!=="自由画布"&&cards.map((c,i)=>{const a=prev(c,i);return a&&a!==c&&visible.has(c.id)&&visible.has(a.id)?edge(a,c,c.id):null})}
 {wires.map(({from,to},i)=>{
  const a=byId.get(from),b=byId.get(to);
  return a&&b?<g data-wire key={i}>{edge(wireAnchor(a,b,boxes.get(a.id)),wireAnchor(b,a,boxes.get(b.id)),"wire"+i)}</g>:null;
 })}
 {stroke.length>1&&<Ink points={stroke} color={s.a} arrow={tool==="手绘箭头"}/>}
 </svg>
 {display.map((c,i)=>visible.has(c.id)&&<button data-leaf={c.id} data-detail-level={isNode(c)?level:undefined} data-kind={c.kind} data-reference={c.source?.type} key={c.id} aria-label={(c.title||"未命名")+(counts.has(c.id)?"，已收起 "+counts.get(c.id)+" 项":"")} aria-pressed={ids.includes(c.id)}
  className={"leaf "+(mode==="故事册"?"book ":"")+(p.topic&&!c.kind?"topic-note ":"")+(c.kind||"")+(tree&&isNode(c)?" tree-bud":"")+(map&&isNode(c)?" map-pin":"")+(p.space==="回忆墙"&&isNode(c)?" wall-photo":"")}
  style={{left:c.x,top:c.y,transform:`translate(-50%,-50%) rotate(${c.rotation??0}deg) scale(${c.size})`,opacity:c.opacity??1,
   borderColor:ids.includes(c.id)?s.a:"transparent",zIndex:layers.get(c.id),cursor:tool?"crosshair":c.locked?"default":"grab"}}
  onPointerDown={e=>begin(e,c.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select(c.id);show("编辑")}}}>
  {c.locked&&<LockKeyhole className="studio-lock" size={16}/>}
  {level!=="full"&&isNode(c)?(level==="symbol"?
    c.photo?<img className="cf-cover" alt="" draggable={false} src={c.photo}/>:<span className="cf-icon">{c.icon||"◆"}</span>
    :<strong>{c.title||"未命名"}</strong>)
   :tree&&isNode(c)?<span className="bud-content" data-part={c.branch?.part} style={{opacity:c.branch?.planned?.5:1}}>
    {c.photo?<img src={c.photo} draggable={false}/>:<span className="bud-icon" style={{fontSize:24+(c.branch?.rating??0)*3}}>{c.branch?.planned?"🌷":c.branch?.part==="叶子"?c.icon:parts.find(t=>t[0]===c.branch?.part)?.[1]||c.icon}</span>}
    <b>{c.title||"新叶子"}</b>{c.branch?.rating?<span className="tree-stars">{"★".repeat(c.branch.rating)}</span>:null}
    {c.branch?.progress!==undefined&&<progress value={c.branch.progress} max="100"/>}
   </span>:map&&isNode(c)?<span>📍 {c.title||"地点"}</span>:c.points?<InkCard card={c}/>:c.kind==="text"?<span style={{color:c.color??s.a}}>{c.title||"文本框"}</span>:
   c.kind==="sticker"?c.icon:c.kind==="photo"&&c.photo?<Photo card={c}/>:<>
   {c.photo&&<Photo card={c}/>}<small style={{color:s.a}}><span>{mode==="故事册"?"PAGE "+(i+1):mode==="旅程轴"?"STOP "+(i+1):c.icon}</span> {mode!=="自定义轴"&&c.date} {c.video&&"▶ 视频"}</small>
   <strong>{c.title||"未命名"}</strong>{(c.note||c.fields?.length)?<p>{c.note||c.fields?.map(f=>f.value||f.name).join(" · ")}</p>:null}</>}
  {counts.has(c.id)&&<span className="cf-count" data-fold-count={counts.get(c.id)}>+{counts.get(c.id)}</span>}
 </button>)}
 </div>
 {guide.x!==undefined&&<i className="studio-guide" style={{left:cam.x+guide.x*cam.z,top:0,width:1,height:"100%"}}/>}
 {guide.y!==undefined&&<i className="studio-guide" style={{top:cam.y+guide.y*cam.z,left:0,height:1,width:"100%"}}/>}
 </div>
 <div className="studio-actions">
  {tool?<button className="prime" onClick={()=>chooseTool("")}><PenLine size={15}/>{tool}中 · 取消</button>:<>
   {!multi&&capabilities.semanticZoom&&<>
     {focusStep&&<button className="cf-return" data-focus-back onClick={focusBack}><ArrowLeft size={15}/>返回上层</button>}
     <button className="cf-entry" data-focus-entry aria-pressed={panel==="视野"} onClick={()=>show(panel==="视野"?"":"视野")}>
       <Scan size={16}/>视野{visible.size<cards.length?" · "+visible.size+"/"+cards.length:""}
     </button>
   </>}
   {!multi&&<button className="topic-id" onClick={()=>show("布局")}>{p.topic&&topicIcon(p.topic)} {p.space||mode}{desc&&" · "+desc}</button>}
   {!multi&&tree&&<button onClick={()=>shape(!free)}>{p.treeMode}</button>}
   {!multi&&<SpaceActions board={p} events={sources.events} add={()=>show("引用")} open={()=>{show("");setMulti(true)}} replace={(next,name)=>{
    if(locked||cards.some(c=>c.locked))return msg("请先解锁元素");
    if(next.length>500)return msg("每幅画布最多 500 个元素");
    if(!update({cards:next,name:name||p.name}))return;fit(next);
  }}/>}
   <button aria-pressed={multi} onClick={()=>{setMulti(!multi);show("");if(multi)select("")}}><MousePointer2 size={14}/>{multi?"结束多选 "+ids.length:"多选"}</button>
   {multi&&ids.length>1&&<>
    <button disabled={locked||partial} onClick={()=>batch({group:createId("group")})}><Group size={15}/>组合</button>
    {chosen.some(c=>c.group)&&<button disabled={locked||partial} onClick={()=>batch({group:undefined})}>解组</button>}
    {ids.length===2&&<button disabled={locked} onClick={toggleWire}>{pair?<><Unlink size={15}/>断开</>:<><Link2 size={15}/>连接</>}</button>}
    <button disabled={locked||partial} onClick={()=>align("y")}>水平对齐</button><button disabled={locked||partial} onClick={()=>align("x")}>垂直对齐</button>
   </>}
   {multi&&ids.length>0&&<>
    {partial&&<span className="cf-note">{partialHint}</span>}
    <button onClick={copySelected}><Copy size={15}/>复制</button>
    <button disabled={partial} onClick={()=>batch({locked:!locked})}>{locked?"解锁":"锁定"}</button>
    <button disabled={locked||partial} onClick={remove}>删除</button>
   </>}
   {clip&&<button onClick={()=>paste()}><ClipboardPaste size={14}/>粘贴</button>}
  </>}
 </div>
 <div className="camera"><button aria-label="缩小" onClick={()=>zoom(.8)}>−</button><button onClick={()=>focusStep||lens.folds.length?fitVisible():fit(cards,false,map)}>{Math.round(cam.z*100)}% · 适配</button><button aria-label="放大" onClick={()=>zoom(1.25)}>＋</button>
 {mode==="故事册"&&<><button disabled={index<=0} onClick={()=>page(index-1)}>上一页</button><button disabled={index>=pages.length-1} onClick={()=>page(index+1)}>下一页</button></>}<button data-enter-studio-overview onClick={()=>enterCanvasMode("overview")} title="收起工具栏和面板，自动适配整个画布"><Maximize2 size={15}/>看全画布</button><button data-enter-studio-presentation onClick={()=>enterCanvasMode("presentation")} title="全屏只读展示，保留缩放与平移"><Eye size={15}/>展示作品</button></div>
 <footer><button className="prime" onClick={()=>{if(add(fresh("")))show("编辑")}}>＋ {mode==="人生树"?"分支":"卡片"}</button>
 {toolbar.map(t=><button key={t} aria-pressed={t===panel} onClick={()=>{chooseTool("");if(t==="蓝图"&&panel!=="蓝图")readCurrentBlueprint(p);show(panel===t?"":t)}}>{t==="素材"?"素材箱":t}</button>)}</footer>
 {panel&&<aside key={panel}><header><b>{panel==="素材"?"人生素材箱":panel} · {mode}</b><button onClick={()=>show("")}>完成</button></header>
 {panel==="视野"&&<CanvasFocus projection={projection} model={lensModel} cards={display} selected={selected} focus={focusOn} back={focusBack} change={changeFolds}/>}
 {panel==="人生时间线"&&<PinBoard board={restricted?{...p,cards:p.cards.filter(c=>!sources.restricted(c))}:p} report={msg} flush={()=>pending.current}/>}
 {panel==="插入"&&<InsertTools add={c=>{if(add(c)&&c.kind!=="sticker")show("编辑")}} draw={t=>{chooseTool(t);show("");setMulti(false);select("")}}/>}
 {panel==="蓝图"&&<><button onClick={()=>setSavingRecipe(true)}>另存为工作流</button><button onClick={()=>readCurrentBlueprint(p)}>读取当前蓝图</button>{io}</>}
 {panel==="布局"&&<>
  {mode==="人生树"&&!tree&&<button onClick={()=>shape(true,cards.map(c=>({...c,branch:{part:c.parent?"叶子":"种子",manual:{x:c.x,y:c.y}}})))}>启用自然树形 · 保留位置</button>}
  <p>切换会自动排列，可撤销。时间轴按日期排序，未填写日期的卡片排在最后。</p>
  {modes.map(m=><button key={m} aria-pressed={mode===m} onClick={()=>arrange(m)}>{m}</button>)}
  <button onClick={()=>arrange(mode)}>重新排列</button>
  {mode==="自定义轴"&&<label>轴的含义<input value={p.axisLabel??""} onChange={e=>update({axisLabel:e.target.value})}/></label>}
  {mode==="时间轴"&&<>
   <label>开始日期<input type="date" max={p.end||"9999-12-31"} value={p.start??""} onChange={e=>{if(e.target.validity.valid)update({start:e.target.value})}}/></label>
   <label>结束日期<input type="date" min={p.start||"0001-01-01"} max="9999-12-31" value={p.end??""} onChange={e=>{if(e.target.validity.valid)update({end:e.target.value})}}/></label>
  </>}
  {axis&&<button aria-pressed={p.ticks!==false} onClick={()=>update({ticks:p.ticks===false})}>{p.ticks===false?"显示刻度":"隐藏刻度"}</button>}
  <button aria-pressed={snap} onClick={()=>setSnap(!snap)}>自动吸附 · {snap?"开":"关"}</button>
  <details><summary>图层 · {cards.length}</summary>{[...ordered].reverse().map(c=><button key={c.id} onClick={()=>{select(c.id);show("编辑");fit([c])}}>{c.locked?"🔒 ":""}{safeCard(c).title||"未命名"}</button>)}</details>
 </>}
 {(panel==="素材"||panel==="引用")&&<StudioBox begin={begin} add={add} sources={sources} boards={others} initial={panel==="引用"?p.space==="关系网络"?"人物档案":p.space==="回忆墙"||p.space==="人生相册"?"图库照片":"事件":undefined} parent={mode==="人生树"?(view??display[0])?.title:undefined}/>}
 {panel==="编辑"&&card&&sources.restricted(card)&&<div className="source-note">
  <p>{view?.title}，原引用已保留。</p>
  {locked&&<button disabled={partial} onClick={()=>batch({locked:false})}>解锁</button>}
  <button disabled={locked||partial} onClick={remove}>移除引用</button>
 </div>}
 {panel==="编辑"&&card&&!sources.restricted(card)&&<>
  {!!card.materialIds?.length&&<div className="source-note" data-linked-materials>
    <Link to="/materials?tab=library">共享素材 ↗</Link>
    <p>{materialLabels(card.materialIds,sources.materials)}</p>
    {card.materialIds.map(id=><small key={id}>{sources.materials.get(id)?.description}</small>)}
  </div>}
  {partial&&<p className="cf-note">{partialHint}</p>}
  {capabilities.semanticZoom&&<button className="cf-editor" data-edit-focus onClick={()=>show("视野")}><Scan size={15}/>
    {capabilities.collapse?"聚焦与折叠":capabilities.focus==="section"?"聚焦区段":"聚焦视野"}</button>}
  {capabilities.collapse&&!!projection.tree.children.get(card.id)?.length&&<div className="cf-ops">
   <button data-fold-node onClick={()=>changeFolds(foldBranch(projection.tree,lens.folds,card.id,counts.has(card.id)?"level":"close"),card.id)}>
    {counts.has(card.id)?"展开一层":"折叠分支"}</button>
   <button data-open-node onClick={()=>changeFolds(foldBranch(projection.tree,lens.folds,card.id,"open"),card.id)}>展开全部子节点</button>
  </div>}
  {card.source&&view&&<div className="source-note"><b>{view.title}</b> · 引用<p>{view.date} {view.note}</p>
   {view.photo&&<img src={view.photo} alt={view.title}/>}
   {view.video&&<video src={view.video} controls/>}
   {record&&<button onClick={()=>useAppStore.getState().openEditEvent(record.id)}>编辑原事件</button>}
   <button disabled={locked||partial} onClick={remove}>移除引用</button>
  </div>}
  {destination&&destination!==active&&<button onClick={()=>openBoard(destination)}>打开关联作品 ↗</button>}
  <button disabled={partial} onClick={()=>batch({locked:!locked})}>{locked?"解锁":"锁定"}</button>
  {chosen.some(c=>c.group)&&<button disabled={locked||partial} onClick={()=>batch({group:undefined})}>解组</button>}
  <button onClick={copySelected}>复制到剪贴板</button>
  <fieldset className="leaf-settings" disabled={locked}>
   <button onClick={()=>layer(true)}>置顶</button><button onClick={()=>layer(false)}>置底</button>
   <button onClick={()=>paste({cards:chosen,wires})}>复制</button>
   {tree&&isNode(card)&&!card.parent&&<label>对应人物<select value={card.source?.type==="person"?card.source.id:""} onChange={e=>change({source:e.target.value?{type:"person",id:e.target.value}:undefined})}>
    <option value="">使用自己的标题</option>{sources.people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
   </select></label>}
   {tree&&isNode(card)&&<TreeControls key={card.id} board={safeBoard!} card={card} change={change} projects={others} report={msg}
    moveParent={parent=>shape(free,cards.map(c=>c===card?{...c,parent:parent||undefined,branch:{...c.branch,at:1}}:c))}
    add={items=>{if(cards.length+items.length>500)return msg("每幅画布最多 500 个元素");shape(true,[...cards,...items])}}/>}
   {!card.source&&card.kind!=="sticker"&&!card.points&&<input aria-label="标题" placeholder="卡片标题" value={card.title} onChange={e=>change({title:e.target.value})}/>}
   {(card.kind==="sticker"||isNode(card))&&<input aria-label="图形" value={card.icon} onChange={e=>change({icon:e.target.value})}/>}
   {card.kind==="text"||card.points?<label>颜色<input type="color" value={card.color??s.a} onChange={e=>change({color:e.target.value})}/></label>:null}
   {isNode(card)&&!card.source&&<>
    {mode!=="自定义轴"&&<input aria-label="日期" type="date" value={card.date} onChange={e=>change({date:e.target.value})}/>}
    {mode==="自定义轴"&&<>
     <button disabled={nodes.indexOf(card)===0} onClick={()=>reorder(-1)}>前移一站</button>
     <button disabled={nodes.indexOf(card)===nodes.length-1} onClick={()=>reorder(1)}>后移一站</button>
    </>}
    {mode==="时间轴"&&<button onClick={()=>arrange(mode)}>按日期重排</button>}
    <textarea aria-label="正文" placeholder="写下这一刻…" value={card.note} onChange={e=>change({note:e.target.value})}/>
    {card.fields?.map((f,i)=><label key={i}>{f.name}<input aria-label={f.name} value={f.value} onChange={e=>change({fields:card.fields?.map((v,j)=>j===i?{...v,value:e.target.value}:v)})}/></label>)}
    <FileTool label="添加照片" load={file=>void attach(file,"photo",card.id)}/>
    {card.photo&&<><CropTools card={card} change={change}/><button onClick={()=>change({photo:undefined,crop:undefined})}>移除照片</button></>}
    <FileTool label="添加视频（最多 8 MB）" video load={file=>void attach(file,"video",card.id)}/>
    {card.video&&<><video src={card.video} controls playsInline/><button onClick={()=>change({video:undefined})}>移除视频</button></>}
   </>}
   <label>卡片大小<input type="range" min=".5" max="2" step=".05" value={card.size} onChange={e=>change({size:+e.target.value})}/></label>
   <label>旋转 {card.rotation??0}°<input aria-label="旋转" type="range" min="-180" max="180" value={card.rotation??0} onChange={e=>change({rotation:+e.target.value})}/></label>
   <label>透明度<input type="range" min="0" max="1" step=".05" value={card.opacity??1} onChange={e=>change({opacity:+e.target.value})}/></label>
   {!card.source&&<button disabled={partial} onClick={remove}>删除卡片</button>}
  </fieldset>
  <button className="prime" onClick={()=>show("素材")}>{mode==="人生树"?"从素材箱添加子节点":"打开人生素材箱"}</button>
  {mode==="人生树"&&<button className="prime" onClick={()=>{if(add(fresh("新分支")))show("编辑")}}>添加子节点</button>}
 </>}
 {panel==="主题"&&<>
 <FileTool label="背景图片" load={file=>void attach(file,"background")}/>
 {p.background&&<button onClick={()=>update({background:undefined})}>移除背景</button>}
 <div className="tray">{skins.map(([name,a,b],i)=><button key={name} aria-pressed={s.name===name} onClick={()=>style(skin(i))}><i style={{display:"block",height:6,borderRadius:6,background:"linear-gradient(90deg,"+a+","+b+")"}}/>{name}</button>)}</div>
 <label>形状<select value={s.shape} onChange={e=>style({shape:e.target.value})}>{["直线","曲线","折线"].map(a=><option key={a}>{a}</option>)}</select></label>
 <label>纹理<select value={s.texture} onChange={e=>style({texture:e.target.value})}>{skins.map((_,i)=><option key={i}>{skin(i).texture}</option>)}</select></label>
 {(["a","b","bg"] as const).map((k,i)=><label key={k}>{["起色","终色","背景"][i]}<input type="color" value={s[k]} onChange={e=>style({[k]:e.target.value})}/></label>)}
 {(["width","dot","glow"] as const).map((k,i)=><label key={k}>{["粗细","节点","发光"][i]}<input type="range" min={k==="width"?1:0} max={24} value={s[k]} onChange={e=>style({[k]:+e.target.value})}/>{s[k]}</label>)}
 <button onClick={()=>act(()=>{localStorage.setItem("lw.axis.style",JSON.stringify(s));msg("已应用到横向主时间线")})}>应用到横向主线（保持直线）</button><button onClick={()=>{localStorage.removeItem("lw.axis.style");msg("已恢复默认线条")}}>恢复主线默认</button><Link to="/timeline">查看时间线 ↗</Link>
 </>}
 </aside>}
 <span ref={materialGhost} hidden aria-hidden="true" data-studio-material-preview
  style={{position:"fixed",left:0,top:0,zIndex:99,pointerEvents:"none",fontSize:28}}/>
 {viewMode!=="edit"&&<div className="canvas-mode-bar" data-studio-mode-switch role="group" aria-label="切换画布模式" style={{top:62}}><button type="button" data-switch-studio-mode="overview" aria-pressed={viewMode==="overview"} onClick={()=>enterCanvasMode("overview")}>看全画布</button><button type="button" data-switch-studio-mode="presentation" aria-pressed={viewMode==="presentation"} onClick={()=>enterCanvasMode("presentation")}>展示作品</button>
   {viewMode==="presentation"&&<button onClick={()=>setLibraryOpen(true)}>艺术轴方案库</button>}</div>}
 {libraryOpen&&<ArtLibrary {...artLibrary} close={()=>setLibraryOpen(false)} select={entry=>{setLibraryOpen(false);setArtRef(entry.refId)}}/>}
 {selectedArt&&<ArtDesk key={selectedArt.refId} source={selectedArt} events={[]} important={[]}
   boardItems={display.filter(c=>isNode(c)&&!sources.restricted(c)).map(c=>({id:c.id,title:c.title,date:c.date||"",note:c.note||"",photo:c.photo,type:"normal",source:c.source,planned:c.branch?.planned}))}
   close={()=>setArtRef("")} openItem={()=>{}}/>}
 {viewMode!=="edit"&&<CanvasModeBar mode={viewMode} scale={cam.z} notice={modeNotice} onFit={()=>fitModeCanvas()} onZoomIn={()=>zoom(1.25)} onZoomOut={()=>zoom(.8)} onExit={exitCanvasMode}/>}
 </div>;
}
