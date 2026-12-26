import {useSearchParams} from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  Braces,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  FolderTree,
  GripVertical,
  Hash,
  Image,
  Link2,
  ListChecks,
  Plus,
  Send,
  Star,
  Trash2,
} from "lucide-react";
import { useAppStore } from "../store";
import type { TemplateNodeKind } from "../types";
import { Button } from "../components/ui/button";
import { ContentFieldEditor } from "../features/content/ContentFieldEditor";

const kinds: Array<{ value: TemplateNodeKind; label: string; icon: typeof FileText }> = [
  { value: "section", label: "分组", icon: FolderTree },
  { value: "text", label: "文本", icon: FileText },
  { value: "number", label: "数字", icon: Hash },
  { value: "rating", label: "评分", icon: Star },
  { value: "link", label: "链接", icon: Link2 },
  { value: "choice", label: "可复用选项", icon: ListChecks },
  { value: "assets", label: "素材集合", icon: Image },
];

const inputClass = "h-9 w-full rounded-lg border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring";

export function TemplatesPage() {
  const [params]=useSearchParams();
  const [pane,setPane]=useState(params.has("draft")?"结构":"列表");
  const {
    eventTemplates, templateVersions, templateNodes, contentLibraryItems, eventCategories,
    createTemplate, updateTemplate, archiveTemplate, cloneTemplate, createTemplateDraft, publishTemplate,
    addTemplateNode, updateTemplateNode, deleteTemplateNode, moveTemplateNode, reorderTemplateNode,
    addTemplateField, deleteTemplateField,
  } = useAppStore();
  const [selectedTemplateId, setSelectedTemplateId] = useState(params.get("draft")||"");
  const [selectedNodeId, setSelectedNodeId] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<TemplateNodeKind>("text");
  const [draggedId, setDraggedId] = useState("");

  const activeTemplates = eventTemplates.filter((template) => template.status === "active");
  const template = activeTemplates.find((item) => item.id === selectedTemplateId) ?? activeTemplates[0];
  const version = templateVersions.find((item) => item.id === template?.draftVersionId);
  const editable = version?.state === "draft";
  const nodes = useMemo(() => templateNodes.filter((node) => node.templateVersionId === version?.id), [templateNodes, version?.id]);
  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
  const published = template?.publishedVersionId ? templateVersions.find((item) => item.id === template.publishedVersionId) : undefined;

  useEffect(() => {
    if (!selectedTemplateId && activeTemplates[0]) setSelectedTemplateId(activeTemplates[0].id);
  }, [activeTemplates, selectedTemplateId]);
  useEffect(() => {
    if (!selectedTemplateId) return;
    const first = nodes.find((node) => node.parentId === null);
    if (!selectedNodeId || !nodes.some((node) => node.id === selectedNodeId)) setSelectedNodeId(first?.id ?? "");
  }, [nodes, selectedNodeId, selectedTemplateId]);

  function childrenOf(parentId: string | null) {
    return nodes.filter((node) => node.parentId === parentId).sort((a, b) => a.order - b.order);
  }

  function renderTree(parentId: string | null, depth = 0): JSX.Element[] {
    return childrenOf(parentId).flatMap((node) => {
      const meta = kinds.find((kind) => kind.value === node.kind)!;
      const Icon = meta.icon;
      const siblings = childrenOf(parentId);
      const index = siblings.findIndex((item) => item.id === node.id);
      return [
        <div
          key={node.id}
          data-template-node={node.id}
          draggable={editable}
          onDragStart={() => setDraggedId(node.id)}
          onDragEnd={() => setDraggedId("")}
          onDragOver={(event) => { if (editable && draggedId && draggedId !== node.id) event.preventDefault(); }}
          onDrop={(event) => {
            event.preventDefault();
            if (!editable || !draggedId || draggedId === node.id) return;
            const position = event.clientY < event.currentTarget.getBoundingClientRect().top + event.currentTarget.getBoundingClientRect().height / 2 ? "before" : "after";
            void reorderTemplateNode(draggedId, node.id, position);
            setDraggedId("");
          }}
          className={`group flex h-9 items-center gap-1 border-l-2 pr-1 text-xs ${selectedNodeId === node.id ? "border-primary bg-accent text-accent-foreground" : "border-transparent hover:bg-secondary/70"}`}
          style={{ paddingLeft: 8 + depth * 18 }}
        >
          {editable ? <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-muted-foreground/50" /> : <span className="w-3" />}
          <button type="button" onClick={() => {setSelectedNodeId(node.id);setPane("字段")}} className="flex min-w-0 flex-1 items-center gap-2 text-left"><Icon className="h-3.5 w-3.5 shrink-0 opacity-65" /><span className="truncate">{node.title}</span></button>
          {editable && <div className="flex items-center lg:hidden lg:group-hover:flex">
            <button title="上移" disabled={index === 0} onClick={() => void moveTemplateNode(node.id, -1)} className="rounded p-1 hover:bg-card disabled:opacity-25"><ChevronUp className="h-3 w-3" /></button>
            <button title="下移" disabled={index === siblings.length - 1} onClick={() => void moveTemplateNode(node.id, 1)} className="rounded p-1 hover:bg-card disabled:opacity-25"><ChevronDown className="h-3 w-3" /></button>
          </div>}
        </div>,
        ...renderTree(node.id, depth + 1),
      ];
    });
  }

  async function submitTemplate() {
    if (!newName.trim()) return;
    const created = await createTemplate(newName, "");
    setSelectedTemplateId(created.id);setPane("结构");
    setNewName("");
    setCreating(false);
  }

  return (
    <div className="flex h-full min-h-0 bg-background" data-templates-page data-pane={pane}>
      <div className="template-panes">{["列表","结构","字段"].map(n=><button key={n} aria-pressed={pane===n} onClick={()=>setPane(n)}>{n}</button>)}</div>
      <aside className="flex w-[248px] shrink-0 flex-col border-r bg-card">
        <div className="flex h-12 items-center justify-between border-b px-3"><strong className="text-xs font-semibold">事件模板</strong><Button size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => setCreating(true)}><Plus className="h-3 w-3" />新建</Button></div>
        {creating && <div className="border-b bg-muted/30 p-3"><input autoFocus value={newName} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void submitTemplate(); }} placeholder="模板名称" className={inputClass} /><div className="mt-2 flex justify-end gap-1.5"><Button size="sm" variant="ghost" onClick={() => setCreating(false)}>取消</Button><Button size="sm" onClick={() => void submitTemplate()}>创建草稿</Button></div></div>}
        <div className="scrollbar-thin flex-1 overflow-auto p-2">
          {activeTemplates.map((item) => {
            const itemVersion = templateVersions.find((entry) => entry.id === item.draftVersionId);
            return <button key={item.id} data-template-id={item.id} onClick={() => { setSelectedTemplateId(item.id); setSelectedNodeId("");setPane("结构"); }} className={`mb-1 flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left ${template?.id === item.id ? "bg-accent text-accent-foreground" : "hover:bg-secondary"}`}><Braces className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-70" /><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium">{item.name}</strong><span className="mt-0.5 block text-xs opacity-65">v{itemVersion?.version ?? 1} · {itemVersion?.state === "draft" ? "草稿" : "已发布"}</span></span></button>;
          })}
          {!activeTemplates.length && <p className="p-3 text-xs leading-5 text-muted-foreground">还没有模板。新建一个草稿，从任意深度的内容结构开始。</p>}
        </div>
        <div className="border-t p-2"><p className="text-xs leading-4 text-muted-foreground">模板发布后保持固定。修改已发布模板会创建新版本，已有事件不会跟随改变。</p></div>
      </aside>

      {template ? <>
        <main className="flex min-w-[300px] flex-1 flex-col">
          <div className="flex min-h-14 flex-wrap items-center gap-2 border-b bg-card px-4 py-2">
            <div className="min-w-0 flex-1"><input aria-label="模板名称" value={template.name} onChange={(event) => void updateTemplate(template.id, { name: event.target.value })} className="block w-full bg-transparent text-sm font-semibold outline-none" /><span className="text-xs text-muted-foreground">{version?.state === "draft" ? `草稿 v${version.version}` : `已发布 v${published?.version ?? version?.version ?? 1}`} · {nodes.length} 个节点</span></div>
            {!editable && <Button size="sm" variant="secondary" onClick={() => void createTemplateDraft(template.id)}><Copy className="h-3.5 w-3.5" />创建新草稿</Button>}
            {editable && <Button data-publish-template disabled={!nodes.length} title={nodes.length?"发布版本":"请先添加根模块"} size="sm" onClick={() => void publishTemplate(template.id)}><Send className="h-3.5 w-3.5" />发布版本</Button>}
            <Button size="sm" variant="ghost" title="复制为新模板" onClick={() => void cloneTemplate(template.id).then((created) => { if (created) setSelectedTemplateId(created.id); })}><Copy className="h-3.5 w-3.5" /></Button>
            <Button size="sm" variant="ghost" title="归档模板，不删除历史事件" onClick={() => { if (window.confirm(`归档模板“${template.name}”？已创建的事件不受影响。`)) { void archiveTemplate(template.id); setSelectedTemplateId(""); } }}><Archive className="h-3.5 w-3.5" /></Button>
          </div>
          <div className="flex gap-2 border-b bg-card/70 px-4 py-2">
            <input aria-label="模板说明" key={`${template.id}-${template.description}`} defaultValue={template.description} onBlur={(event) => { const description = event.target.value.trim(); if (description !== template.description) void updateTemplate(template.id, { description }); }} placeholder="说明这个模板适合记录什么" className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring" />
            <select aria-label="适用分类" value={template.categoryId ?? ""} onChange={(event) => void updateTemplate(template.id, { categoryId: event.target.value || undefined })} className="h-8 w-28 rounded-md border bg-background px-2 text-xs outline-none"><option value="">全部分类</option>{eventCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          </div>
          {!editable && <div className="border-b bg-muted/50 px-4 py-2 text-xs text-muted-foreground">当前查看已发布版本。创建新草稿后才能修改结构；历史事件仍引用原版本。</div>}
          <div className="scrollbar-thin flex-1 overflow-auto p-4">
            <div className="mb-3 flex items-center gap-2">
              <select aria-label="新增根节点类型" value={newKind} onChange={(event) => setNewKind(event.target.value as TemplateNodeKind)} className="h-8 rounded-md border bg-card px-2 text-xs outline-none">{kinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select>
              <Button size="sm" variant="secondary" disabled={!editable} onClick={() => void addTemplateNode(template.id, null, newKind).then(node=>{if(node)setSelectedNodeId(node.id)})}><Plus className="h-3.5 w-3.5" />添加根模块</Button>
            </div>
            <div className="overflow-hidden rounded-xl border bg-card py-1" data-template-tree>
              {nodes.length ? renderTree(null) : <div className="grid min-h-48 place-items-center text-center"><div><FolderTree className="mx-auto mb-2 h-7 w-7 text-muted-foreground" /><p className="text-xs text-muted-foreground">模板为空。添加第一个根模块。</p></div></div>}
            </div>
          </div>
        </main>

        <aside className="scrollbar-thin w-[330px] shrink-0 overflow-auto border-l bg-card" data-template-inspector>
          {selectedNode ? <div className="space-y-4 p-4">
            <div><span className="text-xs font-medium text-muted-foreground">节点属性</span><h2 className="mt-0.5 text-sm font-semibold">{selectedNode.title}</h2></div>
            <label className="grid gap-1.5 text-xs font-medium">标题<input disabled={!editable} defaultValue={selectedNode.title} key={`${selectedNode.id}-${selectedNode.title}`} onBlur={(event) => { const title = event.target.value.trim(); if (title && title !== selectedNode.title) void updateTemplateNode(selectedNode.id, { title }); }} className={inputClass} /></label>
            <label className="grid gap-1.5 text-xs font-medium">节点类型<select disabled={!editable} value={selectedNode.kind} onChange={(event) => void updateTemplateNode(selectedNode.id, { kind: event.target.value as TemplateNodeKind })} className={inputClass}>{kinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select></label>
            {(selectedNode.kind === "text" || selectedNode.kind === "number") && <label className="grid gap-1.5 text-xs font-medium">填写提示<input disabled={!editable} defaultValue={selectedNode.config.placeholder ?? ""} key={`${selectedNode.id}-placeholder`} onBlur={(event) => void updateTemplateNode(selectedNode.id, { config: { ...selectedNode.config, placeholder: event.target.value.trim() } })} placeholder="显示在输入框中的提示" className={inputClass} /></label>}
            <label className="grid gap-1.5 text-xs font-medium">节点说明<textarea disabled={!editable} defaultValue={selectedNode.config.description ?? ""} key={`${selectedNode.id}-description`} onBlur={(event) => void updateTemplateNode(selectedNode.id, { config: { ...selectedNode.config, description: event.target.value.trim() } })} className="min-h-16 resize-y rounded-lg border bg-background px-2.5 py-2 text-xs outline-none" placeholder="说明这个模块记录什么" /></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs"><input disabled={!editable} type="checkbox" checked={Boolean(selectedNode.config.required)} onChange={(event) => void updateTemplateNode(selectedNode.id, { config: { ...selectedNode.config, required: event.target.checked } })} />必填</label>
              {selectedNode.kind === "choice" && <label className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs"><input disabled={!editable} type="checkbox" checked={Boolean(selectedNode.config.multiple)} onChange={(event) => void updateTemplateNode(selectedNode.id, { config: { ...selectedNode.config, multiple: event.target.checked } })} />允许多选</label>}
            </div>
            {selectedNode.kind === "choice" && <>
              <label className="grid gap-1.5 text-xs font-medium">选项来源<select disabled={!editable} value={selectedNode.config.libraryGroupId ?? ""} onChange={(event) => void updateTemplateNode(selectedNode.id, { config: { ...selectedNode.config, libraryGroupId: event.target.value || undefined } })} className={inputClass}><option value="">暂不绑定内容库</option>{contentLibraryItems.filter((item) => item.kind === "group" && !item.archived).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs"><input disabled={!editable} type="checkbox" checked={Boolean(selectedNode.config.allowCustom)} onChange={(event) => void updateTemplateNode(selectedNode.id, { config: { ...selectedNode.config, allowCustom: event.target.checked } })} />允许在此事件中临时新增选项</label>
            </>}
            <ContentFieldEditor title="节点字段与默认值" fields={selectedNode.fields} values={selectedNode.values} onAdd={(label, type) => void addTemplateField(selectedNode.id, label, type)} onValue={(fieldId, value) => void updateTemplateNode(selectedNode.id, { values: { ...selectedNode.values, [fieldId]: value } })} onDelete={(fieldId) => void deleteTemplateField(selectedNode.id, fieldId)} compact />
            <div className="flex flex-wrap gap-1.5 border-t pt-4">
              <Button size="sm" variant="secondary" disabled={!editable} onClick={() => void addTemplateNode(template.id, selectedNode.id, "text").then((node) => { if (node) setSelectedNodeId(node.id); })}><Plus className="h-3.5 w-3.5" />添加子级</Button>
              <Button size="sm" variant="ghost" className="text-destructive" disabled={!editable} onClick={() => { if (window.confirm(`删除“${selectedNode.title}”及全部子级？`)) { void deleteTemplateNode(selectedNode.id); setSelectedNodeId(""); } }}><Trash2 className="h-3.5 w-3.5" />删除分支</Button>
            </div>
          </div> : <div className="grid h-full place-items-center p-6 text-center"><div><Braces className="mx-auto mb-2 h-7 w-7 text-muted-foreground" /><p className="text-xs text-muted-foreground">选择一个节点编辑属性与字段。</p></div></div>}
        </aside>
      </> : <div className="grid flex-1 place-items-center text-sm text-muted-foreground">选择或新建一个事件模板</div>}
    </div>
  );
}
