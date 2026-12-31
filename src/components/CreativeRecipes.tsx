import { MaterialImportHint, useImportHandoff } from "./MaterialImportHint";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronDown, Copy, Download, FileUp, FolderHeart, LayoutTemplate } from "lucide-react";
import { useAppStore } from "../store";
import {
  changeRecipe, exportRecipeBoard, importRecipeBoard, recipeEvent, recipeShelf, saveRecipe, type CreativeRecipe,
} from "../lib/creativeRecipes";
import { Button } from "./ui/button";
import { isNode, type Board } from "../lib/studio";
import "./creativeRecipes.css";

type Props = { builtins: CreativeRecipe[] };
type Action = { row: CreativeRecipe; type: "rename" | "delete" | "export" };
const message = (error: unknown) => error instanceof Error ? error.message : "操作失败，请重试";

function Structure({ board }: { board: Board }) {
  const nodes = board.cards.filter(isNode);
  const cards = (nodes.length ? nodes : board.cards).slice(0, 28);
  if (!cards.length) return null;
  const xs = cards.map(c => c.x), ys = cards.map(c => c.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const points = new Map(cards.map(c => [c.id, {
    x: 58 + (c.x - (left + right) / 2) * 92 / Math.max(1, right - left),
    y: 30 + (c.y - (top + bottom) / 2) * 42 / Math.max(1, bottom - top),
  }]));
  const links = [
    ...cards.flatMap(c => c.parent ? [{ from: c.parent, to: c.id }] : []),
    ...(board.wires ?? []),
  ].filter(w => points.has(w.from) && points.has(w.to)).slice(0, 48);
  const implicit = !links.length && ["成长路线", "旅程轴", "时间轴", "自定义轴", "故事册"].includes(board.mode);
  if (implicit) cards.slice(1).forEach((c, i) => links.push({ from: cards[i].id, to: c.id }));
  const tree = board.mode === "人生树";
  const { a, b, bg } = board.style;
  return <svg data-recipe-structure viewBox="0 0 116 60" aria-hidden="true" style={{ backgroundColor: bg }}>
    <g fill="none" stroke={a} strokeWidth="1.8" strokeLinecap="round" strokeDasharray={implicit ? "3 4" : undefined}>
      {links.map((link, i) => {
        const p = points.get(link.from)!, q = points.get(link.to)!;
        const mid = (p.y + q.y) / 2;
        const path = tree ? "C" + p.x + " " + mid + " " + q.x + " " + mid + " " : "L";
        return <path key={i} d={"M" + p.x + " " + p.y + path + q.x + " " + q.y}/>;
      })}
    </g>
    {cards.map((card, i) => {
      const { x, y } = points.get(card.id)!;
      const color = i === 0 || card.branch?.part === "树干" ? a : b;
      return tree ? <circle key={card.id} cx={x} cy={y} r={i ? 3.6 : 4.8} fill={color} stroke={bg}/>
        : <rect key={card.id} x={x - 6} y={y - 4.5} width={12} height={9} rx={2.5} stroke={color} strokeWidth={2} fill={i ? bg : color}/>;
    })}
  </svg>;
}

export function CreativeRecipes({ builtins }: Props) {
  const collection = useAppStore(s => s.activeCollectionId);
  return <Shelf key={collection} collection={collection} builtins={builtins}/>;
}

function Shelf({ collection, builtins }: Props & { collection: string }) {
  const items = useAppStore(s => s.contentLibraryItems);
  const [revision, refresh] = useState(0);
  const shelf = useMemo(() => recipeShelf(collection), [collection, revision]);
  const [expanded, setExpanded] = useState(false);
  const [action, setAction] = useState<Action>();
  const [name, setName] = useState("");
  const [input, setInput] = useState("");
  const [preview, setPreview] = useState<Board>();
  const [output, setOutput] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const outputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const reload = () => refresh(n => n + 1);
    function changed(event: StorageEvent) {
      if (!event.key || event.key.startsWith("lifeWorkshop.creativeRecipes.v1.")) {
        reload();
        setAction(undefined);
        setOutput("");
        setNotice("本机模板已在其他页面更改，列表已刷新。");
      }
    }
    window.addEventListener(recipeEvent, reload);
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener(recipeEvent, reload);
      window.removeEventListener("storage", changed);
    };
  }, []);

  function clear() { setError(""); setNotice(""); }
  function edit(row: CreativeRecipe, type: Action["type"]) {
    clear();
    setName(row.board.name);
    setOutput("");
    setAction({ row, type });
    if (type === "export") {
      try { setOutput(exportRecipeBoard(row.board, items)); }
      catch (reason) { setError(message(reason)); }
    }
  }
  async function apply() {
    if (!action || action.type === "export" || busy) return;
    clear();
    setBusy(true);
    try {
      await changeRecipe(collection, action.row, action.type, name);
      setNotice(action.type === "rename" ? "已重命名" : "已删除模板，原作品不受影响。");
      setAction(undefined);
    } catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  }
  async function copy() {
    clear();
    try { await navigator.clipboard.writeText(output); setNotice("已复制作品蓝图"); }
    catch {
      outputRef.current?.focus();
      outputRef.current?.select();
      setError("无法访问剪贴板，已选中蓝图，请手动复制。");
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([output], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "LifeWorkshop-canvas.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function read(text: string) {
    clear();
    setInput(text);
    setPreview(undefined);
    if (!text.trim()) return;
    try { setPreview(importRecipeBoard(text)); }
    catch (reason) { setError(message(reason)); }
  }
  const importInput = useImportHandoff("workflows", read);
  async function fileInput(file: File) {
    clear();
    setInput("");
    setPreview(undefined);
    setBusy(true);
    try {
      if (file.size > 24000000) throw Error("画布超过 24 MB");
      read(await file.text());
    } catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  }
  function add() {
    if (!preview || busy) return;
    clear();
    try {
      saveRecipe(collection, preview);
      setInput("");
      setPreview(undefined);
      setNotice("已新增「" + preview.name + "」，可在我的模板中使用。");
    } catch (reason) { setError(message(reason)); }
  }
  function render(row: CreativeRecipe, builtin = false) {
    const { id, board } = row;
    const query = "workflow=" + encodeURIComponent(id);
    const active = action?.row.id === id && action.type;
    return <article key={id} data-recipe-id={id} data-recipe-origin={builtin ? "builtin" : "local"}>
      <div className="recipe-heading">
        <div>
          <h4>{board.name}</h4>
          <span>{board.mode} · {board.cards.length} 张卡片 · {board.wires?.length ?? 0} 条连线</span>
        </div>
        <Structure board={board}/>
      </div>
      <div className="recipe-links">
        <Button asChild><Link data-recipe-studio to={"/studio?" + query}>生成画布作品<ArrowUpRight size={15}/></Link></Button>
        <Button asChild variant="secondary"><Link data-recipe-arrange to={"/studio?arrange=1&" + query}>生成时间编排</Link></Button>
      </div>
      <div className="recipe-links">
        <Button variant="ghost" disabled={busy} data-recipe-export onClick={() => edit(row, "export")}>导出</Button>
        {!builtin && <>
          <Button variant="ghost" disabled={busy} data-recipe-rename onClick={() => edit(row, "rename")}>重命名</Button>
          <Button variant="ghost" disabled={busy} data-recipe-delete onClick={() => edit(row, "delete")}>删除</Button>
        </>}
      </div>
      {active && <div className="recipe-action">
        {active === "export" ? <>
          <p>作品蓝图会包含文字和内嵌图片、视频。共享选项转成文字，本机引用不会导出，请检查后再分享。</p>
          <textarea ref={outputRef} readOnly data-recipe-output aria-label="作品蓝图 JSON" value={output}/>
          <div className="recipe-links">
            <Button disabled={!output} onClick={() => void copy()}><Copy size={15}/>复制</Button>
            <Button disabled={!output} variant="secondary" onClick={download}><Download size={15}/>下载</Button>
          </div>
        </> : <>
          {active === "rename" ? <label>模板名称<input data-recipe-name type="text" value={name}
            onChange={e => setName(e.target.value)} autoFocus/></label>
            : <p>删除模板「{board.name}」？此操作无法撤销，已生成的作品和编排会保留。</p>}
          <Button data-recipe-confirm variant={active === "delete" ? "destructive" : "default"}
            disabled={busy || (active === "rename" && !name.trim())} onClick={() => void apply()}>
            {active === "rename" ? "保存名称" : "确认删除"}
          </Button>
        </>}
        <Button variant="ghost" disabled={busy} onClick={() => { setAction(undefined); setOutput(""); clear(); }}>
          {active === "export" ? "收起" : "取消"}
        </Button>
      </div>}
    </article>;
  }

  return <div className="creative-recipes scrollbar-thin" data-creative-recipes>
    <div className="recipe-shell">
      <header>
        <h2>创作工作流</h2>
        <div className="recipe-links">
          <span>从事件模板生成</span>
          <Link className="text-primary underline" data-use-studio to="/studio?workflow=pick">画布作品</Link>
          <Link className="text-primary underline" data-use-arrangement to="/studio?arrange=1&workflow=pick">时间编排</Link>
        </div>
        <p>模板仅存于本机当前栏目，清理浏览器前请导出。</p>
      </header>
      {shelf.error && <div role="alert" className="text-destructive">{shelf.error}</div>}
      {(notice || error) && <div className="recipe-notice" role="status">
        <span className={error ? "text-destructive" : ""}>{error || notice}</span>
        <Button variant="ghost" onClick={clear}>知道了</Button>
      </div>}
      <details className="recipe-import">
        <summary data-recipe-toggle><FileUp size={17}/>导入作品模板 · JSON / YAML<ChevronDown size={17}/></summary>
        <section>
        <p>使用 Studio 画布蓝图 v1，每次导入会新增一份独立模板，同名也不覆盖。</p>
        <textarea ref={importInput} data-recipe-input aria-label="作品蓝图输入" placeholder="粘贴 JSON 或 YAML 蓝图，最大 24 MB"
          spellCheck={false} disabled={busy} value={input} onChange={e => read(e.target.value)}/>
        {!preview && <MaterialImportHint from="workflows" text={input}/>}
        {preview && <p data-recipe-preview>即将新增「{preview.name}」 · {preview.treeTemplate || preview.mode} · {preview.cards.length} 张卡片</p>}
        <div className="recipe-links">
          <label className="recipe-file">选择文件<input type="file" accept=".json,.yaml,.yml,application/json" disabled={busy}
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void fileInput(file); }}/></label>
          <Button disabled={busy || !preview} data-recipe-import onClick={add}>导入模板</Button>
          {!!input && <Button disabled={busy} variant="ghost" onClick={() => read("")}>清空</Button>}
        </div>
        </section>
      </details>
      <section>
        <h3><FolderHeart size={18}/>我的模板 · {shelf.rows.length}</h3>
        {shelf.rows.length ? <div className="recipe-grid">{shelf.rows.map(row => render(row))}</div>
          : <p>本栏目还没有可用的本机模板，可以先从下方内置工作流开始。</p>}
      </section>
      <section>
        <h3><LayoutTemplate size={18}/>内置工作流 · {builtins.length}</h3>
        <div className="recipe-grid">{(expanded ? builtins : builtins.slice(0, 6)).map(row => render(row, true))}</div>
        {builtins.length > 6 && <Button data-recipe-more aria-expanded={expanded} variant="secondary"
          onClick={() => setExpanded(!expanded)}>{expanded ? "收起" : "展开全部工作流"}</Button>}
      </section>
    </div>
  </div>;
}
