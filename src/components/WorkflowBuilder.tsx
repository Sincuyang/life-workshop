import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { localDateValue } from "../lib/localDate";
import {
  blankStep, forGroup, publishedWorkflows, recipeSteps, toggleOption, workflowDraft,
  workflowLayouts, workflowOptions, workflowSteps, type WorkflowDraft, type WorkflowField, type WorkflowRecipe,
  type WorkflowOptions, type WorkflowStep,
} from "../lib/workflowDraft";
import { useAppStore } from "../store";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import "./workflowBuilder.css";

type Props={
  initialId?:string;
  recipes?:WorkflowRecipe[];
  destination:"studio"|"arrangement";
  onClose:()=>void;
  onGenerate:(result:WorkflowDraft)=>Promise<void>;
};

function Choices({field,options,change}:{
  field:WorkflowField;options:WorkflowOptions;change:(field:WorkflowField)=>void;
}){
  const [query,search]=useState("");
  const allowed=forGroup(options,field.group);
  const missing=field.ids.filter(id=>!allowed.some(o=>o.item.id===id));
  const filtered=allowed.filter(({item,parents})=>[item.name,...parents.map(p=>p.name)]
    .join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="wf-choice" role="group" aria-label={field.label}>
    <div className="wf-line">
      <strong>{field.label}{field.required?" *":""}</strong>
      <small>{field.multiple?"可多选":"单选"} · 已选 {field.ids.length}</small>
    </div>
    {missing.map(id=><button type="button" key={id} className="wf-error"
      onClick={()=>change(toggleOption(field,id))}>选项已失效，点此移除</button>)}
    {(allowed.length>10 || query) && <input type="search" aria-label={"查找"+field.label}
      placeholder="搜索选项或分组" value={query} onChange={e=>search(e.target.value)}/>}
    {!allowed.length?<small>暂无可用选项，请检查内容库分组。</small>:
      !filtered.length?<small>没有找到匹配的选项。</small>:
      <div className="wf-options">{filtered.map(({item,parents})=>{
        const checked=field.ids.includes(item.id);
        const group=parents.map(p=>p.name).join(" / ");
        return <button type="button" data-workflow-item={item.id} key={item.id}
          title={item.description||item.name} aria-pressed={checked}
          onClick={()=>change(toggleOption(field,item.id))}>
          {group && (!field.group || parents[parents.length-1]?.id!==field.group) && <small>{group}</small>}
          {checked && <Check size={14} aria-hidden/>}{item.name}
        </button>;
      })}</div>}
    {field.allowCustom && <input aria-label={field.label+"补充说明"} value={field.value}
      placeholder="补充说明（仅本次）" onChange={e=>change({...field,value:e.target.value})}/>}
  </div>;
}

function SharedMaterials({options,ids,change}:{
  options:WorkflowOptions;ids:string[];change:(ids:string[])=>void;
}){
  const [expanded,toggle]=useState(false);
  return <div className="wf-materials">
    <button type="button" data-workflow-materials aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
      <Plus size={15}/>{expanded?"收起共享素材":"选择共享素材"}
    </button>
    {!expanded && !!ids.length && <div className="wf-options">{ids.map(id=>{
      const option=options.find(o=>o.item.id===id);
      const label=option?.item.name||"已失效的素材";
      return <button key={id} type="button" data-workflow-remove={id}
        className={option?undefined:"wf-error"} aria-label={"移除"+label}
        onClick={()=>change(ids.filter(value=>value!==id))}>{label} ×</button>;
    })}</div>}
    {expanded && <Choices field={{nodeId:"",depth:0,type:"choice",label:"共享素材",multiple:true,value:"",ids}}
      options={options} change={f=>change(f.ids)}/>}
  </div>;
}

function Field({field,options,change}:{
  field:WorkflowField;options:WorkflowOptions;change:(field:WorkflowField)=>void;
}){
  const f=field;
  const control={value:f.value,onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>)=>
    change({...f,value:e.target.value})};
  return <div data-workflow-node={field.nodeId} className="wf-field"
    style={{marginInlineStart:Math.min(3,Math.max(0,f.depth-1))*12}}>
    {f.type==="section"?<h4>{f.label}</h4>:f.type==="choice"?
      <Choices field={field} options={options} change={change}/>:
      <label>{f.label}{f.required?" *":""}
        {f.type==="boolean"||f.type==="rating"?<select {...control}>
          <option value="">未填写</option>
          {f.type==="boolean"?<><option value="true">是</option><option value="false">否</option></>:
            [1,2,3,4,5].map(n=><option value={n} key={n}>{n} 星</option>)}
        </select>:f.type==="text"||f.type==="assets"?
          <textarea rows={2} {...control} placeholder={f.type==="assets"?"记录素材说明或参考链接，不上传附件":f.placeholder}/>:
          <input {...control} type={f.type==="link"?"url":"number"} step="any" placeholder={f.placeholder}/>}
      </label>}
    {f.description && f.type!=="assets" && <small>{f.description}</small>}
  </div>;
}

export function WorkflowBuilder({initialId,destination,recipes=[],onClose,onGenerate}:Props){
  const templates=useAppStore(s=>s.eventTemplates);
  const versions=useAppStore(s=>s.templateVersions);
  const nodes=useAppStore(s=>s.templateNodes);
  const items=useAppStore(s=>s.contentLibraryItems);
  const published=publishedWorkflows(templates,versions);
  const options=useMemo(()=>workflowOptions(items),[items]);
  const creative=recipes.filter(r=>r.id.startsWith("recipe:"));
  const available=!!(published.length || creative.length);
  const initial=initialId?published.find(t=>t.id===initialId):published[0];
  const preset=initialId?creative.find(r=>r.id===initialId):initial?undefined:creative[0];
  const [templateId,setId]=useState(preset?.id??initial?.id??"");
  const [versionId,setVersion]=useState(initial?.publishedVersionId??"");
  const [title,setTitle]=useState(preset?.name??initial?.name??"");
  const [layout,setLayout]=useState(preset?.layout||"自由画布");
  const [source,setSource]=useState(()=>JSON.stringify(preset));
  const [date,setDate]=useState(()=>localDateValue());
  const [steps,setSteps]=useState(()=>preset?recipeSteps(preset):workflowSteps(versionId,nodes));
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const scroll=useRef<HTMLDivElement>(null);
  const template=published.find(t=>t.id===templateId);
  const recipe=creative.find(r=>r.id===templateId);
  const valid=templateId.startsWith("recipe:")?!!recipe && source===JSON.stringify(recipe):
    !!template && template.publishedVersionId===versionId;
  const studio=destination==="studio";
  function choose(id:string){
    const t=published.find(item=>item.id===id);
    const r=creative.find(item=>item.id===id);
    if(r){
      setId(id);setVersion("");setTitle(r.name);setSteps(recipeSteps(r));
    }else if(t?.publishedVersionId){
      setId(id);setVersion(t.publishedVersionId);setTitle(t.name);setSteps(workflowSteps(t.publishedVersionId,nodes));
    }else return;
    setSource(JSON.stringify(r));setLayout(r?.layout||"自由画布");
    setError("");scroll.current?.scrollTo(0,0);
  }
  function update(index:number,patch:Partial<WorkflowStep>){
    setSteps(old=>old.map((s,i)=>i===index?{...s,...patch}:s));
    setError("");
  }
  function move(i:number,d:number){
    const next=[...steps];
    [next[i],next[i+d]]=[next[i+d],next[i]];
    setSteps(next);setError("");
  }
  async function generate(){
    if(lock.current || !valid)return;
    lock.current=true;
    setBusy(true);setError("");
    try{
      const live=useAppStore.getState();
      if(!recipe && !publishedWorkflows(live.eventTemplates,live.templateVersions)
        .some(t=>t.id===templateId && t.publishedVersionId===versionId))
        throw Error("模板已变更，请重新选择。");
      const result=workflowDraft(title,date,templateId,versionId,steps,workflowOptions(live.contentLibraryItems),
        studio?layout:undefined);
      await onGenerate(result);
      onClose();
    }catch(reason){
      setError(reason instanceof Error?reason.message:"生成失败，请重试。");
      lock.current=false;setBusy(false);
    }
  }
  return <Dialog open onOpenChange={open=>{if(!open && !lock.current)onClose()}}>
    <DialogContent data-workflow-builder className="workflow-builder"
      onOpenAutoFocus={e=>e.preventDefault()} onKeyDown={e=>e.stopPropagation()}>
      <header>
        <DialogTitle>从模板生成{studio?"作品":"时间编排"}</DialogTitle>
        <DialogDescription>调整步骤，填写这次的计划。引用的选项保留与内容库的关联。</DialogDescription>
      </header>
      <div className="wf-scroll" ref={scroll}>
        {!available?<div className="wf-empty">
          <strong>暂无已发布模板</strong><p>先导入或发布一份模板，再回来填写计划。</p>
          <Link to="/materials?tab=exchange" onClick={onClose}>去导入模板 →</Link>
        </div>:<fieldset disabled={busy}>
          <div className={studio?"wf-pair":undefined}>
            <label>工作流模板<select data-workflow-template value={valid?templateId:""} onChange={e=>choose(e.target.value)}>
              {!valid && <option value="" disabled>请选择模板</option>}
              {!!creative.length && <optgroup label="创作工作流">
                {creative.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
              </optgroup>}
              {!!published.length && <optgroup label="已发布模板">
                {published.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
              </optgroup>}
            </select></label>
            {studio && <label>作品布局<select data-workflow-layout value={layout} onChange={e=>setLayout(e.target.value)}>
              {workflowLayouts(creative).map(name=><option key={name}>{name}</option>)}
            </select></label>}
          </div>
          {!valid && <p role="alert" className="wf-error">模板已变更或不可用，请重新选择。</p>}
          {valid && <>
            <div className="wf-pair">
              <label>计划名称<input data-workflow-title maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/></label>
              <label>计划日期<input data-workflow-date type="date" min="2000-01-01" max="2100-12-31" value={date} onChange={e=>setDate(e.target.value)}/></label>
            </div>
            <small>共 {steps.length} 个步骤 · 默认跟随计划日期，可单独设置。</small>
            {steps.map((step,i)=><section key={templateId+"/"+(step.originIndex??"step"+i)} data-workflow-step={i}>
              <div className="wf-line">
                <strong>步骤 {i+1}</strong>
                <button type="button" aria-label="上移步骤" disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button>
                <button type="button" aria-label="下移步骤" disabled={i===steps.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></button>
                <button type="button" aria-label="删除步骤" onClick={()=>{setSteps(steps.filter((_,k)=>k!==i));setError("")}}><Trash2 size={16}/></button>
              </div>
              <div className="wf-pair">
                <div className="wf-line">
                  <input aria-label="步骤图形" className="wf-glyph" maxLength={16} value={step.glyph}
                    onChange={e=>update(i,{glyph:e.target.value})}/>
                  <input aria-label="步骤名称" maxLength={100} value={step.title}
                    onChange={e=>update(i,{title:e.target.value})}/>
                </div>
                <input aria-label="步骤日期" type="date" min="2000-01-01" max="2100-12-31"
                  value={step.date||date} onChange={e=>update(i,{date:e.target.value})}/>
              </div>
              {step.date && <button type="button" className="wf-follow" onClick={()=>update(i,{date:""})}>恢复跟随计划日期</button>}
              {step.fields.map((field,k)=><Field key={field.nodeId+"-"+k} field={field} options={options}
                change={next=>update(i,{fields:step.fields.map((f,j)=>k===j?next:f)})}/>)}
              {recipe && <SharedMaterials options={options} ids={step.itemIds??[]} change={itemIds=>update(i,{itemIds})}/>}
              <label>步骤备注<textarea rows={2} value={step.note} placeholder="写下安排或注意事项"
                onChange={e=>update(i,{note:e.target.value})}/></label>
            </section>)}
            <Button data-workflow-add type="button" variant="secondary" onClick={()=>{
              setSteps([...steps,blankStep()]);setError("");
              requestAnimationFrame(()=>scroll.current?.scrollTo(0,scroll.current.scrollHeight));
            }}><Plus size={16}/>添加步骤</Button>
          </>}
        </fieldset>}
      </div>
      <footer>
        {error && <p className="wf-error" role="alert">{error}</p>}
        <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>取消</Button>
        {available && <Button type="button" data-workflow-generate disabled={busy||!valid||!steps.length}
          onClick={()=>void generate()}>{busy?"正在生成…":studio?"生成作品":"生成编排"}</Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}
