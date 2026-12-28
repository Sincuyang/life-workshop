export type Person = {
  id: string
  name: string
  avatar?: string
  kind?: string
  details?: ReadonlyArray<{label:string; value:string}>
}
export type Layer = {id:string; name:string; members:readonly string[]; color?:string}
export type Relationship = {id:string; from:string; to:string; label:string; color?:string; dash?:boolean; arrow?:boolean}
export type MoveSnapshot = {
  move:Move
  before:readonly Layer[]
  after:readonly Layer[]
  previousCenter?:string
  center?:string
}
export type NetworkValue = {
  rings: readonly Layer[]
  groups: readonly Layer[]
  center?: string
  affinity: Readonly<Record<string,number>>
  edges: readonly Relationship[]
  snapshots?:readonly MoveSnapshot[]
}
export type Move = {personId:string; from?:string; to:string; date:string; note:string}
export function initialNetwork():NetworkValue {
  return {
    rings:["核心圈","亲密圈","好友圈"].map((name,i)=>({id:"r"+i,name,members:[]})),
    groups:[], affinity:{}, edges:[]
  }
}

export function assign(layers:readonly Layer[], id:string, target:string, multiple:boolean) {
  if (!layers.some(l=>l.id===target)) return layers
  return layers.map(l=>{
    const has=l.members.includes(id)
    if (l.id===target && !has) return {...l,members:[...l.members,id]}
    if (has && (multiple ? l.id===target : l.id!==target))
      return {...l,members:l.members.filter(m=>m!==id)}
    return l
  })
}

// Only memberships move. A group can be dissolved without deleting its people.
export function dissolve(layers:readonly Layer[], id:string, destination?:string) {
  const removed=layers.find(l=>l.id===id)
  if (!removed || (destination && !layers.some(l=>l.id===destination && l!==removed))) return layers
  return layers.filter(l=>l!==removed).map(l=>l.id===destination
    ? {...l,members:Array.from(new Set([...l.members,...removed.members]))}:l)
}

export type Point={id:string;x:number;y:number}
export function radialLayout(rings:readonly Layer[],center?:string, gap=0) {
  let radius=0
  const placed=new Set(center?[center]:[])
  const points:Point[]=center?[{id:center,x:0,y:0}]:[]
  const bands=rings.map((ring,index)=>{
    const ids=ring.members.filter(id=>{
      if (placed.has(id)) return false
      placed.add(id)
      return true
    })
    const single=!index && !center && ids.length===1
    // Reserve a full avatar and caption between tracks, including the closing chord.
    const chord=ids.length>1 ? 66/Math.sin(Math.PI/ids.length) : 0
    const track=single ? 0 : Math.max(radius+67+(index?Math.max(0,gap):0), chord, center?132:0)
    ids.forEach((id,i)=>{
      const angle=2*Math.PI*i/ids.length-Math.PI/2
      points.push({id,x:track*Math.cos(angle),y:track*Math.sin(angle)})
    })
    radius=Math.max(118,track+67)
    return {id:ring.id,radius}
  })
  return {points,bands,radius}
}

// Move a member to the nearest angular slot without disturbing the fixed center.
export function placeMember(layer:Layer,id:string,angle:number,center?:string):Layer {
  const ids=layer.members.filter(m=>m!==center)
  if (!ids.includes(id) || ids.length<2 || !Number.isFinite(angle)) return layer
  const turns=(angle+Math.PI/2)/(2*Math.PI)
  const slot=Math.round((turns-Math.floor(turns))*ids.length)%ids.length
  ids.splice(ids.indexOf(id),1)
  ids.splice(slot,0,id)
  let index=0
  return {...layer,members:layer.members.map(m=>m===center?m:ids[index++])}
}

export function reorder(layers:readonly Layer[],source:string,target:string) {
  const from=layers.findIndex(l=>l.id===source)
  const to=layers.findIndex(l=>l.id===target)
  if (from<0 || to<0 || from===to) return layers
  const next=layers.slice()
  next.splice(to,0,...next.splice(from,1))
  return next
}

// A person ID is meaningful only inside the supplied work and scope.
export function validColor(value:unknown):value is string{
  return typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value)
}
export function validSnapshot(item:MoveSnapshot){
  const optionalId=(id:unknown)=>id===undefined||typeof id==="string"
  const validLayers=(list:readonly Layer[])=>Array.isArray(list)&&list.length>0&&list.every(l=>
    l&&typeof l.id==="string"&&typeof l.name==="string"&&Array.isArray(l.members)&&
    l.members.every((m:unknown)=>typeof m==="string")&&(l.color===undefined||validColor(l.color)))
  return !!item?.move&&validLayers(item.before)&&validLayers(item.after)&&
    optionalId(item.previousCenter)&&optionalId(item.center)&&optionalId(item.move.from)&&
    [item.move.personId,item.move.to,item.move.date,item.move.note].every(n=>typeof n==="string")
}
export function referenceIssues(people:readonly Person[], value:NetworkValue){
  const known=new Set(people.map(p=>p.id))
  const warnings:string[]=[]
  const errors:string[]=[]
  if(value.snapshots!==undefined&&(!Array.isArray(value.snapshots)||!value.snapshots.every(validSnapshot)))
    errors.push("变化快照格式异常")
  if([...value.rings,...value.groups,...value.edges].some(item=>item.color!==undefined&&!validColor(item.color))||
    value.edges.some(e=>[e.dash,e.arrow].some(f=>f!==undefined&&typeof f!=="boolean")))
    errors.push("颜色或线型格式异常")
  if(known.size!==people.length || known.has(""))errors.push("人物编号重复或缺失")
  if(!value.rings.length)errors.push("缺少核心圈")
  const assigned=new Set<string>()
  for(const layers of [value.rings,value.groups]){
    const layerIds=new Set<string>()
    for(const layer of layers){
      if(!layer.id||layerIds.has(layer.id))errors.push("圈层或群落编号重复或缺失")
      layerIds.add(layer.id)
      if(new Set(layer.members).size!==layer.members.length)errors.push(layer.name+" 有重复成员")
      const count=layer.members.filter(id=>!known.has(id)).length
      if(count)warnings.push(layer.name+" 有 "+count+" 个失效人物引用")
      if(layers===value.rings){
        for(const id of layer.members){
          if(assigned.has(id))errors.push("同一人物被重复分配到多个圈层")
          assigned.add(id)
        }
      }
    }
  }
  if(value.center && (!known.has(value.center)||!value.rings[0]?.members.includes(value.center)))
    warnings.push("中心人物失效或不在核心圈")
  const missing=value.edges.filter(e=>!known.has(e.from)||!known.has(e.to)).length
  if(missing)warnings.push(missing+" 条关系缺少人物")
  const orphan=Object.keys(value.affinity).filter(id=>!known.has(id)).length
  if(orphan)warnings.push(orphan+" 个亲密度值缺少人物")
  return {warnings,errors:Array.from(new Set(errors))}
}

// A connection can be followed either way. An arrow describes the relationship,
// not a restriction on which person the viewer may start from.
export function connection(known:ReadonlySet<string>,edges:readonly Relationship[],start:string,end:string){
  if(!known.has(start)||!known.has(end))return null
  const adjacency=new Map<string,{to:string;edge:Relationship}[]>()
  function add(from:string,to:string,edge:Relationship){
    const list=adjacency.get(from)??[]
    list.push({to,edge})
    adjacency.set(from,list)
  }
  for(const e of edges){
    if(!known.has(e.from)||!known.has(e.to))continue
    add(e.from,e.to,e)
    add(e.to,e.from,e)
  }
  const queue=[start]
  const seen=new Set(queue)
  const parent=new Map<string,{id:string;edge:Relationship}>()
  for(let i=0;i<queue.length;i++){
    const id=queue[i]
    if(id===end)break
    for(const next of adjacency.get(id)??[]){
      if(seen.has(next.to))continue
      seen.add(next.to)
      queue.push(next.to)
      parent.set(next.to,{id,edge:next.edge})
    }
  }
  if(!seen.has(end))return null
  const steps:{to:string;edge:Relationship}[]=[]
  for(let id=end;id!==start;){
    const prev=parent.get(id)!
    steps.push({to:id,edge:prev.edge})
    id=prev.id
  }
  return steps.reverse()
}

export function compareGroups(left:Layer,right:Layer,known:ReadonlySet<string>){
  const a=new Set(left.members.filter(id=>known.has(id)))
  const b=new Set(right.members.filter(id=>known.has(id)))
  return {
    leftOnly:[...a].filter(id=>!b.has(id)),
    shared:[...a].filter(id=>b.has(id)),
    rightOnly:[...b].filter(id=>!a.has(id))
  }
}

// Only change explicitly toggled IDs. Keep unknown references and simultaneous additions.
export function applyMembership(group:Layer,changes:ReadonlyMap<string,boolean>,known:ReadonlySet<string>){
  const members=new Set(group.members)
  for(const [id,include] of changes){
    if(!known.has(id))continue
    if(include)members.add(id)
    else members.delete(id)
  }
  return {...group,members:Array.from(members)}
}

// Route each unordered pair together, including relationships entered in reverse.
export function routeEdges(edges:readonly Relationship[],points:readonly Point[],scale:number,limit=Infinity){
  const byId=new Map(points.map(p=>[p.id,p]))
  const pairs=new Map<string,Relationship[]>()
  for(const edge of edges){
    if(edge.from===edge.to||!byId.has(edge.from)||!byId.has(edge.to))continue
    const key=JSON.stringify([edge.from,edge.to].sort())
    const pair=pairs.get(key)??[]
    pair.push(edge)
    pairs.set(key,pair)
  }
  const labels:{x:number;y:number;half:number}[]=[]
  const inset=Math.min(57,32+9/scale)
  return Array.from(pairs.values()).flatMap(pair=>pair.map((edge,i)=>{
    const a=byId.get(edge.from)!,b=byId.get(edge.to)!
    const dx=b.x-a.x,dy=b.y-a.y
    const distance=Math.hypot(dx,dy)||1
    const midX=(a.x+b.x)/2,midY=(a.y+b.y)/2
    const direction=edge.from<edge.to?1:-1
    const bend=(i-(pair.length-1)/2)*Math.min(90,46/scale)*direction
    const cx=midX-bend*dy/distance,cy=midY+bend*dx/distance
    const angle=Math.atan2(b.y-cy,b.x-cx)
    const start=Math.atan2(cy-a.y,cx-a.x)
    const x=b.x-inset*Math.cos(angle),y=b.y-inset*Math.sin(angle)
    const path="M"+(a.x+inset*Math.cos(start))+" "+(a.y+inset*Math.sin(start))+" Q"+cx+" "+cy+" "+x+" "+y
    const text=Array.from(edge.label)
    const caption=text.length>7?text.slice(0,6).join("")+"…":edge.label
    const half=(Math.min(7,text.length)*6+7)/scale
    const anchorX=(midX+cx)/2,anchorY=(midY+cy)/2
    let label=null
    if(caption.trim()&&scale>=.3){
      // Short connections may need a callout on either side of the curve.
      for(const offset of [0,20,-20,32,-32,46,-46]){
        const lx=anchorX-offset*dy/distance/scale,ly=anchorY+offset*dx/distance/scale
        if(Math.abs(lx)+half>limit||Math.abs(ly)+11/scale>limit)continue
        if(points.some(p=>Math.abs(p.x-lx)<half+44&&Math.abs(p.y-ly)<inset+10/scale))continue
        if(labels.some(p=>Math.abs(p.x-lx)<half+p.half+3/scale&&Math.abs(p.y-ly)<24/scale))continue
        labels.push({x:lx,y:ly,half})
        label={x:lx,y:ly,half,caption,anchorX,anchorY}
        break
      }
    }
    return {edge,path,x,y,angle,label}
  }))
}
