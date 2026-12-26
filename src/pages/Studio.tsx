import {Assistant} from "./Assistant";
import {useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import {stringify} from "yaml";
import {db,createId} from "../db";
import {useAppStore} from "../store";
import {StudioLine} from "../components/StudioLine";
import {modes,skins,skin,layout,blueprint,readBoard,type Board,type Card,type Style} from "../lib/studio";
import {StudioBox} from "./StudioBox";
import "./studio.css";

const labels=["按日期回看生活","从一个起点长出分支","沿途串起每一站","照片与文字自由拼贴","围绕中心建立联系","按页讲述一次经历","把目标拆成台阶"];
const glyphs=["◷","♧","⌁","▦","✧","▤","↗"];
const seed=[0,3,2,6,4,1,7];
type Project=Board&{id:string};
type Point={x:number;y:number};
const fresh=(title:string,icon="✦"):Card=>({title,icon,id:createId("leaf"),date:"",note:"",size:1,x:0,y:0});
function make(i:number):Board{
 const cards=["起点","第二站","第三站"].map((name,j)=>fresh(i===1?["我的成长","学习","生活"][j]:i===4?["我的世界","朋友","兴趣"][j]:i===6?["起步","实践","目标"][j]:i===5?"第 "+(j+1)+" 页":name,["✦","✎","♡"][j]));
 cards[1].parent=cards[2].parent=cards[0].id;
 return {name:"我的"+modes[i],mode:modes[i],style:skin(seed[i]),cards:i===3?[]:layout(cards,modes[i])};
}
export function Studio(){
 const id=useAppStore(s=>s.activeCollectionId);
 return <Editor key={id} storage={"studio.v1."+id}/>
}
function Editor({storage}:{storage:string}){
 const [projects,setProjects]=useState<Project[]>([]),[ready,setReady]=useState(false),[active,setActive]=useState(""),[message,msg]=useState(""),[history,remember]=useState<Project[]>([]);
 const [panel,show]=useState(""),[selected,select]=useState(""),[code,setCode]=useState("");
 const [cam,move]=useState({x:180,y:180,z:.85}),stage=useRef<HTMLDivElement>(null);

 const drag=useRef<{start:Point;id:string;origin:Point;before:Project;add?:Card;moved:boolean}|null>(null);
 const current=useRef(projects);current.current=projects;
 const [ghost,hover]=useState<Point|null>(null);
 useEffect(()=>{db.settings.get(storage).then(v=>{setProjects((v?.value as Project[])??[]);setReady(true)}).catch(e=>msg(String(e)))},[storage]);
 const p=projects.find(a=>a.id===active);
 function save(list:Project[]){
 setProjects(list);void db.settings.put({key:storage,value:list}).catch(e=>msg("保存失败，请导出备份 "+String(e)));
 }
 function fit(cards:Card[]){
 const w=stage.current?.clientWidth||Math.min(window.innerWidth,960),h=stage.current?.clientHeight||400;
 const xs=cards.map(c=>c.x),ys=cards.map(c=>c.y);if(!xs.length){xs.push(0);ys.push(0)}
 const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);
 const z=Math.max(.05,Math.min(1,(w-20)/(right-left+250),(h-32)/(bottom-top+220)));
 move({x:w/2-(left+right)*z/2,y:h/2-(top+bottom)*z/2,z});
 }
 function enter(b:Project){
 setCode("");
 setActive(b.id);select("");show("");remember([]);msg("");requestAnimationFrame(()=>fit(b.cards));
 }
 function create(b:Board){
 const n={...b,id:createId("board")};save([n,...projects]);enter(n)
 }
 function update(patch:Partial<Board>,before=p){
 if(!p||!before)return;
 remember(h=>[before,...h].slice(0,30));save(projects.map(a=>a===p?{...a,...patch}:a));
 }
 function zoom(k:number){
 const x=(stage.current?.clientWidth??0)/2,y=(stage.current?.clientHeight??0)/2,z=Math.min(3,Math.max(.05,cam.z*k));
 move({x:x-(x-cam.x)*z/cam.z,y:y-(y-cam.y)*z/cam.z,z});
 }
 function act(fn:()=>void){try{fn()}catch(e){msg(String(e))}}
 const io=<><p>画布蓝图含文字与嵌入照片，分享前请检查。导入将创建副本。</p>
 <input aria-label="导入蓝图" type="file" accept=".json,.yaml,.yml" onChange={async e=>{const f=e.target.files?.[0];if(f){if(f.size>24000000)return msg("文件过大");setCode(await f.text())}}}/>
 <textarea aria-label="画布蓝图" value={code} onChange={e=>setCode(e.target.value)} placeholder="在这里粘贴 JSON / YAML"/>
 <button onClick={()=>act(()=>create(readBoard(code)))}>导入为新画布</button>
 {p&&(["json","yaml"] as const).map(ext=><button key={ext} onClick={()=>act(()=>{
 const data=blueprint(p),value=ext==="json"?JSON.stringify(data,null,2):stringify(data,{aliasDuplicateObjects:false,lineWidth:0});
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([value]));a.download=p.name+".life."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 })}>导出 {ext.toUpperCase()}</button>)}</>;
 const [ai,setAi]=useState(false);
 const assistant=<><button className="ai-open" onClick={()=>setAi(true)}>{p?"✦ AI":"✦ AI 创作助手"}</button>{ai&&<Assistant original={p} create={create} close={()=>setAi(false)}/>}</>;
 const status=message&&<button role="status" onClick={()=>msg("")}>{message} ×</button>;
 if(!p)return <div className="studio lobby"><main><small>STUDIO　/　创作空间</small><h2>把经历放进画布</h2>{status}
 {ready&&<>{assistant}<div className="boards">{modes.map((m,i)=><button key={m} onClick={()=>create(make(i))} style={{background:skins[seed[i]][3],color:i===4?"white":"#203340"}}><b style={{color:skins[seed[i]][1]}}>{glyphs[i]}</b><strong>{m}</strong>{labels[i]}</button>)}</div>
 <h3>我的作品 · {projects.length}</h3>
 {projects.map(b=><div className="work" key={b.id}><button onClick={()=>enter(b)}>{b.name}　·　{b.mode}　{b.cards.length} 张</button><button onClick={()=>create({...b,name:b.name+" 副本"})}>复制</button><button onClick={()=>{if(confirm("删除作品「"+b.name+"」？"))save(projects.filter(a=>a!==b))}}>删除</button></div>)}
 <details><summary>＋ 导入画布蓝图</summary>{io}</details></>}</main></div>;
 const {cards,style:s,mode}=p,card=cards.find(c=>c.id===selected);
 const change=(patch:Partial<Card>)=>update({cards:cards.map(c=>c===card?{...c,...patch}:c)});
 function style(v:Partial<Style>){update({style:{...s,...v}})}
 function arrange(mode:string,list=cards){
 const next=layout(list,mode);update({mode,cards:next});fit(next);show("");
 }
 function add(c:Card,point?:Point){
 if(cards.length>=500)return msg("每幅画布最多 500 张卡片");
 const anchor=card??cards[cards.length-1];
 const parent=mode==="星系图"?cards[0]:mode==="人生树"?card??cards[0]:anchor;
 const n={...c,parent:parent?.id,...point};
 if(point)update({cards:[...cards,n]});
 else if(mode==="自由画布"){
 n.x=((stage.current?.clientWidth??300)/2-cam.x)/cam.z;n.y=((stage.current?.clientHeight??400)/2-cam.y)/cam.z;
 while(cards.some(a=>Math.abs(a.x-n.x)<60&&Math.abs(a.y-n.y)<60)){n.x+=46;n.y+=46}
 update({cards:[...cards,n]});
 }else arrange(mode,[...cards,n]);
 select(n.id);show("");
 }
 function begin(e:React.PointerEvent,id="",add?:Card){
 if(drag.current||e.button!==0)return;
 e.stopPropagation();if(e.currentTarget.hasPointerCapture(e.pointerId)||e.isTrusted)e.currentTarget.setPointerCapture(e.pointerId);
 drag.current={start:{x:e.clientX,y:e.clientY},id,origin:cards.find(c=>c.id===id)??cam,before:p!,add,moved:false};
 if(id)select(id);
 }
 function motion(e:React.PointerEvent){
 const d=drag.current;if(!d)return;
 const dx=e.clientX-d.start.x,dy=e.clientY-d.start.y;
 if(!d.moved&&Math.hypot(dx,dy)<5)return;
 d.moved=true;
 if(d.add)return hover({x:e.clientX,y:e.clientY});
 if(!d.id)return move({...cam,x:d.origin.x+dx,y:d.origin.y+dy});
 setProjects(projects.map(a=>a===p?{...a,cards:cards.map(c=>c.id===d.id?{...c,x:d.origin.x+dx/cam.z,y:d.origin.y+dy/cam.z}:c)}:a));
 }
 function end(e:React.PointerEvent){
 const d=drag.current;if(!d)return;drag.current=null;hover(null);
 if(d.add){
 if(!d.moved)return add(d.add);
 const r=stage.current!.getBoundingClientRect();
 if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)return;
 const x=(e.clientX-r.left-cam.x)/cam.z,y=(e.clientY-r.top-cam.y)/cam.z;
 const hit=cards.find(c=>c.id===(document.elementsFromPoint(e.clientX,e.clientY).find(el=>el.hasAttribute("data-leaf")) as HTMLElement|undefined)?.dataset.leaf)||cards.find(c=>Math.abs(c.x-x)<85*c.size&&Math.abs(c.y-y)<67*c.size);
 if(hit&&mode==="人生树"){
 const n={...d.add,parent:hit.id};if(cards.length>=500)return;arrange(mode,[...cards,n]);select(n.id);
 }else add(d.add,{x,y});
 }else if(d.id&&d.moved)update({cards},d.before);
 else if(!d.moved){show(d.id?"编辑":"");select(d.id)}
 }
 const edge=(a:Point,b:Point,key:string)=><StudioLine key={key} x={a.x} y={a.y} u={b.x} v={b.y} s={s}/>;
 const prev=(c:Card,i:number)=>mode==="人生树"?cards.find(a=>a.id===c.parent):mode==="星系图"?cards[0]:cards[i-1];
 const index=cards.findIndex(c=>c===card);
 function page(i:number){
 const c=cards[i];if(!c)return;select(c.id);show("");fit([c]);
 }
 const toolbar=["素材","主题","布局","蓝图"];
 return <div className="studio editor" onPointerMove={motion} onPointerUp={end} onPointerCancel={()=>{if(drag.current?.id)update({cards},drag.current.before);drag.current=null;hover(null)}}>
 <header><button onClick={()=>{setActive("");show("");setCode("")}}>‹ 作品</button><input aria-label="作品名" value={p.name} onChange={e=>update({name:e.target.value})} onBlur={()=>{if(!p.name.trim())update({name:mode})}}/><button disabled={!history.length} onClick={()=>{save(projects.map(b=>b===p?history[0]:b));remember(history.slice(1));show("");fit(history[0].cards)}}>撤销</button>{assistant}{status}</header>
 <div className="scene" data-scene ref={stage} style={{backgroundColor:s.bg,backgroundImage:s.name==="星空轨迹"?"radial-gradient(#ffffff40 1px, transparent 1px)":"radial-gradient(#27324a20 1px,transparent 1px)",backgroundPosition:cam.x+"px "+cam.y+"px"}} onPointerDown={e=>begin(e)} onWheel={e=>zoom(e.deltaY<0?1.1:1/1.1)}>
 <div style={{transform:"translate("+cam.x+"px,"+cam.y+"px) scale("+cam.z+")",transformOrigin:"0 0"}}>
 <svg width="1" height="1" style={{overflow:"visible",position:"absolute"}}>
 {mode==="时间轴"?<>
 {edge({x:Math.min(0,...cards.map(c=>c.x))-125,y:0},{x:Math.max(0,...cards.map(c=>c.x))+125,y:0},"axis")}
 {cards.map(c=><g key={c.id}><path stroke={s.a} strokeDasharray="4 4" d={"M"+c.x+" 0 V"+c.y}/><circle cx={c.x} r={s.dot} fill={s.b}/></g>)}
 </>:mode!=="自由画布"&&cards.map((c,i)=>{const a=prev(c,i);return a&&a!==c?edge(a,c,c.id):null})}
 </svg>
 {cards.map((c,i)=><button data-leaf={c.id} key={c.id} className={"leaf "+(mode==="故事册"?"book":"")} style={{left:c.x,top:c.y,transform:"translate(-50%,-50%) scale("+c.size+")",borderColor:selected===c.id?s.a:"transparent",zIndex:selected===c.id?2:1}} onPointerDown={e=>begin(e,c.id)} onKeyDown={e=>{if(e.key==="Enter"){select(c.id);show("编辑")}}}>
 {c.photo&&<img draggable={false} src={c.photo}/>}<small style={{color:s.a}}>{mode==="故事册"?"PAGE "+(i+1):mode==="旅程轴"?"STOP "+(i+1):c.icon}　{c.date}</small><strong>{c.title||"未命名"}</strong>{(c.note||c.fields?.length)?<p>{c.note||c.fields?.map(f=>f.value||f.name).join(" · ")}</p>:null}</button>)}
 </div></div>
 <div className="camera"><button onClick={()=>zoom(.8)}>−</button><button onClick={()=>fit(cards)}>{Math.round(cam.z*100)}% · 全览</button><button onClick={()=>zoom(1.25)}>＋</button>
 {mode==="故事册"&&<><button disabled={index<=0} onClick={()=>page(index-1)}>上一页</button><button disabled={index>=cards.length-1} onClick={()=>page(index+1)}>下一页</button></>}</div>
 <footer><button className="prime" onClick={()=>{add(fresh(""));show("编辑")}}>＋ {mode==="人生树"?"分支":"卡片"}</button>{toolbar.map(t=><button key={t} aria-pressed={t===panel} onClick={()=>{if(t==="蓝图"&&panel!=="蓝图")setCode(JSON.stringify(blueprint(p),null,2));show(panel===t?"":t)}}>{t==="素材"?"素材箱":t}</button>)}</footer>
 {panel&&<aside className={ghost?"faded":""}><header><b>{panel==="素材"?"人生素材箱":panel} · {mode}</b><button onClick={()=>show("")}>完成</button></header>
 {panel==="蓝图"&&<><button onClick={()=>setCode(JSON.stringify(blueprint(p),null,2))}>读取当前蓝图</button>{io}</>}
 {panel==="布局"&&<><p>切换会自动排列，可撤销。时间轴按日期排序，未填写日期的卡片排在最后。</p>{modes.map(m=><button key={m} aria-pressed={mode===m} onClick={()=>arrange(m)}>{m}</button>)}<button onClick={()=>arrange(mode)}>重新排列</button></>}
 {panel==="素材"&&<StudioBox begin={begin} add={add} parent={mode==="人生树"?(card??cards[0])?.title:undefined}/>}
 {panel==="编辑"&&card&&<>
 <button className="prime" onClick={()=>show("素材")}>{mode==="人生树"?"从素材箱添加子节点":"打开人生素材箱"}</button>
 <input aria-label="标题" placeholder="卡片标题" value={card.title} onChange={e=>change({title:e.target.value})}/>
 <input aria-label="图形" value={card.icon} onChange={e=>change({icon:e.target.value})}/>
 <input aria-label="日期" type="date" value={card.date} onChange={e=>change({date:e.target.value})}/>
 <textarea aria-label="正文" placeholder="写下这一刻…" value={card.note} onChange={e=>change({note:e.target.value})}/>
 {card.fields?.map((f,i)=><label key={i}>{f.name}<input aria-label={f.name} value={f.value} onChange={e=>change({fields:card.fields?.map((v,j)=>j===i?{...v,value:e.target.value}:v)})}/></label>)}
 <label>卡片大小<input type="range" min=".5" max="2" step=".05" value={card.size} onChange={e=>change({size:+e.target.value})}/></label>
 <label>添加照片<input type="file" accept="image/*" onChange={async e=>{
 const f=e.target.files?.[0];if(!f)return;
 try{const b=await createImageBitmap(f),canvas=document.createElement("canvas"),k=Math.min(1,1080/Math.max(b.width,b.height));
 canvas.width=Math.max(1,b.width*k);canvas.height=Math.max(1,b.height*k);canvas.getContext("2d")!.drawImage(b,0,0,canvas.width,canvas.height);b.close();
 const photo=canvas.toDataURL("image/jpeg",.82);const latest=current.current.find(v=>v.id===active);if(latest){remember(h=>[latest,...h].slice(0,30));save(current.current.map(b=>b!==latest?b:{...b,cards:b.cards.map(c=>c.id===card.id?{...c,photo}:c)}))}
 }catch{msg("图片读取失败")}}}/></label>
 {card.photo&&<button onClick={()=>change({photo:undefined})}>移除照片</button>}
 {mode==="人生树"&&<button className="prime" onClick={()=>{add(fresh("新分支"));show("编辑")}}>添加子节点</button>}
 {mode==="时间轴"&&<button onClick={()=>arrange(mode)}>按日期重排</button>}
 <button onClick={()=>{const {title,icon,note,photo,date,size}=card;add({...fresh(title,icon),fields:card.fields,note,photo,date,size},{x:card.x+60,y:card.y+80})}}>复制</button>
 <button onClick={()=>{update({cards:cards.filter(c=>c!==card).map(c=>c.parent===card.id?{...c,parent:card.parent}:c)});select("");show("")}}>删除卡片</button></>}
 {panel==="主题"&&<>
 <div className="tray">{skins.map(([name,a,b],i)=><button key={name} aria-pressed={s.name===name} onClick={()=>style(skin(i))}><i style={{display:"block",height:6,borderRadius:6,background:"linear-gradient(90deg,"+a+","+b+")"}}/>{name}</button>)}</div>
 <label>形状<select value={s.shape} onChange={e=>style({shape:e.target.value})}>{["直线","曲线","折线"].map(a=><option key={a}>{a}</option>)}</select></label>
 <label>纹理<select value={s.texture} onChange={e=>style({texture:e.target.value})}>{skins.map((_,i)=><option key={i}>{skin(i).texture}</option>)}</select></label>
 {(["a","b","bg"] as const).map((k,i)=><label key={k}>{["起色","终色","背景"][i]}<input type="color" value={s[k]} onChange={e=>style({[k]:e.target.value})}/></label>)}
 {(["width","dot","glow"] as const).map((k,i)=><label key={k}>{["粗细","节点","发光"][i]}<input type="range" min={k==="width"?1:0} max={24} value={s[k]} onChange={e=>style({[k]:+e.target.value})}/>{s[k]}</label>)}
 <button onClick={()=>act(()=>{localStorage.setItem("lw.axis.style",JSON.stringify(s));msg("已应用到横向主时间线")})}>应用到横向主线（保持直线）</button><button onClick={()=>{localStorage.removeItem("lw.axis.style");msg("已恢复默认线条")}}>恢复主线默认</button><Link to="/timeline">查看时间线 ↗</Link>
 </>}
 </aside>}
 {ghost&&<span style={{position:"fixed",left:ghost.x,top:ghost.y,zIndex:99,pointerEvents:"none",fontSize:28}}>{drag.current?.add?.icon}</span>}
 </div>;
}
