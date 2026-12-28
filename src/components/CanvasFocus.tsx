import {useEffect, useLayoutEffect, useRef, useState, type RefObject} from "react";
import {Focus, FoldVertical, Layers, UnfoldVertical} from "lucide-react";
import {canvasProfileFor} from "../lib/canvasProfiles";
import {detailAt, foldBranch, initialLens, projectView, readLens, restoreCamera, type Camera, type Detail, type Lens, type Scope, type Snapshot} from "../lib/canvasFocus";
import {type Card} from "../lib/studio";

type Work={id:string;mode:string};
type Projection=ReturnType<typeof projectView>;
const keyFor=(storage:string,p:Work)=>JSON.stringify(["lw.studio.view.v1",storage,p.id,p.mode]);
function stored(storage:string,p:Work){
  try{return readLens(localStorage.getItem(keyFor(storage,p)))}catch{return {lens:initialLens()}}
}
function frame(el:HTMLElement,camera:Camera):Snapshot{
  return {width:el.clientWidth,height:el.clientHeight,camera};
}

// A view is private to the current browser. It never enters Board, history, AI or sync.
export function useCanvasLens(storage:string,p:Work|undefined,stage:RefObject<HTMLDivElement>,cam:Camera,editing:boolean){
  const key=p?keyFor(storage,p):"";
  const capabilities=canvasProfileFor(p?.mode??"").capabilities;
  const [local,setLocal]=useState({key:"",lens:initialLens()});
  const lens=local.key===key?local.lens:initialLens();
  const save=useRef<()=>void>(()=>{});
  const mounted=useRef("");
  useLayoutEffect(()=>{
    mounted.current=key;
    if(p)setLocal({key,lens:stored(storage,p).lens});
    const flush=()=>save.current();
    window.addEventListener("pagehide",flush);
    return ()=>{flush();save.current=()=>{};window.removeEventListener("pagehide",flush)};
  },[key]);
  useEffect(()=>{
    const el=stage.current;
    if(!key||local.key!==key||!editing||!el||!capabilities.semanticZoom)return;
    const snapshot=frame(el,cam);
    save.current=()=>{
      try{localStorage.setItem(key,JSON.stringify({frame:snapshot,lens}))}catch{/* Storage may be disabled. */}
    };
    const timer=window.setTimeout(save.current,180);
    return ()=>window.clearTimeout(timer);
  },[key,local,editing,cam]);
  function cameraFor(board:Work){
    const el=stage.current;
    if(!el||mounted.current!==keyFor(storage,board))return;
    const saved=stored(storage,board).frame;
    if(saved)return restoreCamera(saved,el.clientWidth,el.clientHeight);
  }
  function set(next:Lens){setLocal({key,lens:next})}
  return {lens,set,cameraFor,capabilities,level:capabilities.semanticZoom?detailAt(lens.detail,cam.z):"full" as const};
}

export function snapshotFocus(el:HTMLElement,cam:Camera,lens:Lens,scope:Scope,selected?:string):Lens{
  const path=[...lens.path,{...frame(el,cam),scope,folds:lens.folds,selected}];
  return {...lens,path,folds:scope.kind==="subtree"?lens.folds.filter(id=>id!==scope.root):lens.folds};
}

const levels:[Detail,string][]=[["full","完整"],["auto","自动"],["title","标题"],["symbol","图标"]];
type Props={
  projection:Projection; model:ReturnType<typeof useCanvasLens>; cards:Card[]; selected:string;
  focus:(s:Scope)=>void; back:()=>void; change:(folds:string[],id?:string)=>void;
};
export function CanvasFocus({projection:v,model,cards,selected,focus,back,change}:Props){
  const {lens,capabilities:caps}=model;
  const options=caps.focus==="region"?cards:caps.collapse?v.order.filter(c=>v.visible.has(c.id)):v.order;
  const startId=options.find(c=>c.id===selected)?.id??options[0]?.id??"";
  const [id,pick]=useState(startId);
  const i=options.findIndex(c=>c.id===id);
  const [last,until]=useState(options[Math.min(i+2,options.length-1)]?.id??"");
  const [radius,resize]=useState(400);
  const count=v.tree.below(id).size;
  const closed=v.counts.get(id)??0;
  const center=caps.focus==="center";
  const section=caps.focus==="section";
  const allClosed=v.foldRoots;
  const list=options.map((a,index)=><option value={a.id} key={a.id}>{index+1} · {a.title||a.icon||"未命名"}{caps.dated&&a.date?" · "+a.date:""}</option>);
  return <div className="cf-panel" data-focus-panel>
    <div className="cf-summary"><Layers size={16}/>显示 {v.visible.size} / {cards.length} 项
      {!!lens.path.length&&<button data-focus-up onClick={back}>返回上层</button>}
    </div>
    {options.length>0&&<>
      {!center&&<label>{section?"起点":caps.collapse?"分支":"中心元素"}
        <select data-focus-start value={id} onChange={e=>pick(e.target.value)}>{list}</select>
      </label>}
      {section&&<label>终点<select data-focus-end value={last} onChange={e=>until(e.target.value)}>{list}</select></label>}
      {(center||caps.focus==="region")&&<>
        {center&&<p>以「{options[0].title||"星系中心"}」为中心</p>}
        <label>范围<input aria-label="聚焦半径" type="range" min={50} max={2000} step={25} value={radius} onChange={e=>resize(Number(e.target.value))}/><output>{radius}</output></label>
      </>}
      <button className="prime" data-focus-apply disabled={i<0} onClick={()=>{
        if(caps.focus==="subtree")focus({kind:"subtree",root:id});
        else if(section)focus({kind:"section",start:id,end:last});
        else focus({kind:center?"center":"region",anchor:center?options[0].id:id,radius});
      }}><Focus size={16}/>{section?"聚焦区段":center?"聚焦星系中心":caps.collapse?"聚焦子树":"聚焦区域"}</button>
      {caps.collapse&&<>
        {count>0&&<div className="cf-ops">
          {closed?<button data-focus-level onClick={()=>change(foldBranch(v.tree,lens.folds,id,"level"),id)}>展开一层</button>
            :<button data-focus-fold onClick={()=>change(foldBranch(v.tree,lens.folds,id,"close"),id)}>折叠 {count} 项</button>}
          <button data-focus-open onClick={()=>change(foldBranch(v.tree,lens.folds,id,"open"),id)}>展开此分支</button>
        </div>}
        <div className="cf-ops">
          <button disabled={!allClosed.length} data-fold-roots onClick={()=>change(allClosed)}><FoldVertical size={15}/>只看根节点</button>
          <button disabled={!v.counts.size} data-unfold-all onClick={()=>change([])}><UnfoldVertical size={15}/>全部展开</button>
        </div>
      </>}
    </>}
    <fieldset><legend>语义缩放</legend>
      <div className="cf-ops">{levels.map(([value,label])=><button data-detail={value} key={value} aria-pressed={lens.detail===value} onClick={()=>model.set({...lens,detail:value})}>{label}</button>)}</div>
      <p>{lens.detail==="auto"?"随缩放自动切换图标、标题和完整卡片。":"仅改变画布显示，保留原始内容。"}</p>
    </fieldset>
  </div>;
}
