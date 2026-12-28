import {useEffect,useId, useState, useRef, useLayoutEffect} from "react"
import {routeEdges,compareGroups,applyMembership,connection,referenceIssues,assign,dissolve,placeMember,reorder,radialLayout,type NetworkValue,type Layer,type Move,type Person} from "./layout"
import "./network.css"

export type NetworkProps={
  scope:"real"|"fiction"
  people:readonly Person[]
  value:NetworkValue
  onChange:(next:NetworkValue,history?:Move)=>void
  onOpenPerson:(id:string)=>void
  onCanvas?:()=>void
  onAddPerson?:()=>void
}

const colors=["#ba603b","#238274","#526eb2","#8a5997","#966e21"]
function color(layer:Layer,i:number){return layer.color??colors[i%colors.length]}
function today(){
  const d=new Date()
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export default function Network(props:NetworkProps){
  const {errors,warnings}=referenceIssues(props.people,props.value)
  if(errors.length)return <section className="rn" role="alert">关系数据需要修复，已暂停编辑。{errors.join("、")}</section>
  return <Workspace key={props.scope} {...props} warnings={warnings}/>
}

function Diagram({list,center,focus}:{list:readonly Layer[];center?:string;focus:string}){
  const {points,bands,radius}=radialLayout(list,center)
  const r=radius+12
  return <svg aria-hidden="true" viewBox={[-r,-r,2*r,2*r].join(" ")}>
    {bands.map((b,i)=><circle key={b.id} r={b.radius} stroke={color(list[i],i)} strokeWidth="3" fill={color(list[i],i)} fillOpacity=".08"/>).reverse()}
    {points.map(p=><circle key={p.id} cx={p.x} cy={p.y} r={p.id===focus?38:18} fill={p.id===focus?"#e25b24":"currentColor"}/>)}
  </svg>
}

function MembershipEditor({group,people,close,save}:{
  group:Layer;people:readonly Person[];close:()=>void;save:(next:Layer)=>void
}){
  const [query,search]=useState("")
  const [changes,change]=useState(new Map<string,boolean>())
  const original=new Set(group.members)
  const known=new Set(people.map(p=>p.id))
  const included=(id:string)=>changes.get(id)??original.has(id)
  const results=people.filter(p=>(p.name+" "+(p.kind??"")).toLowerCase().includes(query.trim().toLowerCase()))
  function toggle(ids:string[],add:boolean){
    const next=new Map(changes)
    for(const id of ids){
      if(original.has(id)===add)next.delete(id)
      else next.set(id,add)
    }
    change(next)
  }
  const count=people.filter(p=>included(p.id)).length
  const additions=[...changes.values()].filter(Boolean).length
  return <dialog className="rn-members" ref={d=>{if(d&&!d.open)d.showModal()}} onCancel={close}>
    <b>{group.name} · 编辑成员</b>
    <small>仅调整这个群落的成员。移除后仍保留人物档案和其他群落关系。</small>
    <input aria-label="搜索群落成员" placeholder="按姓名或身份查找" value={query} onChange={e=>search(e.target.value)}/>
    <div className="rn-item">
      <button type="button" disabled={!results.length} onClick={()=>toggle(results.map(p=>p.id),true)}>全选结果 · {results.length}</button>
      <button type="button" disabled={!results.length} onClick={()=>toggle(results.map(p=>p.id),false)}>取消勾选结果</button>
    </div>
    <div className="rn-options">
      {results.map(p=><label key={p.id}>
        <input type="checkbox" checked={included(p.id)} onChange={e=>toggle([p.id],e.target.checked)}/>
        <span>{p.name}</span><small>{p.kind||"未分类"}</small>
      </label>)}
      {!results.length&&<small>未找到匹配的人物</small>}
    </div>
    <small role="status">已选 {count} 人 · 新增 {additions} 人 · 移除 {changes.size-additions} 人</small>
    <div className="rn-item"><button type="button" onClick={close}>取消</button>
      <button type="button" className="rn-add" disabled={!changes.size} onClick={()=>save(applyMembership(group,changes,known))}>保存成员</button>
    </div>
  </dialog>
}

function Workspace({people,value:v,onChange,onOpenPerson,onCanvas,onAddPerson,scope,warnings}:NetworkProps&{warnings:string[]}){
  const labelsId=useId()
  const [wide,expand]=useState(false)
  const [nearby,focus]=useState(false)
  const [gap,space]=useState(0)
  const [editingGroup,editMembers]=useState<string>()
  const [comparison,compare]=useState<[string,string]>()
  const [collapsed,fold]=useState<Record<string,boolean>>({})
  const changes=v.snapshots??[]
  const [frame,seek]=useState<number>()
  const [running,play]=useState(false)
  useEffect(()=>{
    if(!running||frame===undefined)return
    if(frame>=changes.length-1){play(false);return}
    const timer=window.setTimeout(()=>seek(frame+1),2200)
    return ()=>window.clearTimeout(timer)
  },[frame,running,changes.length])
  function jump(index?:number){play(false);seek(index)}
  const snapshot=frame===undefined?undefined:changes[frame]
  const [mode,setMode]=useState<"rings"|"groups">("rings")
  const [selected,setSelected]=useState("")
  const [target,trace]=useState("")
  const [filter,narrow]=useState("")
  function select(id:string){
    if(id!==selected)trace("")
    if(!id)focus(false)
    setSelected(id)
  }
  const [search,find]=useState("")
  const [scale,zoom]=useState<number>()
  const [fit,setFit]=useState(1)
  const [move,stage]=useState<Move>()
  const [edit,manage]=useState<Layer>()
  const [link,connect]=useState<false|true|string>(false)
  const [removing,confirmRemoval]=useState(false)
  const [captions,toggleCaptions]=useState(true)
  const editing=typeof link==="string"?v.edges.find(e=>e.id===link):undefined
  const initialStyle=editing
  const [preview,previewStyle]=useState<{color:string;dash:boolean;arrow:boolean}>()
  function openLink(id:true|string){
    previewStyle(undefined)
    confirmRemoval(false)
    connect(id)
  }
  const [lines,show]=useState<"选中"|"全部"|"隐藏">("选中")
  const viewport=useRef<HTMLDivElement>(null)
  const persons=new Map(people.map(p=>[p.id,p]))
  const person=persons.get(selected)
  const circle=mode==="rings"
  const layers=v[mode]
  const group=v.groups.find(l=>l.id===editingGroup)
  const left=v.groups.find(l=>l.id===comparison?.[0])??v.groups[0]
  const right=v.groups.find(l=>l.id===comparison?.[1]&&l!==left)??v.groups.find(l=>l!==left)
  const overlap=left&&right?compareGroups(left,right,new Set(persons.keys())):null
  const groupCounts=new Map<string,number>()
  if(!circle)for(const g of v.groups)for(const id of g.members)groupCounts.set(id,(groupCounts.get(id)??0)+1)
  const rings=v.rings.map(r=>({...r,members:r.members.filter(id=>persons.has(id))}))
  const {points,bands,radius}=radialLayout(rings,rings[0].members.includes(v.center??"")?v.center:undefined,gap)
  const side=2*radius+36
  const factor=scale??fit
  const pos=new Map(points.map(p=>[p.id,p]))
  const current=v.rings.find(r=>r.members.includes(selected))
  const route=target?connection(new Set(persons.keys()),v.edges,selected,target):null
  const highlighted=new Set(route?.map(step=>step.edge.id))
  const contacts=new Set(route?.map(step=>step.to))
  const shared=v.groups.filter(g=>g.members.includes(selected)&&g.members.includes(target))
  const filterLayer=layers.find(l=>"layer:"+l.id===filter)
  const included=new Set(filterLayer?.members??layers.flatMap(l=>l.members))
  const neighbors=new Set(v.edges.flatMap(e=>e.from===selected?[e.to]:e.to===selected?[e.from]:[]))
  const matches=people.filter(p=>(filter==="none"?!included.has(p.id):!filterLayer||included.has(p.id))&&(p.name+" "+(p.kind??"")).toLowerCase().includes(search.trim().toLowerCase()))
  const matched=new Set(matches.map(p=>p.id))
  const activeFilter=!!(filterLayer||search.trim()||filter==="none")
  const muted=(id:string)=>activeFilter&&!matched.has(id)||
    !!person&&id!==selected&&(route?!contacts.has(id):nearby&&!neighbors.has(id))
  const assigned=new Set(layers.flatMap(l=>l.members))
  const total=people.filter(p=>assigned.has(p.id)).length
  const validEdges=v.edges.filter(e=>persons.has(e.from)&&persons.has(e.to))
  const visibleEdges=lines==="隐藏"?[]:lines==="全部"?validEdges:validEdges.filter(edge=>
    route?highlighted.has(edge.id):selected===edge.from||selected===edge.to)
  const paths=routeEdges(visibleEdges,points,factor,side/2)
  const score=Object.prototype.hasOwnProperty.call(v.affinity,selected)?v.affinity[selected]:undefined
  function recenter(){
    const el=viewport.current
    if(el){el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;el.scrollTop=(el.scrollHeight-el.clientHeight)/2}
  }
  useLayoutEffect(recenter,[side,factor,mode])
  useLayoutEffect(()=>{
    if(!viewport.current)return
    const observer=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect
      if(width&&height)setFit(Math.min(1,width/side,height/side))
      recenter()
    })
    observer.observe(viewport.current)
    return ()=>observer.disconnect()
  },[side,mode])
  function locate(){
    if(!person)return
    const point=pos.get(person.id)
    if(!point)return
    const z=Math.max(1,factor)
    zoom(z)
    requestAnimationFrame(()=>{
      const el=viewport.current
      if(!el)return
      el.scrollLeft=(point.x+side/2)*z-el.clientWidth/2
      el.scrollTop=(point.y+side/2)*z-el.clientHeight/2
    })
  }
  function update(list:readonly Layer[]){onChange({...v,[mode]:list})}
  function drop(id:string,target:string){
    if(!persons.has(id))return
    select(id)
    if(!circle){update(assign(layers,id,target,true));return}
    const from=v.rings.find(r=>r.members.includes(id))?.id
    if(from!==target)stage({personId:id,from,to:target,date:today(),note:""})
  }
  function accept(record:boolean){
    if(!move)return
    const center=v.center===move.personId && move.to!==v.rings[0].id?undefined:v.center
    const after=assign(v.rings,move.personId,move.to,false)
    const next={...v,center,rings:after}
    if(record)next.snapshots=[...changes,{move,before:v.rings,after,previousCenter:v.center,center}]
    onChange(next,record?move:undefined)
    stage(undefined)
  }
  function bind(id:string){
    return {onDragOver:(e:React.DragEvent)=>e.preventDefault(),onDrop:(e:React.DragEvent)=>{
      e.preventDefault()
      const group=e.dataTransfer.getData("application/x-lw-group")
      if(group && !circle){update(reorder(layers,group,id));return}
      const member=e.dataTransfer.getData("application/x-lw-person")
      const ring=layers.find(l=>l.id===id)
      if(!ring || !persons.has(member))return
      if(!circle && ring.members.includes(member))return
      if(circle && ring.members.includes(member) && e.currentTarget instanceof SVGCircleElement){
        const box=e.currentTarget.getBoundingClientRect()
        const angle=Math.atan2(e.clientY-box.top-box.height/2,e.clientX-box.left-box.width/2)
        update(layers.map(l=>l===ring?placeMember(l,member,angle,v.center):l))
        select(member)
        return
      }
      drop(member,id)
    }}
  }
  function tile(p:Person,compact=false){
    const i=v.rings.findIndex(l=>l.members.includes(p.id))
    const tone=i<0?"#687572":color(v.rings[i],i)
    const rgb=parseInt(tone.slice(1),16)
    const light=((rgb>>16)*299+((rgb>>8)&255)*587+(rgb&255)*114)>151000
    return <button type="button" key={p.id} data-muted={!compact&&muted(p.id)} data-contact={contacts.has(p.id)} className={compact?"rn-row":"rn-person"} aria-pressed={p.id===selected}
      onClick={()=>select(p.id)} title={p.name} draggable onDragStart={e=>e.dataTransfer.setData("application/x-lw-person",p.id)}>
      <span className="rn-face" style={{background:tone,color:light?"#172521":"white"}}>{Array.from(p.name)[0]}
        {p.avatar&&<img key={p.avatar} draggable={false} alt="" src={p.avatar} onError={e=>e.currentTarget.hidden=true}/>}</span>
      <span>{p.name}{compact&&<small>{p.kind||"未分类"}</small>}</span>
      {compact&&v.center===p.id&&<small>中心</small>}
    </button>
  }
  const categories=layers.map((l,i)=><div className="rn-item" key={l.id} {...bind(l.id)}>
    <button type="button" disabled={!person} onClick={()=>drop(selected,l.id)} aria-pressed={l.members.includes(selected)}>
      <i style={{background:color(l,i)}}/>{l.name} · {l.members.length}{l.members.includes(selected)?" ✓":""}</button>
    <button type="button" aria-label={"管理"+l.name} onClick={()=>manage(l)}>•••</button>
  </div>)
  const add=<button type="button" className="rn-add" onClick={()=>manage({id:"",name:"",members:[]})}>＋ 添加{circle?"圈层":"群落"}</button>
  return <section className="rn" data-wide={wide} aria-label="关系网络">
    <header>
      <strong><svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="11" stroke="currentColor" fill="none" strokeWidth="1.6"/>
        <circle cx="14" cy="14" r="5" fill="currentColor"/>
        <circle cx="22" cy="6" r="3.5" fill="#da895d"/><circle cx="4" cy="19" r="3" fill="currentColor"/>
      </svg>关系网络</strong>
      <button type="button" disabled={!changes.length} onClick={()=>seek(changes.length-1)}>变化回看 · {changes.length}</button><small>{scope==="real"?"真实人生":"虚构创作"}</small>
      <nav>{onCanvas&&<button type="button" onClick={onCanvas}>自由画布</button>}
      <button type="button" aria-pressed={circle} onClick={()=>{setMode("rings");narrow("")}}>关系圈层</button>
      <button type="button" aria-pressed={!circle} onClick={()=>{setMode("groups");narrow("")}}>关系群落</button></nav>
      <button type="button" className="rn-wide" aria-pressed={wide} onClick={()=>expand(!wide)}>{wide?"退出大图":"大图浏览"}</button>
      {onAddPerson&&<button className="rn-new" type="button" onClick={onAddPerson}>＋ 添加人物</button>}
    </header>
    {warnings.length>0&&<details className="rn-warning"><summary>有 {warnings.length} 项引用需要检查</summary>
      {warnings.map((warning,i)=><div key={i}>{warning}</div>)}</details>}
    <div className="rn-body">
      <aside><b>人物库 · {activeFilter?matches.length+" / ":""}{people.length}</b>
        <input aria-label="搜索人物" placeholder="搜索姓名或身份" value={search} onChange={e=>find(e.target.value)}/>
        <select aria-label="筛选人物" value={filterLayer||filter==="none"?filter:""} onChange={e=>narrow(e.target.value)}>
          <option value="">全部人物</option><option value="none">{circle?"未分配圈层":"未加入群落"}</option>
          {layers.map(l=><option key={l.id} value={"layer:"+l.id}>{l.name}</option>)}
        </select>
        <div className="rn-list">{matches.map(p=>tile(p,true))}{!matches.length&&<small>暂无匹配人物</small>}</div>
        {activeFilter&&<button type="button" onClick={()=>{narrow("");find("")}}>清除筛选</button>}
        <b>{circle?"圈层":"群落"}管理</b><small>选中人物后点击名称，或拖入人物</small>
        {categories}{add}
      </aside>
      {circle?<div className="rn-stage">
        <div className="rn-tools">
          <label>环距 <input type="range" min="0" max="100" step="5" value={gap} onChange={e=>space(+e.target.value)}/></label>
          <select aria-label="人物连线" value={lines} onChange={e=>show(e.target.value as typeof lines)}>
            {["选中","全部","隐藏"].map(t=><option key={t} value={t}>{t}连线</option>)}</select>
          <button type="button" aria-label="显示关系名称" aria-pressed={captions} onClick={()=>toggleCaptions(!captions)}>名称</button>
          <button type="button" aria-label="缩小" onClick={()=>zoom(Math.max(.2,factor-.1))}>−</button>
          <button type="button" onClick={()=>{zoom(1);recenter()}}>{Math.round(factor*100)}%</button>
          <button type="button" aria-label="放大" onClick={()=>zoom(Math.min(2,factor+.1))}>＋</button>
          <button type="button" onClick={()=>{zoom(undefined);recenter()}}>全览</button>
        </div>
        <div className="rn-scroll" ref={viewport}>
          <div style={{width:side*factor,height:side*factor,margin:"auto",overflow:"hidden",flexShrink:0}}>
            <div className="rn-map" style={{position:"relative",width:side*factor,height:side*factor,
              "--rn-size":Math.min(68,43*factor+13,74*factor)+"px",
              "--rn-text":Math.max(10,Math.min(16,9+factor*6))+"px",
              "--rn-slot":Math.min(106,100*factor)+"px"} as React.CSSProperties}>
              <svg width={side*factor} height={side*factor} viewBox={[-side/2,-side/2,side,side].join(" ")}>
                {bands.map(({radius:r,id},i)=><circle key={id} aria-label={rings[i].name} {...bind(id)} r={r}
                  stroke={color(rings[i],i)} strokeOpacity=".55" strokeWidth={1/factor} fill={color(rings[i],i)} fillOpacity={filterLayer?.id===id?".19":".075"}/>).reverse()}
                {paths.map(({edge,path,x,y,angle})=>{
                  const style=edge
                  const active=highlighted.has(edge.id)
                  return <g key={edge.id} className="rn-edge" style={{color:style?.color}}>
                    <path d={path} fill="none" stroke="currentColor" opacity={active?1:.78} strokeWidth={active?3:1.8}
                      vectorEffect="non-scaling-stroke" strokeDasharray={style?.dash===false?undefined:"5 4"}/>
                    {style?.arrow&&<path className="rn-arrow" transform={"translate("+x+" "+y+") rotate("+angle*180/Math.PI+") scale("+Math.min(1.25,1/factor)+")"} d="M0 0 L-12 -5 L-12 5Z" fill="currentColor"/>}
                  </g>
                })}
                {captions&&paths.map(({edge,label})=>label&&<g key={edge.id} className="rn-caption"
                  transform={"translate("+label.x+" "+label.y+") scale("+1/factor+")"}>
                  <line x2={(label.anchorX-label.x)*factor} y2={(label.anchorY-label.y)*factor} stroke="currentColor" opacity=".55"/>
                  <rect x={-label.half*factor} width={label.half*2*factor} y="-10" height="20" rx="10"/>
                  <text textAnchor="middle" y="4">{label.caption}</text>
                </g>)}
              </svg>
              {points.map(p=><div key={p.id} className="rn-pin" data-muted={muted(p.id)} data-center={p.id===v.center} style={{left:(side/2+p.x)*factor,top:(side/2+p.y)*factor}}>{tile(persons.get(p.id)!)}</div>)}
              {!points.length&&<div className="rn-pin" style={{pointerEvents:"none"}}>拖入核心圈</div>}
            </div>
          </div>
        </div>
        <div className="rn-legend" aria-label="圈层图例">
          {rings.map((ring,i)=><button type="button" key={ring.id} aria-pressed={filterLayer?.id===ring.id}
            onClick={()=>{find("");narrow(filterLayer?.id===ring.id?"":"layer:"+ring.id)}}>
            <i style={{background:color(ring,i)}}/>{ring.name} {ring.members.length}
          </button>)}
        </div>
        <small>中心 · {persons.get(v.center??"")?.name||"多人核心圈"}　 /　未分配 {people.length-points.length} 人{wide&&person?"　 /　"+person.name:""}</small>
      </div>:<div className="rn-groups">
        <div className="rn-groupbar">
          <div><b>我的群落</b><small>{layers.length} 个群落 · {total} 位成员 · {people.filter(p=>(groupCounts.get(p.id)??0)>1).length} 人跨群落</small></div>
          {layers.length>0&&<button type="button" onClick={()=>{
            const collapse=layers.some(l=>!collapsed[l.id])
            fold(Object.fromEntries(layers.map(l=>[l.id,collapse])))
          }}>{layers.some(l=>!collapsed[l.id])?"全部折叠":"全部展开"}</button>}
          {add}
        </div>
        {layers.map((l,i)=><article key={l.id} {...bind(l.id)} style={{"--rn-group":color(l,i)} as React.CSSProperties} data-picked={l.members.includes(selected)}>
          <header className="rn-group-title">
          <button className="rn-handle" type="button" draggable onDragStart={e=>e.dataTransfer.setData("application/x-lw-group",l.id)}
            aria-expanded={!collapsed[l.id]} title="拖动标题排序，点击折叠或展开" onClick={()=>fold({...collapsed,[l.id]:!collapsed[l.id]})}>
            {collapsed[l.id]?"▸":"▾"} {l.name} · {l.members.length}</button>
          <button type="button" aria-label={"编辑"+l.name+"成员"} onClick={()=>editMembers(l.id)}>编辑成员</button>
          </header>
          {!collapsed[l.id]&&<><div className="rn-cluster">{l.members.map(id=>persons.get(id)).map(p=>p&&tile(p))}</div>
          {!l.members.length&&<small>拖入人物或点击编辑成员</small>}</>}
          <small className="rn-shared-count">{l.members.filter(id=>persons.has(id)&&(groupCounts.get(id)??0)>1).length} 人同时加入其他群落</small>
        </article>)}
        {!layers.length&&<small>创建第一个群落，把同学、家人或伙伴放在一起。</small>}
        {left&&right&&overlap&&<section className="rn-overlap" aria-label="群落交集">
          <div className="rn-choose">
            <b>群落交集</b>
            <select aria-label="第一个群落" value={left.id} onChange={e=>compare([e.target.value,e.target.value===right.id?left.id:right.id])}>
              {layers.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <span>与</span>
            <select aria-label="第二个群落" value={right.id} onChange={e=>compare([e.target.value===left.id?right.id:left.id,e.target.value])}>
              {layers.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
          <div className="rn-partitions">
            {[overlap.leftOnly,overlap.shared,overlap.rightOnly].map((ids,i)=><section key={i}>
              <b>{i===1?"共同成员":"仅"+(i===0?left.name:right.name)} · {ids.length}</b>
              <div>{ids.map(id=><button type="button" key={id} title={persons.get(id)?.kind} aria-pressed={selected===id}
                onClick={()=>{select(id);narrow("");find("")}}>{persons.get(id)?.name}</button>)}
              {!ids.length&&<small>暂无成员</small>}</div>
            </section>)}
          </div>
        </section>}
      </div>}
      <aside>{person?<>
        <div className="rn-item"><b>人物详情</b><button type="button" onClick={()=>select("")}>返回概览</button></div>
        {tile(person)}<b>{person.kind||"人物档案"}</b>
        <small>{current?.name||"未分配圈层"} · {v.groups.filter(g=>g.members.includes(selected)).map(g=>g.name).join(" / ")||"暂无群落"}</small>
        {person.details?.length?<dl>{person.details.map((d,i)=><div key={i}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}</dl>:null}
        {circle&&<div className="rn-item"><button type="button" disabled={!pos.has(selected)} onClick={locate}>定位人物</button><button type="button" aria-pressed={nearby} onClick={()=>{trace("");focus(!nearby)}}>仅看关联</button></div>}
        <button type="button" onClick={()=>onOpenPerson(selected)}>查看完整档案</button>
        <button type="button" onClick={()=>v.center===selected?onChange({...v,center:undefined}):
          onChange({...v,center:selected,rings:assign(v.rings,selected,v.rings[0].id,false)})}>{v.center===selected?"取消中心人物":"移入核心圈并设为中心"}</button>
        {circle&&current&&selected!==v.center&&current.members.filter(id=>id!==v.center).length>1&&
          <button type="button" onClick={()=>{
            const others=current.members.filter(id=>id!==v.center)
            const angle=(others.indexOf(selected)+1)*2*Math.PI/others.length-Math.PI/2
            update(layers.map(l=>l===current?placeMember(l,selected,angle,v.center):l))
          }}>沿圈顺移一位</button>}
        <label>亲密度　{score??"未设定"}<input type="range" min="0" max="100" value={score??0}
          onChange={e=>onChange({...v,affinity:{...v.affinity,[selected]:Number(e.target.value)}})}/></label>
        <label>查找两人之间的联系
          <select aria-label="查询对象" value={target} onChange={e=>trace(e.target.value)}>
            <option value="">选择另一位人物</option>
            {people.filter(p=>p.id!==selected).map(p=><option key={p.id} value={p.id}>{p.name} · {p.kind||"未分类"}</option>)}
          </select>
        </label>
        {target&&<div className="rn-route" aria-live="polite">
          {route?<><b>{person.name}</b>{route.map(step=><div key={step.edge.id}>
            <small>{step.edge.label}</small>{persons.get(step.to)?.name}
          </div>)}</>:<small>未找到已记录的关系路径</small>}
          <small>共同群落 · {shared.map(g=>g.name).join("、")||"暂无"}</small>
        </div>}
        <b>人物关系</b>
        {v.edges.filter(e=>[e.from,e.to].includes(selected)).map(e=>{
          const other=e.from===selected?e.to:e.from
          return <div className="rn-item" key={e.id}><button type="button" disabled={!persons.has(other)} onClick={()=>select(other)}>{persons.get(other)?.name||"引用失效"} · {e.label}</button>
          <button type="button" aria-label={"编辑关系 "+e.label} onClick={()=>openLink(e.id)}>编辑</button></div>
        })}
        <button type="button" disabled={people.length<2} onClick={()=>openLink(true)}>＋ 建立关系</button>
      </>:<>
        <b>网络概览</b>
        <div className="rn-summary">
          <div><strong>{total}</strong><small>{circle?"已入圈":"已入群"}</small></div>
          <div><strong>{validEdges.length}</strong><small>人物关系</small></div>
        </div>
        <b>{circle?"圈层":"群落"}分布</b>
        <small>点选分组，在图中突出显示成员</small>
        {layers.map((l,i)=>{
          const count=l.members.filter(id=>persons.has(id)).length
          return <button key={l.id} type="button" className="rn-meter" aria-pressed={filterLayer?.id===l.id}
            onClick={()=>{find("");narrow(filterLayer?.id===l.id?"":"layer:"+l.id)}}>
            <span>{l.name}<small>{count} 人</small></span>
            <span><span style={{width:100*count/Math.max(1,people.length)+"%",background:color(l,i)}}/></span>
          </button>
        })}
        {total<people.length&&<button type="button" onClick={()=>{find("");narrow("none")}}>查看未分配人物 · {people.length-total}</button>}
        <b>最近添加的关系</b>
        {validEdges.slice(-4).reverse().map(e=><button key={e.id} className="rn-pair" type="button" onClick={()=>{select(e.from);trace(e.to);narrow("");find("")}}>
          {persons.get(e.from)?.name}<small>{e.label}</small>{persons.get(e.to)?.name}
        </button>)}
        <small>点选头像查看人物档案，或选择一条关系查看两人之间的联系。</small>
      </>}</aside>
    </div>
    {group&&<MembershipEditor key={group.id} group={group} people={people} close={()=>editMembers(undefined)}
      save={next=>{onChange({...v,groups:v.groups.map(g=>g.id===next.id?next:g)});editMembers(undefined)}}/>}
    {snapshot&&frame!==undefined&&<dialog className="rn-review" ref={d=>{if(d&&!d.open)d.showModal()}} onCancel={()=>jump()}>
      <small>按记录顺序回看　{frame+1} / {changes.length}</small>
      <b>{snapshot.move.date}　{persons.get(snapshot.move.personId)?.name??"引用失效"} · {snapshot.before.find(l=>l.id===snapshot.move.from)?.name??"未分配"} → {snapshot.after.find(l=>l.id===snapshot.move.to)?.name}</b>
      {snapshot.move.note&&<span>{snapshot.move.note}</span>}
      <div className="rn-compare">{[snapshot.before,snapshot.after].map((list,i)=><div key={i}>
        <b>{i?"移动后":"移动前"}</b>
        <Diagram list={list} center={i?snapshot.center:snapshot.previousCenter} focus={snapshot.move.personId}/>
        {list.map(l=><div key={l.id}><small>{l.name}</small>
          {l.members.length?l.members.map(id=><span key={id} data-current={id===snapshot.move.personId}>{persons.get(id)?.name??"引用失效"}</span>):"—"}
        </div>)}
      </div>)}</div>
      <input aria-label="选择记录" type="range" min={0} max={changes.length-1} disabled={changes.length<2} value={frame} onChange={e=>jump(+e.target.value)}/>
      <div className="rn-item"><button type="button" disabled={!frame} onClick={()=>jump(frame-1)}>上一条</button>
      <button type="button" disabled={frame===changes.length-1} onClick={()=>jump(frame+1)}>下一条</button>
      <button type="button" disabled={changes.length<2} onClick={()=>{
        if(frame===changes.length-1)seek(0)
        play(!running)
      }}>{running?"暂停":"播放"}</button>
      <button type="button" onClick={()=>jump()}>返回当前</button></div>
    </dialog>}
    {(move||edit||link)&&<dialog ref={d=>{if(d&&!d.open)d.showModal()}} onCancel={()=>{stage(undefined);manage(undefined);connect(false)}}>
      {move&&<><b>{persons.get(move.personId)?.name} → {rings.find(r=>r.id===move.to)?.name}</b>
        {move.personId===v.center&&<small>移出核心圈将取消中心人物</small>}
        <input type="date" aria-label="变化日期" value={move.date} onChange={e=>stage({...move,date:e.target.value})}/>
        <input placeholder="变化原因（可选）" value={move.note} onChange={e=>stage({...move,note:e.target.value})}/>
        <button type="button" onClick={()=>accept(false)}>仅移动</button>
        <button type="button" disabled={!move.date} onClick={()=>accept(true)}>移动并记录</button></>}
      {edit&&<form onSubmit={e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        const name=String(data.get("name")).trim()
        if(!name)return
        const list=layers.filter(l=>l.id!==edit.id)
        const id=edit.id||crypto.randomUUID()
        list.splice(Number(data.get("at")),0,{...edit,id,name,color:String(data.get("color"))})
        update(list);manage(undefined)
      }}>
        <b>{edit.id?"管理":"新增"}{circle?"圈层":"群落"}</b>
        <input name="name" aria-label="名称" required pattern=".*\S.*" maxLength={30} defaultValue={edit.name} placeholder="输入名称"/>
        <label>标识颜色<input type="color" name="color" defaultValue={color(edit,edit.id?layers.indexOf(edit):layers.length)}/></label>
        <label>排列位置<select name="at" disabled={circle&&edit===layers[0]} defaultValue={edit.id?layers.indexOf(edit):layers.length}>
          {Array.from({length:layers.length+(edit.id?0:1)},(_,i)=><option disabled={circle&&!i&&edit!==layers[0]} key={i} value={i}>第 {i+1} {circle?"层":"位"}</option>)}</select></label>
        <button>保存</button>
        {edit.id&&(!circle||edit!==layers[0])&&<>
          <label>移除后<select name="dest">{!circle&&<option value="">仅解散群落</option>}
            {layers.filter(l=>l.id!==edit.id).map(l=><option key={l.id} value={l.id}>迁移到 {l.name}</option>)}</select></label>
          <button type="button" onClick={e=>{
            const dest=String(new FormData(e.currentTarget.form!).get("dest"))
            update(dissolve(layers,edit.id,dest));manage(undefined)
          }}>移除{circle?"圈层":"群落"}</button></>}
      </form>}
      {link&&<form className="rn-link" onChange={e=>{
        const data=new FormData(e.currentTarget)
        previewStyle({color:String(data.get("color")),dash:data.has("dash"),arrow:data.has("arrow")})
      }} onSubmit={e=>{
        e.preventDefault()
        if(removing||(!editing&&link!==true))return
        const data=new FormData(e.currentTarget)
        const label=String(data.get("label")).trim()
        if(!label)return
        const id=editing?.id??crypto.randomUUID()
        const from=editing?.from??selected
        const to=editing?.to??String(data.get("to"))
        if(!persons.has(from)||!persons.has(to)||from===to)return
        const next={...editing,id,label,from:data.has("reverse")?to:from,to:data.has("reverse")?from:to,
          color:String(data.get("color")),dash:data.has("dash"),arrow:data.has("arrow")}
        onChange({...v,edges:editing?v.edges.map(edge=>edge.id===id?next:edge):[...v.edges,next]})
        connect(false)
      }}>
        <b>{editing?"编辑人物关系":"与"+person?.name+"建立关系"}</b>
        {editing?<div className="rn-endpoints">{persons.get(editing.from)?.name??"引用失效"} · {editing.label} · {persons.get(editing.to)?.name??"引用失效"}</div>:
          <select name="to" aria-label="关联人物">{people.filter(p=>p.id!==selected).map(p=><option key={p.id} value={p.id}>{p.name} · {p.kind}</option>)}</select>}
        <input name="label" required pattern=".*\S.*" defaultValue={editing?.label} list={labelsId} placeholder="关系名称"/>
        <datalist id={labelsId}>{["家人","朋友","同学","同事","师生","伙伴"].map(n=><option value={n} key={n}/>)}</datalist>
        <div className="rn-sample" style={{color:preview?.color??initialStyle?.color??"#338c7d"}}>
          <span style={{borderTopStyle:(preview?.dash??initialStyle?.dash??!!editing)?"dashed":"solid"}}/>
          {(preview?.arrow??initialStyle?.arrow)&&<i/>}
        </div>
        <label>连线颜色<input type="color" name="color" defaultValue={initialStyle?.color??"#338c7d"}/></label>
        <div className="rn-item">
          <label><input name="dash" type="checkbox" defaultChecked={initialStyle?.dash??!!editing}/> 虚线</label>
          <label><input name="arrow" type="checkbox" defaultChecked={initialStyle?.arrow}/> 箭头</label>
          <label><input name="reverse" type="checkbox"/> 调换两端</label>
        </div>
        <small>调换两端会改变人物的先后顺序和箭头方向。</small>
        {!removing?<><button className="rn-add" disabled={!!editing&&(!persons.has(editing.from)||!persons.has(editing.to))}>{editing?"保存关系":"建立关系"}</button>
          {editing&&<button type="button" onClick={()=>confirmRemoval(true)}>移除连线</button>}</>:
          <div className="rn-removal">
            <b>确认移除这条关系？</b><small>两个人的档案、圈层与群落都会保留。</small>
            <div className="rn-item"><button type="button" onClick={()=>confirmRemoval(false)}>保留关系</button>
              <button type="button" onClick={()=>{
                onChange({...v,edges:v.edges.filter(edge=>edge.id!==link)})
                connect(false)
              }}>确认移除</button></div>
          </div>}
      </form>}
      <button type="button" onClick={()=>{manage(undefined);stage(undefined);connect(false)}}>取消</button>
    </dialog>}
  </section>
}
