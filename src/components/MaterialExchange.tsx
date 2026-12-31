import { MaterialImportHint, useImportHandoff } from "./MaterialImportHint";
import { useMemo, useRef, useState } from "react";
import { Camera, Check, Copy, Download, FileUp, MapPin, Utensils } from "lucide-react";
import { useAppStore } from "../store";
import {
  bundleLimit, exportMaterialBundle, importMaterialBundle, materialPresets, parseMaterialBundle, planMaterialBundle,
  type MaterialSource,
} from "../lib/materialBundle";
import { Button } from "./ui/button";
import "./materialExchange.css";

function message(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请检查内容后重试";
}
function preview(text: string, source: MaterialSource) {
  try {
    const bundle = parseMaterialBundle(text);
    const { summary } = planMaterialBundle(bundle, source);
    const count = summary.groups + summary.options + summary.workflows.length;
    return { summary, count, roots: bundle.library.map(i => i.name), error: "" };
  } catch (error) {
    return { error: message(error), count: 0 };
  }
}
const icons = [Camera, MapPin, Utensils];
type Preview = ReturnType<typeof preview>;

function Summary({ value }: { value: Preview }) {
  if (!value.summary) return <p className="text-destructive" role="alert">{value.error}</p>;
  const s = value.summary;
  return <div className="mx-summary">
    <strong>{value.count ? "将新增 " + s.groups + " 个分组、" + s.options + " 个选项、" + s.workflows.length + " 个事件模板" : "没有需要新增的内容"}</strong>
    {!!s.categories && <p>新建 {s.categories} 个事件分类</p>}
    {!!s.reused && <p>复用 {s.reused} 个相同的根条目</p>}
    {!!s.skipped.length && <p>相同事件模板已存在，将跳过 {s.skipped.join("、")}</p>}
    {!!s.renamedWorkflows.length && <p>同名事件模板有差异，将独立发布 {s.renamedWorkflows.join("、")}</p>}
    {!!s.renamed.length && <p>同名条目有差异，将另存为 {s.renamed.join("、")}</p>}
  </div>;
}

export function MaterialExchange() {
  const contentLibraryItems = useAppStore(s => s.contentLibraryItems);
  const eventCategories = useAppStore(s => s.eventCategories);
  const eventTemplates = useAppStore(s => s.eventTemplates);
  const templateVersions = useAppStore(s => s.templateVersions);
  const templateNodes = useAppStore(s => s.templateNodes);
  const source = useMemo(() => ({ contentLibraryItems, eventCategories, eventTemplates, templateVersions, templateNodes }),
    [contentLibraryItems, eventCategories, eventTemplates, templateVersions, templateNodes]);
  const templates = eventTemplates.filter(t => t.status === "active" && templateVersions.some(v =>
    v.templateId === t.id && v.id === t.publishedVersionId && v.state === "published"));
  const [text, setText] = useState("");
  const importInput = useImportHandoff("exchange", setText);
  const [full, setFull] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const outputRef = useRef<HTMLTextAreaElement>(null);
  const presets = useMemo(() => materialPresets.map(p => ({ ...p, preview: preview(p.text, source) })), [source]);
  const incoming = useMemo(() => text.trim() ? preview(text, source) : null, [text, source]);
  const outgoing = useMemo(() => {
    if (!full && !selected.length) return { value: "", error: "" };
    try { return { value: exportMaterialBundle(source, selected, full), error: "" }; }
    catch (error) { return { value: "", error: message(error) }; }
  }, [source, selected, full]);

  function clear() { setNotice(""); setFailure(""); }
  async function install(input: string, value: Preview) {
    if (lock.current || !value.summary || !value.count) return;
    lock.current = true;
    setBusy(true);
    clear();
    let written = false;
    try {
      const s = await importMaterialBundle(input, value.summary);
      written = true;
      await useAppStore.getState().refreshMarket();
      setNotice("已导入 " + s.groups + " 个分组、" + s.options + " 个选项。" +
        (s.workflows.length ? "已发布 " + s.workflows.join("、") + "，可在事件模板中创建草稿继续编辑。" : ""));
    } catch (error) {
      setFailure(written ? "已写入，请刷新页面加载新内容。请勿重复导入。" : "未写入。" + message(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function read(file: File) {
    clear();
    setText("");
    setBusy(true);
    try {
      if (file.size > bundleLimit) throw new Error("结构包不能超过 2 MB");
      setText(await file.text());
    } catch (error) { setFailure(message(error)); }
    finally { setBusy(false); }
  }
  async function copy() {
    clear();
    try { await navigator.clipboard.writeText(outgoing.value); setNotice("结构包已复制"); }
    catch {
      outputRef.current?.focus();
      outputRef.current?.select();
      setFailure("浏览器未允许剪贴板操作，已选择全部结构，请手动复制。");
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([outgoing.value], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "LifeWorkshop-materials.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="material-exchange scrollbar-thin" data-material-exchange>
    <div className="mx-shell">
      <header>
        <h2>素材结构包</h2>
        <p>把常用分组、选项和事件模板一起带走。导入只会新增内容，保留已有记录和模板。</p>
      </header>
      {(notice || failure || busy) && <div className="mx-notice" role="status">
        <span className={failure ? "text-destructive" : ""}>{busy ? "正在处理…" : failure || notice}</span>
        {!busy && <Button variant="ghost" onClick={clear}>知道了</Button>}
      </div>}
      <section className="mx-presets" aria-label="内置预设">
        {presets.map((p, index) => {
          const Icon = icons[index];
          return <article key={p.name}>
            <h3><Icon size={18}/>{p.name}</h3>
            <p>{p.labels.join(" · ")}</p>
            <Summary value={p.preview}/>
            <Button variant="secondary" disabled={busy || !p.preview.count}
              onClick={() => void install(p.text, p.preview)} aria-label={"导入预设 " + p.name}>
              {p.preview.count ? "一键导入" : <><Check size={16}/>已存在</>}
            </Button>
          </article>;
        })}
      </section>
      <div className="mx-columns">
        <section className="mx-card">
          <h3><FileUp size={18}/>导入结构包</h3>
          <p>粘贴 JSON 或选择本地文件，确认预览后再写入。仅使用可信来源的结构包。</p>
          <label className="mx-file">选择 JSON 文件
            <input type="file" accept=".json,application/json" disabled={busy} onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void read(file);
            }}/>
          </label>
          <textarea ref={importInput} aria-label="粘贴结构包 JSON" disabled={busy} spellCheck={false} value={text}
            onChange={e => { clear(); setText(e.target.value); }} placeholder="在这里粘贴素材结构包 JSON，最大 2 MB"/>
          {incoming?.error && <MaterialImportHint from="exchange" text={text}/>}
          {incoming && <div className="mx-preview" aria-live="polite">
            <h4>导入预览</h4>
            {!!incoming.roots?.length && <p>根条目 · {incoming.roots.join("、")}</p>}
            {!!incoming.summary?.workflows.length && <p>将直接发布 · {incoming.summary.workflows.join("、")}</p>}
            <Summary value={incoming}/>
          </div>}
          <div className="mx-actions">
            <Button disabled={busy || !incoming?.count} onClick={() => incoming && void install(text, incoming)}>确认导入</Button>
            <Button disabled={busy || !text} variant="ghost" onClick={() => { clear(); setText(""); }}>清空输入</Button>
          </div>
        </section>
        <section className="mx-card">
          <h3><Download size={18}/>导出结构包</h3>
          <p>选择已发布的事件模板，自动附带关联分组。分享前请检查说明、选项和字段默认值，避免泄露个人信息。</p>
          <div className="mx-checks">
            <label><input type="checkbox" checked={full} onChange={e => { clear(); setFull(e.target.checked); }}/>完整内容库（含归档）</label>
            {templates.map(t => <label key={t.id}>
              <input type="checkbox" checked={selected.includes(t.id)} onChange={e => {
                clear();
                setSelected(e.target.checked ? [...selected, t.id] : selected.filter(id => id !== t.id));
              }}/>{t.name}
            </label>)}
            {!templates.length && <p>暂无已发布事件模板，可单独导出内容库。</p>}
          </div>
          <p>不包含事件实例、照片、附件或未发布的修改。</p>
          {outgoing.error && <p role="alert" className="text-destructive">{outgoing.error}</p>}
          <textarea readOnly spellCheck={false} ref={outputRef} aria-label="导出结构包 JSON" value={outgoing.value} placeholder="勾选内容后在这里预览结构"/>
          <div className="mx-actions">
            <Button disabled={!outgoing.value} onClick={() => void copy()}><Copy size={16}/>复制 JSON</Button>
            <Button variant="secondary" disabled={!outgoing.value} onClick={download}><Download size={16}/>下载文件</Button>
          </div>
        </section>
      </div>
    </div>
  </div>;
}
