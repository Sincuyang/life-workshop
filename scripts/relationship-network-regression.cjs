const assert=require("node:assert/strict")
const ts=require("typescript")
const fs=require("node:fs")
const path=require("node:path")
const source=fs.readFileSync(path.join(__dirname,"../src/features/relationshipNetwork/layout.ts"),"utf8")
const api={}
new Function("exports",ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(api)
const {initialNetwork,assign,dissolve,radialLayout}=api
const {rings}=initialNetwork()
const first=assign(assign(rings,"a","r0",false),"b","r0",false)
assert.deepEqual(first[0].members,["a","b"])
assert.deepEqual(rings[0].members,[])
assert.deepEqual(assign(first,"a","r1",false).map(l=>l.members),[["b"],["a"],[]])
const both=assign(first,"a","r1",true)
assert.deepEqual(both.map(l=>l.members),[["a","b"],["a"],[]])
assert.deepEqual(assign(both,"a","r1",true),first)
assert.deepEqual(dissolve(both,"r1","r0")[0].members,["a","b"])
assert.equal(dissolve(both,"r1","bad"),both)
assert.equal(assign(first,"a","bad",false),first)
for(const count of [0,1,2,4,5,18,100]){
  const members=Array.from({length:count},(_,i)=>String(i))
  for(const center of [undefined,"0"]){
    const {points,bands}=radialLayout([{...first[0],members},{...first[1],members:["x","y"]}],center)
    assert.equal(points.length,new Set([...members,"x","y",...(center?[center]:[])]).size)
    if(center)assert.deepEqual(points[0],{id:center,x:0,y:0})
    assert.ok(bands[0].radius<bands[1].radius)
    points.forEach((a,i)=>points.slice(i+1).forEach(b=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>130)))
  }
}
const ordered={id:"c",name:"核心圈",members:["a","center","b","c","d"]}
assert.deepEqual(api.placeMember(ordered,"d",-Math.PI/2,"center").members,["d","center","a","b","c"])
assert.deepEqual(api.placeMember(ordered,"a",Math.PI,"center").members,["b","center","c","d","a"])
assert.equal(api.placeMember(ordered,"center",0,"center"),ordered)
assert.equal(api.placeMember(ordered,"missing",0),ordered)
assert.equal(api.placeMember(ordered,"a",NaN),ordered)
assert.deepEqual(api.reorder(first,"r0","r2").map(l=>l.id),["r1","r2","r0"])
assert.equal(api.reorder(first,"r4","r2"),first)
assert.equal(radialLayout(first,undefined,25).radius,radialLayout(first).radius+50)
assert.deepEqual(first[0].members,["a","b"])
const groupA={id:"one",name:"one",members:["a","b","missing"]}
const groupB={id:"two",name:"two",members:["b","c","missing"]}
const members=new Set(["a","b","c"])
assert.deepEqual(api.compareGroups(groupA,groupB,members),{leftOnly:["a"],shared:["b"],rightOnly:["c"]})
const changed=api.applyMembership(groupA,new Map([["a",false],["c",true],["missing",false]]),members)
assert.deepEqual(changed.members,["b","missing","c"])
assert.deepEqual(groupA.members,["a","b","missing"])
const makeEdge=(from,to)=>({id:from+to,from,to,label:"认识"})
const endpoints=[{id:"a",x:-140,y:0},{id:"b",x:140,y:0}]
const parallel=api.routeEdges([makeEdge("a","b"),makeEdge("b","a"),makeEdge("a","missing")],endpoints,1)
assert.equal(parallel.length,2)
assert.ok(parallel[0].label.y*parallel[1].label.y<0)
assert.equal(api.routeEdges([makeEdge("a","b")],endpoints,.15)[0].label,null)
assert.equal(api.routeEdges([makeEdge("a","a")],endpoints,1).length,0)
const known=new Set(["a","b","c","d","e"])
const edges=[makeEdge("a","b"),makeEdge("c","b"),makeEdge("d","c"),makeEdge("d","b")]
assert.deepEqual(api.connection(known,edges,"a","d").map(step=>step.to),["b","d"])
assert.deepEqual(api.connection(known,edges,"d","a").map(step=>step.to),["b","a"])
assert.equal(api.connection(known,edges,"a","e"),null)
assert.equal(api.connection(new Set(["a","c"]),edges,"a","c"),null)
const valid={...initialNetwork(),rings:first,center:"b",edges:[edges[0]],affinity:{a:0}}
const people=[{id:"a",name:"同名"},{id:"b",name:"同名"}]
assert.deepEqual(api.referenceIssues(people,valid),{warnings:[],errors:[]})
const snapshot={move:{personId:"a",from:"r0",to:"r1",date:"2026-01-12",note:"变动"},before:first,after:api.assign(first,"a","r1",false)}
const styled={...valid,edges:[{...edges[0],color:"#478fdf",dash:true,arrow:false}],snapshots:[snapshot]}
assert.deepEqual(api.referenceIssues(people,JSON.parse(JSON.stringify(styled))),{warnings:[],errors:[]})
assert.ok(api.referenceIssues(people,{...valid,snapshots:[null]}).errors.length)
assert.ok(api.referenceIssues(people,{...valid,snapshots:[{...snapshot,before:null}]}).errors.length)
assert.ok(api.referenceIssues(people,{...valid,edges:[{...edges[0],color:"url(other)"}]}).errors.length)
assert.ok(api.referenceIssues(people,{...valid,edges:[{...edges[0],dash:"false"}]}).errors.length)
assert.equal(api.referenceIssues([],valid).warnings.length,4)
assert.ok(api.referenceIssues([people[0],people[0]],valid).errors.length)
assert.ok(api.referenceIssues(people,{...valid,rings:both}).errors.length)
assert.ok(api.referenceIssues(people,{...valid,rings:[]}).errors.length)
console.log("K93 layout, membership, migration and center checks passed")

// Isolated in-memory fixture. No app store, production routes, or user records.
async function preview(){
  const {createServer}=await import("vite")
  const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1"><title>关系网络 · 独立预览</title>
  <body style="margin:0;font:14px system-ui"><div id="demo"></div>
  <script type="module">
  import React,{createElement as h,useState} from "react"
  import {createRoot} from "react-dom/client"
  import Network from "/src/features/relationshipNetwork/Network.tsx"
  import {initialNetwork} from "/src/features/relationshipNetwork/layout.ts"
  const layer=(id,name,members)=>({id,name,members})
  function Profile({person,history,save,close}){
    const [photos,album]=useState(person.photos??[])
    const [avatar,choose]=useState(person.avatar)
    const [warning,warn]=useState("")
    const temporary=React.useRef(new Set())
    React.useEffect(()=>()=>{
      for(const url of temporary.current)URL.revokeObjectURL(url)
    },[])
    function pick(e){
      const files=Array.from(e.target.files)
      e.target.value=""
      if(files.length+photos.length>12||files.some(f=>!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>8*1024*1024)){
        warn("每人最多 12 张，单张不超过 8 MB，仅支持 PNG、JPEG 和 WebP。")
        return
      }
      warn("")
      const urls=files.map(f=>URL.createObjectURL(f))
      urls.forEach(url=>temporary.current.add(url))
      album([...photos,...urls])
    }
    const [fields,edit]=useState(person.details??["生日","认识地点","兴趣爱好","纪念日"].map(label=>({label,value:""})))
    const update=(i,key,value)=>edit(fields.map((field,j)=>j===i?{...field,[key]:value}:field))
    return h("div",{className:"rn"},h("dialog",{className:"rn-profile",ref:d=>{if(d&&!d.open)d.showModal()},onCancel:close},
      h("b",null,"人物档案 · "+person.name),
      h("small",null,"仅修改当前示例，刷新后清空。私人备注不在侧栏显示。"),
      h("form",{onSubmit:e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        if(!data.get("name").trim())return
        for(const url of person.photos??[])if(!photos.includes(url))URL.revokeObjectURL(url)
        photos.forEach(url=>temporary.current.delete(url))
        save({...person,avatar,photos,name:data.get("name").trim(),kind:data.get("kind").trim(),note:data.get("note"),
          details:fields.filter(f=>f.label.trim()&&f.value.trim())})
      }},
        h("label",null,"姓名",h("input",{name:"name",required:true,defaultValue:person.name})),
        h("label",null,"身份",h("input",{name:"kind",defaultValue:person.kind})),
        ...fields.map((f,i)=>h("div",{key:"field-"+i,className:"rn-item"},
          ...["label","value"].map((key,j)=>h("input",{key,value:f[key],placeholder:j?"内容":"属性名",
            required:!j&&!!f.value.trim(),"aria-label":(j?"属性值":"字段名")+(i+1),onChange:e=>update(i,key,e.target.value)})),
          h("button",{type:"button","aria-label":"删除字段"+(i+1),onClick:()=>edit(fields.filter((_,j)=>j!==i))},"×"))),
        h("button",{type:"button",onClick:()=>edit([...fields,{label:"",value:""}])},"＋ 自定义属性"),
        h("label",null,"本次预览相册 · "+photos.length+"/12",h("input",{type:"file",multiple:true,accept:"image/png,image/jpeg,image/webp",onChange:pick})),
        warning&&h("small",{role:"alert"},warning),
        h("div",{className:"rn-album"},...photos.map((url,i)=>h("div",{key:url},
          h("img",{alt:"照片 "+(i+1),src:url}),
          h("button",{type:"button","aria-pressed":avatar===url,onClick:()=>choose(avatar===url?undefined:url)},avatar===url?"取消头像":"设为头像"),
          h("button",{type:"button",onClick:()=>{if(avatar===url)choose(undefined);album(photos.filter(p=>p!==url))}},"移除")))),
        h("label",null,"私人备注",h("textarea",{name:"note",defaultValue:person.note})),
        h("b",null,"关系记录"),
        ...history.filter(e=>e.personId===person.id).map((e,i)=>h("div",{key:i},e.date+" "+e.note)),
        h("button",null,"保存示例档案"),h("button",{type:"button",onClick:close},"取消"))))
  }
  function Demo({scope}){
    const [version,remount]=useState(0)
    const [profile,open]=useState(null)
    const fictional=scope==="fiction"
    const [people,setPeople]=useState(()=>(fictional?["云岚","南星","暮白"]:["林夏","陈一","苏禾","小雨","周宁","宋青","知遥","方可","小雨"]).map((name,i)=>({
      name,id:scope+i,kind:(fictional?["旅人","医师","船长"]:["家人","朋友","同学","同事"])[i% (fictional?3:4)]
    })))
    const [value,set]=useState(()=>{
      const ids=people.map(p=>p.id)
      return {...initialNetwork(),
        rings:[layer("r0","核心圈",ids.slice(0,3)),layer("r1","亲密圈",ids.slice(3,6)),layer("r2","好友圈",ids.slice(6,8))],
        groups:[layer("a",fictional?"同行者":"摄影小组",ids.slice(0,4)),layer("b",fictional?"故乡":"读书会",ids.slice(1,6))],
        edges:[{id:"edge",from:ids[0],to:ids[1],label:fictional?"同行":"好友"},{id:"bridge",from:ids[1],to:ids[2],label:"同学"}]}
    })
    const [history,record]=useState([])
    return h(React.Fragment,null,h(Network,{key:version,scope,people,value,
      onChange:(next,event)=>{set(next);if(event)record([...history,event])},
      onOpenPerson:id=>open(people.find(p=>p.id===id)),
      onAddPerson:()=>{const name=prompt("示例人物姓名")?.trim();if(name)setPeople([...people,{id:crypto.randomUUID(),name}])}
    }),profile&&h(Profile,{person:profile,history,close:()=>open(null),save:p=>{setPeople(people.map(old=>old.id===p.id?p:old));open(null)}}),h("div",{style:{padding:"8px 16px"}},"本次记录 "+history.length+" 条"),
      location.hash==="#roundtrip"&&h("button",{"data-roundtrip":scope,onClick:()=>{
        set(JSON.parse(JSON.stringify(value)))
        remount(version+1)
      }},"测试重新载入"))
  }
  function Preview(){
    const [scope,choose]=useState("real")
    return h(React.Fragment,null,h("div",{style:{padding:"8px 16px",background:"#e8efe9",color:"#234338"}},
      h("select",{"aria-label":"示例作品",value:scope,onChange:e=>choose(e.target.value)},h("option",{value:"real"},"真实人生示例"),h("option",{value:"fiction"},"虚构创作示例")),
      "　独立预览 · 刷新后重置，仅使用示例资料"),
      ...["real","fiction"].map(s=>h("div",{key:s,hidden:s!==scope},h(Demo,{scope:s}))))
  }
  createRoot(document.getElementById("demo")).render(h(Preview))
  </script></body></html>`
  // The fixture must not share the application's Vite dependency cache or reload
  // mid-interaction when a parallel build or another worktree changes.
  const server=await createServer({
    configFile:false,
    cacheDir:path.join(require("node:os").tmpdir(),"lw-k93-vite"),
    optimizeDeps:{entries:[],include:["react","react-dom/client","react/jsx-runtime","react/jsx-dev-runtime"]},
    esbuild:{jsx:"automatic"},server:{host:"127.0.0.1",port:5234,strictPort:true,open:false,hmr:false,watch:null},
    plugins:[{name:"network-fixture",configureServer(vite){
      vite.middlewares.use(async(req,res,next)=>{
        if(req.url!=="/")return next()
        try{
          res.setHeader("Content-Type","text/html; charset=utf-8")
          res.end(await vite.transformIndexHtml("/",page))
        }catch(error){next(error)}
      })
    }}]})
  await server.listen()
  server.printUrls()
}
if(process.argv.includes("--preview"))preview().catch(e=>{console.error(e);process.exitCode=1})

// Run against the isolated fixture started with --preview, never a live user profile.
async function browserCheck(){
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"K93-edge-"))
  const executable=process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
  const edge=require("node:child_process").spawn(executable,[
    "--headless=new","--disable-gpu","--no-first-run","--no-proxy-server",
    "--user-data-dir="+dir,"--remote-debugging-pipe","about:blank"
  ],{windowsHide:true,stdio:["ignore","ignore","ignore","pipe","pipe"]})
  let id=0,buffer="",sessionId
  const pending=new Map()
  edge.stdio[4].setEncoding("utf8").on("data",chunk=>{
    const parts=(buffer+chunk).split("\0")
    buffer=parts.pop()
    for(const part of parts){
      const msg=JSON.parse(part)
      if(!pending.has(msg.id))continue
      const {resolve,reject}=pending.get(msg.id)
      pending.delete(msg.id)
      if(msg.error)reject(Error(msg.error.message))
      else resolve(msg.result)
    }
  })
  function send(method,params={}){
    return new Promise((resolve,reject)=>{
      pending.set(++id,{resolve,reject})
      edge.stdio[3].write(JSON.stringify({id,method,params,sessionId})+"\0")
    })
  }
  const timeout=setTimeout(()=>edge.kill(),30000)
  edge.on("exit",()=>{for(const {reject} of pending.values())reject(Error("Edge exited"))})
  const evaluate=async fn=>{
    const result=await send("Runtime.evaluate",{expression:"("+fn.toString()+")()",returnByValue:true,awaitPromise:true})
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description || result.result?.description || result.exceptionDetails.text)
    return result.result.value
  }
  try{
    const {targetId}=await send("Target.createTarget",{url:"about:blank"})
    sessionId=(await send("Target.attachToTarget",{targetId,flatten:true})).sessionId
    await send("Emulation.setDeviceMetricsOverride",{width:1366,height:900,deviceScaleFactor:1,mobile:false})
    await send("Page.navigate",{url:"http://127.0.0.1:5234/#roundtrip"})
    for(let i=0;i<80;i++){
      await new Promise(resolve=>setTimeout(resolve,100))
      if(await evaluate(()=>document.title==="关系网络 · 独立预览"&&!!document.querySelector(".rn-pin")))break
    }
    assert.equal(await evaluate(()=>document.title),"关系网络 · 独立预览")
    await evaluate(exerciseFixture)
    await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true})
    await new Promise(resolve=>setTimeout(resolve,350))
    assert.equal(await evaluate(()=>{
      const view=document.querySelector(".rn-scroll")
      const labels=Array.from(view.querySelectorAll(".rn-person span:last-child"))
      const rects=labels.map(l=>l.getBoundingClientRect())
      const readable=labels.every(l=>parseFloat(getComputedStyle(l).fontSize)>=10)
      const separate=rects.every((r,i)=>rects.slice(i+1).every(s=>s.left>=r.right||s.right<=r.left||s.bottom<=r.top||s.top>=r.bottom))
      return readable && separate && document.documentElement.scrollWidth<=innerWidth && view.clientWidth>=300 && view.scrollWidth<=view.clientWidth+1
    }),true)
    assert.equal(await evaluate(async()=>{
      const root=document.querySelector(".rn")
      root.querySelectorAll("nav button")[1].click()
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const cards=[...root.querySelectorAll(".rn-groups article")]
      const comparison=root.querySelector(".rn-overlap")
      comparison.scrollIntoView({block:"nearest"})
      const panel=root.querySelector(".rn-groups")
      return cards.length===2 && panel.scrollWidth<=panel.clientWidth+1 && cards.every((card,i)=>{
        const bounds=card.getBoundingClientRect()
        const next=(cards[i+1]||comparison).getBoundingClientRect()
        const faces=[...card.querySelectorAll(".rn-face")]
        return faces.length>0 && bounds.bottom<=next.top && faces.every(face=>{
          const r=face.getBoundingClientRect()
          return r.top>=bounds.top && r.bottom<=bounds.bottom && r.left>=bounds.left && r.right<=bounds.right
        })
      })
    }),true,"mobile group cards contain avatars and end above comparison")
    console.log("K93 desktop interactions and simulated mobile ring and group layout passed")
  }finally{
    clearTimeout(timeout)
    await send("Browser.close").catch(()=>edge.kill())
  }
}

async function exerciseFixture(){
  let root=document.querySelector(".rn")
  const q=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s))
  const wait=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  const click=async name=>{
    all("button").find(e=>e.textContent.includes(name)).click()
    await wait()
  }
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  async function drag(source,target){
    const dataTransfer=new DataTransfer()
    const box=target.getBoundingClientRect()
    const opts={bubbles:true,cancelable:true,dataTransfer,clientX:box.right-5,clientY:box.top+box.height/2}
    source.dispatchEvent(new DragEvent("dragstart",opts))
    target.dispatchEvent(new DragEvent("dragover",opts))
    target.dispatchEvent(new DragEvent("drop",opts))
    await wait()
  }
  async function fill(input,value){
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,value)
    input.dispatchEvent(new Event("input",{bubbles:true}))
    await wait()
  }
  check(all(".rn-pin").length===8,"initial positions")
  const change=async(field,value)=>{
    field.value=value
    field.dispatchEvent(new Event("change",{bubbles:true}))
    await wait()
  }
  check(q(".rn-summary").innerText.includes("8"),"overview totals")
  q(".rn-legend button").click()
  await wait()
  check(all(".rn-row").length===3 && all(".rn-pin[data-muted=true]").length===5,"ring spotlight")
  await click("清除筛选")
  await click("大图浏览")
  check(getComputedStyle(q("aside")).display==="none","wide mode")
  await click("退出大图")
  q(".rn-pair").click()
  await wait()
  check(q(".rn-route").innerText.includes("同学"),"relationship shortcut")
  await click("返回概览")
  all(".rn-row")[6].click()
  await wait()
  await click("定位人物")
  await wait()
  const locateBox=q(".rn-pin [aria-pressed=true]").getBoundingClientRect()
  const viewport=q(".rn-scroll").getBoundingClientRect()
  check(locateBox.top>=viewport.top-1&&locateBox.bottom<=viewport.bottom+1,"locate outer member")
  await click("全览")
  await click("返回概览")
  const filter=q("[aria-label=筛选人物]")
  await change(filter,"none")
  check(all(".rn-row").length===1,"unassigned filter")
  await change(filter,"")
  q(".rn-row").click()
  await wait()
  await change(q("[aria-label=查询对象]"),"real2")
  check(q(".rn-route").innerText.includes("陈一")&&q(".rn-route").innerText.includes("摄影小组"),"relationship path")
  await change(q("[aria-label=查询对象]"),"real8")
  check(q(".rn-route").innerText.includes("未找到"),"unconnected people")
  await change(q("[aria-label=查询对象]"),"")
  await drag(q(".rn-row"),q("circle[aria-label=核心圈]"))
  check(q(".rn-pin").innerText.includes("陈一"),"rearrange angular slots")
  await fill(q("aside input[type=range]"),"82")
  await click("设为中心")
  check(q(".rn-stage small").textContent.includes("林夏"),"center")
  await click("取消中心")
  await click("好友圈")
  await click("移动并记录")
  await click("亲密圈")
  await click("移动并记录")
  await click("变化回看")
  await click("播放")
  check(all(".rn-review svg").length===2&&q(".rn-review").innerText.includes("1 / 2"),"play beginning")
  await new Promise(resolve=>setTimeout(resolve,2450))
  check(q(".rn-review").innerText.includes("2 / 2"),"play end")
  check(all(".rn-compare [data-current=true]").length===2,"move snapshots")
  await click("返回当前")
  await click("查看完整档案")
  const profile=document.querySelector(".rn-profile")
  await fill(profile.querySelector("[aria-label=属性值1]"),"示例")
  const canvas=document.createElement("canvas")
  const blob=await new Promise(resolve=>canvas.toBlob(resolve))
  const files=new DataTransfer()
  files.items.add(new File([blob],"sample.png",{type:"image/png"}))
  const picker=profile.querySelector("input[type=file]")
  picker.files=files.files
  picker.dispatchEvent(new Event("change",{bubbles:true}))
  await wait()
  profile.querySelector(".rn-album button").click()
  await wait()
  profile.querySelector("textarea").value="私人测试"
  profile.querySelector("form").requestSubmit()
  await wait()
  check(q(".rn-row img")?.src.startsWith("blob:"),"local avatar")
  check(root.innerText.includes("示例")&&!root.innerText.includes("私人测试"),"private note in panel")
  await click("添加圈层")
  q("input[name=name]").value="新圈"
  q("input[name=color]").value="#116699"
  await click("保存")
  check(q("circle[aria-label=新圈]").getAttribute("stroke")==="#116699","custom color")
  await click("＋ 建立关系")
  q("select[name=to]").value="real2"
  q("input[name=label]").value="师生"
  q("input[name=arrow]").click()
  q("form").requestSubmit()
  await wait()
  check(q(".rn-arrow"),"directional edge")
  check(q(".rn-caption"),"visible label")
  q("[aria-label=显示关系名称]").click()
  await wait()
  check(!q(".rn-caption"),"labels hidden")
  q("[aria-label=显示关系名称]").click()
  await wait()
  await click("＋ 建立关系")
  q("select[name=to]").value="real2"
  q("input[name=label]").value="同事"
  q(".rn-link").requestSubmit()
  await wait()
  const curves=all(".rn-edge path:first-child").map(p=>p.getAttribute("d"))
  check(curves.length===3&&new Set(curves).size===3,"distinct parallel edges")
  q("[aria-label='编辑关系 同事']").click()
  await wait()
  q("input[name=label]").value="伙伴"
  q("input[name=reverse]").click()
  q("input[name=dash]").click()
  await click("保存关系")
  check(all(".rn-edge").length===3,"edit preserves count")
  q("[aria-label='编辑关系 伙伴']").click()
  await wait()
  check(q(".rn-endpoints").innerText.startsWith("苏禾")&&q("input[name=dash]").checked,"reversed endpoint and style")
  await click("移除连线")
  await click("保留关系")
  check(all(".rn-edge").length===3,"cancel removal")
  await click("移除连线")
  await click("确认移除")
  check(all(".rn-edge").length===2&&all(".rn-row").length===9,"remove relationship only")
  await click("关系群落")
  check(all(".rn-partitions section button").length===6,"distinct group members")
  const common=()=>all(".rn-partitions section:nth-child(2) button")
  check(common().length===3,"shared count")
  await change(q("[aria-label=第一个群落]"),"b")
  check(q("[aria-label=第二个群落]").value==="a","swap comparison")
  await click("全部折叠")
  check(!q(".rn-cluster"),"collapse groups")
  await click("全部展开")
  const openMembers=async()=>{
    q("[aria-label=编辑摄影小组成员]").click()
    await wait()
    await fill(q("[aria-label=搜索群落成员]"),"小雨")
    check(all(".rn-options input").length===2,"same names remain distinct")
    await click("全选结果")
  }
  await openMembers()
  all(".rn-members button").find(b=>b.textContent==="取消").click()
  await wait()
  check(q(".rn-handle").innerText.includes("4"),"cancel without membership change")
  await openMembers()
  await click("保存成员")
  check(q(".rn-handle").innerText.includes("5")&&common().length===3,"targeted membership change")
  q("[aria-label=编辑摄影小组成员]").click()
  await wait()
  all(".rn-options input")[8].click()
  await wait()
  await click("保存成员")
  check(q(".rn-handle").innerText.includes("4"),"remove one duplicate name by id")
  q(".rn-handle").click()
  await wait()
  check(q(".rn-handle").getAttribute("aria-expanded")==="false","fold")
  q(".rn-handle").click()
  await wait()
  await drag(q(".rn-row"),q("article"))
  check(q(".rn-handle").innerText.includes("4"),"idempotent group drop")
  await drag(q(".rn-handle"),all("article")[1])
  check(q(".rn-handle").innerText.includes("读书会"),"group order")
  await click("读书会")
  check(all("article[data-picked=true]").length===2,"multi group")
  await click("关系圈层")
  const sw=document.querySelector("select")
  sw.value="fiction"
  sw.dispatchEvent(new Event("change",{bubbles:true}))
  await wait()
  check(!document.body.innerText.includes("林夏")&&document.body.innerText.includes("云岚"),"scope")
  sw.value="real"
  sw.dispatchEvent(new Event("change",{bubbles:true}))
  await wait()
  check(q("aside input[type=range]").value==="82","independent affinity")
  document.querySelector("[data-roundtrip=real]").click()
  await wait()
  const previous=root
  root=document.querySelector(".rn")
  check(previous!==root,"roundtrip must create a new network component")
  check(q("circle[aria-label=新圈]").getAttribute("stroke")==="#116699","ring color roundtrip")
  await click("变化回看")
  check(q(".rn-review").innerText.includes("2 / 2")&&all(".rn-compare svg").length===2,"snapshot roundtrip")
  await click("返回当前")
  q(".rn-row").click()
  await wait()
  check(q(".rn-arrow"),"arrow roundtrip")
  q("[aria-label='编辑关系 师生']").click()
  await wait()
  check(q("input[name=color]").value==="#338c7d"&&!q("input[name=dash]").checked,"line style roundtrip")
  q(".rn-link").nextElementSibling.click()
  await wait()
}
if(process.argv.includes("--browser"))browserCheck().catch(e=>{console.error(e);process.exitCode=1})
