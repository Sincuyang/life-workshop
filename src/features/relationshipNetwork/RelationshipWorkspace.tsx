import {useEffect,useState} from "react";
import {db} from "../../db";
import {useAppStore} from "../../store";
import {PersonProfile,usePeople} from "../../components/BondBook";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "../../components/ui/dialog";
import {relationshipKey} from "../../lib/collectionSettings";
import Network from "./Network";
import {initialNetwork,referenceIssues,validSnapshot,type MoveSnapshot,type NetworkValue,type Move} from "./layout";
import "./workspace.css";

type Entry=Move & {destination:string};
type Document={graph:NetworkValue;history:Entry[]};
// Resolve historical membership against that frame, even after renames or deletions.
function consistent(frame:MoveSnapshot){
  if(!validSnapshot(frame))return false;
  const {move}=frame;
  function matches(list:MoveSnapshot["before"],center?:string,layer?:string){
    const ids=new Set(list.map(l=>l.id));
    const members=list.flatMap(l=>l.members);
    return ids.size===list.length&&!ids.has("")&&
      members.every(Boolean)&&new Set(members).size===members.length&&
      (center===undefined||list[0].members.includes(center))&&
      list.find(l=>l.members.includes(move.personId))?.id===layer;
  }
  return !!move.personId&&!!move.to&&matches(frame.before,frame.previousCenter,move.from)&&
    matches(frame.after,frame.center,move.to);
}

function valid(data:unknown):data is Document {
  if(!data||typeof data!=="object")return false;
  const {graph:g,history}=data as Document;
  const string=(s:unknown)=>typeof s==="string";
  return !!g&&Array.isArray(g.rings)&&Array.isArray(g.groups)&&
    [...g.rings,...g.groups].every(l=>l&&string(l.id)&&string(l.name)&&Array.isArray(l.members)&&l.members.every(string))&&
    (g.center===undefined||string(g.center))&&!!g.affinity&&typeof g.affinity==="object"&&!Array.isArray(g.affinity)&&
    Object.values(g.affinity).every(n=>Number.isFinite(n)&&n>=0&&n<=100)&&
    Array.isArray(g.edges)&&g.edges.every(e=>e&&[e.id,e.from,e.to,e.label].every(string))&&
    (g.snapshots===undefined||(Array.isArray(g.snapshots)&&g.snapshots.every(consistent)))&&
    Array.isArray(history)&&history.every(h=>h&&[h.personId,h.destination,h.date,h.note].every(string));
}

export function RelationshipWorkspace(){
  const id=useAppStore(s=>s.activeCollectionId);
  return <Launcher key={id} id={id}/>;
}

function Launcher({id}:{id:string}){
  const [open,show]=useState(false);
  return <>
    <button type="button" data-open-network onClick={()=>show(true)}>人物关系网络</button>
    {open&&<Editor id={id} close={()=>show(false)}/>}
  </>;
}

function Editor({id,close}:{id:string;close:()=>void}){
  const key=relationshipKey(id);
  const {people}=usePeople();
  const [base,setBase]=useState<string>();
  const [doc,setDoc]=useState<Document>();
  const [dirty,mark]=useState(false);
  const [busy,lock]=useState(false);
  const [error,report]=useState("");
  const [profile,view]=useState<string>();
  const [version,reload]=useState(0);
  useEffect(()=>{
    let active=true;
    db.settings.get(key).then(row=>{
      if(!active)return;
      if(row&&!valid(row.value)){report("关系数据格式异常，已停止编辑并保留原数据。");return}
      setBase(JSON.stringify(row?.value));
      setDoc(row?row.value as Document:{graph:initialNetwork(),history:[]});
    }).catch(()=>{if(active)report("读取失败，请重新打开。")});
    return ()=>{active=false};
  },[key,version]);
  useEffect(()=>{
    if(!dirty)return;
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);
  const discard=()=>!busy&&(!dirty||window.confirm("放弃未保存的关系修改？人物档案会保留。"));
  function exit(){if(discard())close()}
  async function save(next:Document){
    if(!valid(next)){report("圈层或变化记录异常，未覆盖已保存的网络。请核对后重新载入。");return}
    lock(true);
    try{
      const ok=await db.transaction("rw",db.settings,db.collections,async()=>{
        if(!await db.collections.get(id)||JSON.stringify((await db.settings.get(key))?.value)!==base)return false;
        await db.settings.put({key,value:next});
        return true;
      });
      if(!ok){report("栏目或关系网络已变更，本次未保存。请核对后重新载入。");return}
      setBase(JSON.stringify(next));mark(false);report("");
    }catch{report("保存失败，修改仍在，请检查本机空间后重试。")}
    finally{lock(false)}
  }
  function edit(graph:NetworkValue,move?:Move){
    if(!doc||busy)return;
    const destination=graph.rings.find(r=>r.id===move?.to)?.name??"";
    setDoc({graph,history:move?[...doc.history,{...move,destination}]:doc.history});
    mark(true);
  }
  const names=new Map(people.map(p=>[p.id,p.name]));
  return <Dialog open onOpenChange={open=>{if(!open)exit()}}>
    <DialogContent className="relationship-workspace" onKeyDown={e=>e.stopPropagation()}
      onEscapeKeyDown={e=>{const inner=document.querySelector(".rn dialog[open]");if(inner){e.preventDefault();inner.dispatchEvent(new Event("cancel",{cancelable:true}))}}}
      onInteractOutside={e=>e.preventDefault()}>
      <DialogTitle className="sr-only">人物关系网络</DialogTitle>
      <div className="relationship-toolbar">
        <button type="button" onClick={exit}>‹ 返回画布</button>
        <DialogDescription>样式和回看随网络保存 · 档案单独保存</DialogDescription>
        <span role="status">{busy?"保存中…":dirty?"有未保存修改":base?"已保存":"新网络"}</span>
        <button type="button" disabled={busy} onClick={()=>{
          if(discard()){setDoc(undefined);report("");mark(false);reload(v=>v+1)}
        }}>重新载入</button>
        <button type="button" data-save-network disabled={!dirty||busy||!doc||doc.graph.edges.some(e=>!e.label.trim())||!!referenceIssues(people,doc.graph).errors.length}
          onClick={()=>doc&&void save(doc)}>保存网络</button>
      </div>
      {error&&<p role="alert">{error}</p>}
      {doc?<div className="relationship-scroll" ref={el=>{if(el)el.inert=busy}}>
        <Network key={version} scope="real" people={people.map(p=>({...p,details:[
          {label:"认识",value:p.met},{label:"地点",value:p.place},{label:"生日",value:p.birthday}
        ].filter(d=>d.value)}))} value={doc.graph} onChange={edit} onAddPerson={()=>view("")} onOpenPerson={view}/>
        <details className="relationship-log">
          <summary>圈层变化记录 · {doc.history.length}</summary>
          {doc.history.length>(doc.graph.snapshots?.length??0)&&<small>早期记录仅保留文字，未保存当时的圈层布局。</small>}
          {doc.history.slice().reverse().map((h,i)=><p key={i}>{h.date} · {names.get(h.personId)??"缺失人物"} → {h.destination}　{h.note}</p>)}
        </details>
        <small>移动人物时选“移动并记录”，保存网络后即可回看移动前后的圈层。</small>
      </div>:!error&&<p>正在读取关系网络…</p>}
      {profile!==undefined&&<PersonProfile id={profile} close={()=>view(undefined)}/>}
    </DialogContent>
  </Dialog>;
}
