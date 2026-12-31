import { MaterialImportHint, useImportHandoff } from "./MaterialImportHint";
import {useEffect,useMemo,useRef,useState} from "react";
import {Archive,Check,Copy,Download,FileUp} from "lucide-react";
import {useAppStore} from "../store";
import {recipeEvent,recipeShelf} from "../lib/creativeRecipes";
import {exportPack,importPack,planPack,packLimit} from "../lib/workspacePack";
import {Button} from "./ui/button";
import "./workspacePack.css";

function message(error:unknown){return error instanceof Error?error.message:"请检查文件并重试"}
function attempt<T>(fn:()=>T){try{return {value:fn(),error:""}}catch(error){return {value:undefined,error:message(error)}}}

function previewText(text:string){
  if(!text.trim())return;
  const source=useAppStore.getState(),collection=source.activeCollectionId;
  const preview=attempt(()=>planPack(text,source,recipeShelf(collection).rows).summary);
  return {...preview,collection};
}

export function WorkspacePack(){
  const collection=useAppStore(s=>s.activeCollectionId);
  const contentLibraryItems=useAppStore(s=>s.contentLibraryItems);
  const eventCategories=useAppStore(s=>s.eventCategories);
  const eventTemplates=useAppStore(s=>s.eventTemplates);
  const templateVersions=useAppStore(s=>s.templateVersions);
  const templateNodes=useAppStore(s=>s.templateNodes);
  const source=useMemo(()=>({contentLibraryItems,eventCategories,eventTemplates,templateVersions,templateNodes}),
    [contentLibraryItems,eventCategories,eventTemplates,templateVersions,templateNodes]);
  const [rev,refresh]=useState(0);
  useEffect(()=>{
    const reload=()=>refresh(n=>n+1);
    window.addEventListener("storage",reload);window.addEventListener(recipeEvent,reload);
    return ()=>{window.removeEventListener("storage",reload);window.removeEventListener(recipeEvent,reload)};
  },[]);
  const shelf=useMemo(()=>recipeShelf(collection),[collection,rev]);
  const workflows=eventTemplates.filter(t=>t.status==="active"&&t.publishedVersionId&&templateVersions.some(v=>v.id===t.publishedVersionId&&v.state==="published"));
  const [chosen,setChosen]=useState<string[]>([]);
  const [text,edit]=useState(""),[notice,report]=useState(""),[busy,setBusy]=useState(false);
  const file=useRef<HTMLInputElement>(null);
  // Keep the user's reviewed targets stable across store refreshes and storage events.
  const [preview,setPreview]=useState<ReturnType<typeof previewText>>();
  function review(next:string){edit(next);report("");setPreview(previewText(next))}
  const importInput=useImportHandoff("packages",review);
  const changedCollection=preview&&preview.collection!==collection;
  const data=changedCollection?undefined:preview?.value;
  const recipeKey=(id:string)=>JSON.stringify(["recipe",collection,id]);
  const output=()=>exportPack(source,workflows.filter(t=>chosen.includes("event:"+t.id)).map(t=>t.id),shelf.rows.filter(t=>chosen.includes(recipeKey(t.id))));
  async function send(copy:boolean){
    try{
      const body=output();
      if(copy){await navigator.clipboard.writeText(body);report("素材包已复制");return}
      const url=URL.createObjectURL(new Blob([body],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download="LifeWorkshop-素材包.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
      report("已生成素材包文件");
    }catch(e){report(message(e))}
  }
  async function apply(){
    if(!data||busy||collection!==useAppStore.getState().activeCollectionId)return;
    setBusy(true);
    try{
      const result=await importPack(text,collection,data);
      review("");report("已导入 "+result.count+" 项，关联 "+result.links+" 处素材");
      try{await useAppStore.getState().refreshMarket()}catch{report("导入成功，请刷新页面以查看最新内容")}
    }catch(e){
      report(message(e));
      try{await useAppStore.getState().refreshMarket()}catch{report(message(e)+"，请刷新页面后重试")}
    }finally{setBusy(false)}
  }
  function item(id:string,title:string){
    return <label key={id}><input type="checkbox" value={id} checked={chosen.includes(id)}
      onChange={()=>setChosen(current=>current.includes(id)?current.filter(x=>x!==id):[...current,id])}/>{title}</label>
  }
  return <div className="wpack" data-workspace-pack>
    <div className="wp-intro"><Archive aria-hidden size={21}/><h2>联合素材包</h2></div>
    <p>将内容库层级、已发布的事件模板和自建作品模板带到其他栏目或设备。导入后按素材包内的对应关系重新关联。</p>
    {notice&&<div role="status">{notice}</div>}
    <div className="wp-columns">
      <section><h3>选择要带走的内容</h3>
        <p>包含当前内容库的 {contentLibraryItems.length} 个分组与选项，含停用项。不会导出原始事件、资料库文件或作品跳转链接。勾选的作品模板可能包含内嵌照片、视频和文字，分享前请确认。</p>
        <div className="wp-buttons"><Button variant="secondary" data-pack-all onClick={()=>setChosen([...workflows.map(v=>"event:"+v.id),...shelf.rows.map(v=>recipeKey(v.id))])}>全选模板</Button>
          <Button variant="ghost" onClick={()=>setChosen([])}>清空选择</Button></div>
        <div className="wp-list">
          <h4>事件模板 · {workflows.length}</h4>
          {workflows.map(t=>item("event:"+t.id,t.name))}
          <h4>作品模板 · {shelf.rows.length}</h4>
          {shelf.rows.map(t=>item(recipeKey(t.id),t.board.name))}
          {!shelf.rows.length&&<p>在创作空间将作品另存为工作流后，即可在这里选择。</p>}
        </div>
        {shelf.error&&<p role="alert">{shelf.error}</p>}
        <div className="wp-buttons"><Button data-pack-download onClick={()=>send(false)}><Download size={15}/>下载素材包</Button>
          <Button variant="secondary" data-pack-copy onClick={()=>send(true)}><Copy size={15}/>复制 JSON</Button></div>
      </section>
      <section><h3>导入并预览</h3>
        <p>素材与事件模板进入共享库，作品模板进入当前栏目。相同内容会复用，同名但不同的模板会另存。</p>
        <input hidden ref={file} disabled={busy} type="file" accept=".json,application/json" onChange={async e=>{
          const f=e.target.files?.[0];e.target.value="";if(!f)return;
          review("");
          if(f.size>packLimit){report("单个素材包不能超过 24 MB");return}
          try{setBusy(true);review(await f.text())}catch{report("无法读取文件")}finally{setBusy(false)}
        }}/>
        <Button variant="secondary" disabled={busy} onClick={()=>file.current?.click()}><FileUp size={15}/>选择文件</Button>
        <textarea ref={importInput} aria-label="联合素材包 JSON" value={text} disabled={busy} placeholder="也可以粘贴联合素材包 JSON" onChange={e=>review(e.target.value)}/>
        {changedCollection&&<p role="alert">栏目已变更，请重新预览后再导入。</p>}
        {preview?.error&&<><p role="alert">{preview.error}</p><MaterialImportHint from="packages" text={text}/></>}
        {data&&<div data-pack-summary>
          <strong>{data.count?"将新增 "+data.count+" 项":"无新增内容"}</strong>
          <p>分组 {data.groups} · 选项 {data.options} · 分类 {data.categories} · 事件模板 {data.workflows.length} · 作品模板 {data.recipes.length}</p>
          <p>复用 {data.reused} 个根条目，跳过 {data.skipped.length+data.skippedRecipes.length} 份相同模板。包内含 {data.links} 处素材引用。</p>
          {!!data.renamed.length&&<p>重名条目另存为 {data.renamed.join("、")}</p>}
          {!!(data.workflows.length+data.recipes.length)&&<p>导入模板 {data.workflows.concat(data.recipes).join("、")}</p>}
        </div>}
        {preview&&<Button variant="secondary" disabled={busy} onClick={()=>review(text)}>重新预览</Button>}
        <Button data-pack-import disabled={busy||!data?.count||!!shelf.error} onClick={apply}><Check size={15}/>{busy?"导入中…":"确认导入"}</Button>
      </section>
    </div>
  </div>;
}
