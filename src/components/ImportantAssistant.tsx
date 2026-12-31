import { useMemo, useRef, useState } from "react";
import { Copy, FileUp, Sparkles } from "lucide-react";
import { importantKindLabels, planImportantImport } from "../importantEvents";
import { importantPrompt, parseImportant } from "../lib/importantImport";
import { useAppStore } from "../store";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

const field="w-full rounded-xl border bg-background p-3 text-sm";

export function ImportantAssistant() {
  const [open,setOpen]=useState(false);
  const [request,setRequest]=useState("");
  const [format,setFormat]=useState<"JSON"|"YAML">("JSON");
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [complete,setComplete]=useState(false);
  const [status,setStatus]=useState("");
  const [copyStatus,setCopyStatus]=useState("");
  const preview=useRef<HTMLTextAreaElement>(null);
  const file=useRef<HTMLInputElement>(null);
  const events=useAppStore(s=>s.importantEvents);
  const save=useAppStore(s=>s.importImportantEvents);
  const prompt=importantPrompt(request,format);
  const result=useMemo(()=>{
    try {
      return {rows:text.trim()?planImportantImport(parseImportant(text),events):[],error:""};
    } catch (err) {
      return {rows:[],error:err instanceof Error?err.message:"请检查 JSON 或 YAML 格式。"};
    }
  },[text,events]);
  const fresh=result.rows.filter(r=>!r.duplicate);
  function input(value:string) {setText(value);setStatus("");setComplete(false);}
  async function copy() {
    try {await navigator.clipboard.writeText(prompt);setCopyStatus("已复制，请粘贴到常用的 AI。");}
    catch {
      const el=preview.current;
      if(el){el.closest("details")!.open=true;el.focus();el.select();}
      setCopyStatus("请手动复制已选中的提示词。");
    }
  }
  async function load(source:File) {
    if(text.trim()&&!window.confirm("用文件内容替换当前回复？")) return;
    setBusy(true);
    try {
      if(source.size>800000) throw Error();
      input(await source.text());
    } catch {input("");setStatus("文件过大或无法读取，请选择小于 800 KB 的文本文件。");}
    finally {setBusy(false);}
  }
  async function submit() {
    if(busy||!fresh.length)return;
    setBusy(true);
    try {
      const count=await save(fresh.map(row=>row.input));
      setComplete(true);
      setStatus(`已导入 ${count} 项，跳过重复 ${result.rows.length-count} 项。返回后可在列表中编辑。`);
    } catch {setStatus("导入未能确认，请核对列表后重试。重复事项会自动跳过。");}
    finally {setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={next=>{if(!busy)setOpen(next);}}>
    <Button type="button" data-important-ai variant="secondary" size="sm" onClick={()=>setOpen(true)}>
      <Sparkles size={15}/>AI 助手
    </Button>
    <DialogContent data-important-assistant onOpenAutoFocus={e=>e.preventDefault()}
      className="flex max-h-[90dvh] min-w-0 flex-col gap-3 p-4">
      <div className="pr-8">
        <DialogTitle>重要事项 · AI 助手</DialogTitle>
        <DialogDescription>复制提示词给常用的 AI，或直接导入已有数据。应用不会自动发送内容。</DialogDescription>
      </div>
      <div className="min-h-0 space-y-3 overflow-y-auto text-sm">
        <div className="flex items-center justify-between">
          <strong>1　生成提示词</strong>
          <select className="rounded-lg border bg-background p-2" aria-label="提示词格式" value={format}
            onChange={e=>{setFormat(e.target.value==="JSON"?"JSON":"YAML");setCopyStatus("");}}>
            <option>JSON</option><option>YAML</option>
          </select>
        </div>
        <textarea className={field} rows={2} aria-label="事项需求" value={request} placeholder="例如，明年 5 月 1 日到 5 日放假，5 月 8 日考试。"
          onChange={e=>{setRequest(e.target.value);setCopyStatus("");}}/>
        <details><summary className="cursor-pointer text-xs text-muted-foreground">查看完整提示词和格式示例</summary>
          <textarea readOnly ref={preview} className={field} aria-label="完整提示词" rows={7} value={prompt}/>
        </details>
        <Button type="button" variant="secondary" onClick={copy}><Copy size={15}/>复制提示词</Button>
        {copyStatus && <p role="status" className="text-xs text-primary">{copyStatus}</p>}
        <div className="flex items-center justify-between border-t pt-3">
          <strong>2　导入事项</strong>
          <input hidden type="file" ref={file} accept=".json,.yaml,.yml,.txt" onChange={e=>{
            const source=e.target.files?.[0];e.target.value="";if(source)void load(source);
          }}/>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={()=>file.current?.click()}><FileUp size={15}/>选择文件</Button>
        </div>
        <textarea className={field} data-important-reply rows={4} value={text} disabled={busy} onChange={e=>input(e.target.value)}
          aria-label="重要事项回复" placeholder="粘贴 JSON、YAML 或 AI 返回的代码块，自动预览。"/>
        {result.error && <p role="alert" className="text-destructive">{result.error}</p>}
        {!complete && !!result.rows.length && <p className="text-xs text-muted-foreground">同标题、同日期范围、同类型视为重复。跳过 {result.rows.length-fresh.length} 项，不覆盖已有内容。</p>}
        {!complete && result.rows.map(({input:e,duplicate},i)=><div key={i} data-important-preview className="break-words rounded-xl bg-muted/60 p-3">
          <strong>{e.title}</strong> · {duplicate?"重复，跳过":"新增"}
          <div className="mt-1 text-xs">{e.startDate}{e.endDate && " 至 "+e.endDate} · {importantKindLabels[e.kind]} · {e.priority}</div>
          {e.description && <p className="mt-1 text-xs text-muted-foreground">{e.description}</p>}
        </div>)}
      </div>
      {status && <p role="status" data-important-result className="text-sm">{status}</p>}
      <div className="flex shrink-0 justify-end gap-2">
        <Button type="button" variant="secondary" disabled={busy} onClick={()=>setOpen(false)}>返回</Button>
        <Button type="button" data-important-import disabled={complete||!fresh.length||busy} onClick={submit}>{busy?"处理中…":complete?"已完成":"一键导入 · "+fresh.length}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
