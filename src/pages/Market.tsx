import {Assistant} from "./Assistant";
import {useMemo,useState} from "react";
import {Link} from "react-router-dom";
import {decode,structure,yaml,type Pack,type Field} from "../lib/blueprint";
import {useShelf,install,remove,plan,favorite} from "../lib/market";
import {useAppStore} from "../store";
import {symbols,lookup} from "../features/timeline/materials";
import type {CardTemplateId} from "../features/timeline/cardTemplates";
import "./market.css";

const presets=[
 ["计算机校招","求职进度","#4176cc","📨投递 📝在线笔试 💻技术一面 🗣️主管面试 🤝签约","面试复盘","公司 岗位 面试问题 待补知识 下一步"],
 ["城市漫游","外出摄影","#cc743d","🚇出发 📍踩点 📷街拍 🌇等日落 🎞️出片","拍摄手记","地点 器材 光线 照片 拍摄心得"],
 ["两个人的日常","情感互动","#d46281","👋打招呼 💬加微信 🌙深夜聊天 💐约会 🧳一起旅行","约会日记","去了哪里 一起做的事 照片 心情"],
 ["大学最后一年","毕业季","#00887a","🎓开题 📚查文献 🧑‍💻写论文 📋答辩 📸毕业照","毕设周报","本周完成 遇到的问题 导师反馈 下周计划"],
 ["周末探店","美食地图","#ab7040","🍜小店 🍵喝茶 🍲火锅 🍰甜品 🍻聚餐","探店记录","店名 招牌菜 人均消费 评分 照片"],
 ["个人开发","产品迭代","#8362c1","💡灵感 ✏️原型 🛠️开发 🐞修复 🚀发布","版本记录","项目 版本号 功能 反馈 下次改进"]
].map(([name,category,color,tokens,title,fields])=>decode(JSON.stringify({name,categories:[{name:category,color,items:tokens.split(" ").map(t=>{const i=t.search(/[一-龥]/);return {name:t.slice(i),icon:t.slice(0,i)}})}],templates:[{name:title,category,fields:fields.split(" ").map(name=>({name,type:name==="照片"?"assets":name==="评分"?"rating":name==="人均消费"?"number":"text"}))}]})));
const example="type: category\nname: 周末计划\ncolor: '#078875'\nitems:\n  - name: 公园野餐\n    icon: 🧺\n  - name: 湖边骑车\n    icon: 🚲\n";
function download(p:Pack,y:boolean){
 const url=URL.createObjectURL(new Blob([y?yaml(p):JSON.stringify(p,null,2)],{type:"text/plain;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download=p.name+".life."+(y?"yaml":"json");a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function labels(list:Field[]):string{return list.map(f=>f.name+(f.children.length?"（"+labels(f.children)+"）":"")).join(" · ")}
function localIcons(){
 try{return (JSON.parse(localStorage.getItem("life.box.custom")??"[]") as CardTemplateId[]).flatMap(id=>lookup(id)??[])}catch{return []}
}
export function Market(){
 const shelf=useShelf(),cats=useAppStore(s=>s.eventCategories),tpl=useAppStore(s=>s.eventTemplates),nodes=useAppStore(s=>s.templateNodes);
 const [ai,setAi]=useState(false);
 const [tab,setTab]=useState("发现"),[msg,notify]=useState(""),[query,search]=useState(""),[code,edit]=useState(example),[rename,setRename]=useState(false),[busy,setBusy]=useState(false);
 const [title,setTitle]=useState("我的素材包"),[selected,select]=useState<string[]>([]),[group,setGroup]=useState("自定义"),[image,setImage]=useState(""),[label,setLabel]=useState(""),[cat,setCat]=useState("我的素材");
 const icons=useMemo(()=>[...localIcons(),...symbols],[]);
 const preview=useMemo(()=>{
 if(tab!=="蓝图")return;
 try{const p=decode(code);return {p,r:plan(p,cats,tpl,shelf,rename)}}
 catch(e){return {error:String(e)}}
 },[code,cats,tpl,shelf,rename,tab]);
 function change(t:string){setTab(t);notify("");search("");document.querySelector(".lw-market")?.scrollTo(0,0)}
 function open(p:unknown){const text=yaml(p);decode(text);edit(text);setRename(false);change("蓝图")}
 async function run(fn:()=>Promise<void>){
 if(busy)return;setBusy(true);notify("");
 try{await fn()}catch(e){notify(String(e))}finally{setBusy(false)}
 }
 function toggle(id:string){select(selected.includes(id)?selected.filter(x=>x!==id):[...selected,id])}
 function pick(id:string,name:string){return <button key={id} aria-pressed={selected.includes(id)} onClick={()=>toggle(id)}>{selected.includes(id)?"✓ ":""}{name}</button>}
 function compose(){
 const categories=cats.filter(c=>selected.includes(c.id)).map(c=>({name:c.name,color:c.color,items:shelf.packs.flatMap(p=>p.icons.filter(i=>i.categoryId===c.id).map(({name,icon,image})=>({name,icon,image})))}));
 for(const t of icons.filter(i=>selected.includes(i.id))){
 let c=categories.find(c=>c.name===t.hint);
 if(!c){c={name:t.hint,color:"#078875",items:[]};categories.push(c)}
 c.items.push({name:t.name,icon:t.create.specialConfig?.glyph??"✨",image:undefined});
 }
 const templates=tpl.filter(t=>selected.includes(t.id)).map(t=>({name:t.name,description:t.description,category:cats.find(c=>c.id===t.categoryId)?.name,fields:structure(nodes.filter(n=>n.templateVersionId===(t.publishedVersionId??t.draftVersionId)))}));
 open({type:"pack",name:title,categories,templates});
 }
 const matches=(p:Pack)=>JSON.stringify([p.name,p.categories.map(c=>[c.name,c.items.map(i=>i.name)]),p.templates.map(t=>t.name)]).toLowerCase().includes(query.trim().toLowerCase());
 const installed=shelf.packs;
 const p=preview?.p,r=preview?.r;
 const refresh=useAppStore.getState().refreshMarket;
 const copy=(text:string)=>run(async()=>{await navigator.clipboard.writeText(text);notify("已复制")});
 return <div className="lw-market" data-market><main>
 <header><div><small>WORKSHOP　/　本地</small><h2>工坊市场</h2></div><Link to="/timeline?box=market">打开素材箱 ↗</Link></header>
 <button className="ai-open" onClick={()=>setAi(true)}>✦ AI 制作素材</button>{ai&&<Assistant install={open} close={()=>setAi(false)}/>}
 <nav>{["发现","收藏","已安装","蓝图","打包"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>change(t)}>{t}</button>)}</nav>
 {msg&&<aside role="status">{msg}</aside>}
 {tab==="蓝图"?<>
 <section><h3>导入与编辑</h3><p>粘贴 JSON 或 YAML，或选择本地文件。安装前可以自由修改。</p>
 <div><label className="action">选择文件<input type="file" hidden accept=".json,.yaml,.yml,.txt" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void run(async()=>{if(file.size>2000000)throw Error("文件超过 2 MB");edit(await file.text())})}}/></label>
 <button onClick={()=>edit(example)}>载入示例</button><button onClick={()=>copy("按以下蓝图结构生成一份 YAML，仅输出 YAML。可添加多个分类及模板。字段类型为 section,text,number,rating,link,choice,assets，children 可嵌套。不要填写个人信息。示例：\n"+yaml(presets[0])+"\n我的需求是 ")}>复制 AI 提示词</button></div>
 <textarea spellCheck={false} aria-label="蓝图代码" value={code} onChange={e=>{edit(e.target.value);notify("")}}/>
 {preview?.error&&<p role="alert">{preview.error}</p>}
 </section>
 {p&&r&&<section data-preview><h3>{p.name}</h3>
 {p.categories.map(c=><div key={c.name}><strong style={{borderLeft:"4px solid "+c.color,paddingLeft:8}}>{c.icon} {c.name}</strong>{c.items.map(i=><span key={i.name}>{i.image?<img src={i.image}/>:i.icon} {i.name}</span>)}</div>)}
 {p.templates.map(t=><p key={t.name}><b>{t.name}　</b>{labels(t.fields)}</p>)}
 <div><button onClick={()=>copy(code)}>复制代码</button><button onClick={()=>download(p,false)}>导出 JSON</button><button onClick={()=>download(p,true)}>导出 YAML</button></div>
 <hr/><p>新增 {r.add.length} 分类 · {r.entry.icons.length} 素材 · {r.records.length} 模板</p>
 {!!r.shared.length&&<p>复用已有分类　{r.shared.join("、")}</p>}
 {!!(r.skipped.length+r.changed.length)&&<><p>{rename?"另存　"+r.changed.join("、"):"跳过重名　"+r.skipped.join("、")}</p><label><input type="checkbox" checked={rename} onChange={e=>setRename(e.target.checked)}/> 重名素材和模板自动改名</label></>}
 <div><button className="action" disabled={busy||!r.total} onClick={()=>run(async()=>{const total=await install(p,rename);await refresh();change("已安装");notify("已安装 "+total+" 项。图标在「工坊」，结构卡在「模板」。")})}>{r.total?"确认安装":"没有新增内容"}</button></div>
 </section>}
 </>:tab==="打包"?<>
 <section><h3>制作图片素材</h3><p>图片会缩放至最长边 512 像素，嵌入分享文件。</p>
 <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void run(async()=>{
 setImage("");if(f.size>15000000)throw Error("请选择 15 MB 以内的图片");
 const b=await createImageBitmap(f),canvas=document.createElement("canvas"),scale=Math.min(1,512/Math.max(b.width,b.height));
 canvas.width=Math.max(1,b.width*scale);canvas.height=Math.max(1,b.height*scale);canvas.getContext("2d")!.drawImage(b,0,0,canvas.width,canvas.height);b.close();
 setImage(canvas.toDataURL("image/webp",.8));setLabel(f.name.replace(/\.[^.]+$/,""));
 })}}/>
 {image&&<><img src={image}/><input aria-label="图片名称" value={label} onChange={e=>setLabel(e.target.value)}/><input aria-label="所属分类" value={cat} onChange={e=>setCat(e.target.value)}/><button className="action" onClick={()=>run(async()=>open({type:"icon",name:label,category:cat,image,icon:"🖼️"}))}>生成图片蓝图</button></>}
 </section>
 <section><h3>从素材箱打包</h3><input aria-label="套装名称" value={title} onChange={e=>setTitle(e.target.value)}/>
 <p>分类含已安装的图标。模板优先取已发布版本，包含字段结构和说明，不含事件记录。分享前请检查文字与图片。</p>
 <h4>分类</h4><div>{cats.map(c=>pick(c.id,c.name))}</div>
 <h4>事件模板</h4><div>{tpl.filter(t=>t.status==="active").map(t=>pick(t.id,t.name))}</div>
 <h4>单个图标</h4><select value={group} onChange={e=>setGroup(e.target.value)}>{[...new Set(["自定义",...icons.map(i=>i.hint)])].map(g=><option key={g}>{g}</option>)}</select>
 <div>{icons.filter(i=>i.hint===group).map(i=>pick(i.id,i.create.specialConfig?.glyph+" "+i.name))}{!icons.some(i=>i.hint===group)&&<p>这个分组暂无图标，请切换分组。</p>}</div>
 <button className="action" disabled={!selected.length} onClick={()=>run(async()=>compose())}>生成蓝图 · {selected.length}</button>
 </section></>:<>
 <div className="search"><input placeholder="搜索套装、图标或模板" value={query} onChange={e=>search(e.target.value)}/><button className="action" onClick={()=>change("蓝图")}>＋ 导入蓝图</button></div>
 <article>{(tab==="收藏"?shelf.stars.map(p=>({p,id:""})):tab==="已安装"?installed.map(a=>({p:a.pack,id:a.id})):presets.map(p=>({p,id:""})).concat(installed.filter(a=>!presets.some(p=>p.name===a.pack.name)).map(a=>({p:a.pack,id:""})))).filter(({p})=>matches(p)).map(({p,id},index)=>{
 const items=p.categories.flatMap(c=>c.items),star=shelf.stars.some(a=>a.name===p.name),color=p.categories[0]?.color??"#098375";
 return <section key={id||index}>
 <div className="swatch" style={{background:color+"19",color}}>{items.slice(0,5).map((i,k)=><span key={k}>{i.image?<img src={i.image}/>:i.icon}</span>)}{!items.length&&"▤"}<button aria-label={"收藏"+p.name} onClick={()=>run(async()=>{await favorite(p)})}>{star?"★":"☆"}</button></div>
 <h3>{p.name}</h3><p>{p.categories.length} 分类 · {items.length} 素材 · {p.templates.length} 模板</p>
 <p>{[...p.categories.map(c=>c.name),...p.templates.map(t=>t.name)].join(" / ")}</p>
 <div><button className="action" onClick={()=>run(async()=>open(p))}>{id?"编辑副本":installed.some(a=>a.pack.name===p.name)?"查看蓝图":"预览安装"}</button>
 <button onClick={()=>download(p,false)}>导出</button>
 {id&&<button disabled={busy} onClick={()=>{if(confirm("卸载「"+p.name+"」？已创建的事件会保留。"))void run(async()=>{const kept=await remove(id);await refresh();notify("已撤销安装"+(kept?"，保留 "+kept+" 个已修改或被引用的分类与模板":""))})}}>卸载</button>}</div>
 </section>})}</article>
 </>}
 </main></div>
}
