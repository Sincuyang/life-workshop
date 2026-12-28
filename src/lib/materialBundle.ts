import { createId, db } from "../db";
import type {
  ContentFieldDefinition, ContentLibraryItemRecord, EventCategoryRecord, EventTemplateRecord,
  TemplateNodeConfig, TemplateNodeKind, TemplateNodeRecord, TemplateVersionRecord,
} from "../types";

export type MaterialSource = {
  contentLibraryItems: ContentLibraryItemRecord[];
  eventCategories: EventCategoryRecord[];
  eventTemplates: EventTemplateRecord[];
  templateVersions: TemplateVersionRecord[];
  templateNodes: TemplateNodeRecord[];
};
type Scalar = string | number | boolean;
type Field = Omit<ContentFieldDefinition, "id"> & { value?: Scalar };
type Item = {
  kind: "group" | "option"; name: string; description?: string; key?: string;
  fields?: Field[]; archived?: boolean; children?: Item[];
};
type Step = {
  kind: TemplateNodeKind; title: string; config?: TemplateNodeConfig;
  fields?: Field[]; value?: Scalar; children?: Step[];
};
type Workflow = {
  name: string; description?: string; category?: { name: string; color: string }; steps: Step[];
};
const format = "life-workshop.materials" as const;
export type MaterialBundle = { format: typeof format; version: 1; library: Item[]; workflows: Workflow[] };
export const bundleLimit = 2 * 1024 * 1024;

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
function object(value: unknown, keys: string): asserts value is Record<string, unknown> {
  check(value && typeof value === "object" && !Array.isArray(value), "结构中需要一个对象");
  const extra = Object.keys(value).find(k => !keys.split(" ").includes(k));
  check(extra === undefined, "不支持字段 " + extra + "，请检查文件格式");
}
function string(value: unknown, required = false) {
  if (!required && value === undefined) return;
  check(typeof value === "string" && value.length <= 8000 && (!required || value.trim()), "名称或文字为空、类型错误或超过 8000 字");
  check(!/^\s*(data|blob|file|javascript):/i.test(value), "请移除内嵌图片、本地文件或不安全链接");
}
function flag(value: unknown) {
  check(value === undefined || typeof value === "boolean", "开关值必须为 true 或 false");
}
function scalar(value: unknown) {
  if (typeof value !== "boolean" && !Number.isFinite(value)) string(value);
}
function list(value: unknown): unknown[] {
  if (value === undefined) return [];
  check(Array.isArray(value), "分组、字段和步骤应使用数组");
  return value;
}

// The package carries no database keys. Only group aliases are shared across trees.
export function parseMaterialBundle(text: string): MaterialBundle {
  check(text.length <= bundleLimit && new TextEncoder().encode(text).length <= bundleLimit, "结构包不能超过 2 MB");
  let source: unknown;
  try { source = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("JSON 无法解析，请检查双引号、逗号和括号"); }
  object(source, "format version library workflows");
  check(source.format === format && source.version === 1, "请选择 LifeWorkshop 素材结构包 v1，工坊包请到原工坊安装");
  check(Array.isArray(source.library) && Array.isArray(source.workflows), "缺少内容库或工作流数组");
  check(source.library.length + source.workflows.length > 0, "没有可导入的内容");
  const groups = new Set<string>();
  let count = 0;
  function visit(depth: number) {
    check(depth <= 24 && ++count <= 5000, "超过 24 层或 5000 个条目，请拆分结构包");
  }
  function fields(value: unknown) {
    for (const field of list(value)) {
      visit(1);
      object(field, "label type required placeholder value");
      string(field.label, true);
      string(field.placeholder);
      check(["text", "number", "rating", "link", "boolean"].includes(field.type as string), "未知自定义字段类型");
      check(typeof field.required === "boolean", "字段缺少是否必填设置");
      scalar(field.value);
    }
  }
  function item(v: unknown, depth: number) {
    visit(depth);
    object(v, "kind name description fields key archived children");
    string(v.name, true); string(v.description); flag(v.archived); fields(v.fields);
    if (v.kind === "group") {
      string(v.key, true);
      const key = v.key as string;
      check(!groups.has(key), "分组标识重复 " + key);
      groups.add(key);
      for (const child of list(v.children)) item(child, depth + 1);
    } else check(v.kind === "option" && v.key === undefined && !list(v.children).length, "只有分组可以有下级");
  }
  function step(v: unknown, depth: number) {
    visit(depth);
    object(v, "kind title fields config value children");
    string(v.title, true); fields(v.fields); scalar(v.value);
    check(["section", "text", "number", "rating", "link", "choice", "assets"].includes(v.kind as string), "未知模板节点类型");
    check(v.kind !== "assets" || v.value === undefined, "附件节点只允许传递结构");
    const c = v.config ?? {};
    object(c, "description placeholder required multiple allowCustom libraryGroupId");
    string(c.description); string(c.placeholder); flag(c.required); flag(c.multiple); flag(c.allowCustom);
    if (c.libraryGroupId !== undefined) {
      check(v.kind === "choice" && groups.has(c.libraryGroupId as string), "选项来源缺失或类型错误，请连同绑定分组导出");
    }
    for (const child of list(v.children)) step(child, depth + 1);
  }
  for (const root of source.library) item(root, 1);
  for (const flow of source.workflows) {
    visit(1);
    object(flow, "name description category steps");
    string(flow.name, true); string(flow.description);
    if (flow.category !== undefined) {
      object(flow.category, "name color");
      string(flow.category.name, true);
      check(typeof flow.category.color === "string" && /^#[\da-f]{6}$/i.test(flow.category.color), "分类颜色需为六位十六进制色值");
    }
    check(list(flow.steps).length, "工作流至少需要一个步骤");
    for (const child of list(flow.steps)) step(child, 1);
  }
  return source as MaterialBundle;
}

type WithFields = Pick<ContentLibraryItemRecord, "fields" | "values">;
function portableFields(row: WithFields): Field[] {
  return row.fields.map(({ id, label, type, required, placeholder }) => ({
    label, type, required, placeholder, value: row.values[id] as Scalar | undefined,
  }));
}

export function exportMaterialBundle(source: MaterialSource, templateIds: string[], fullLibrary: boolean): string {
  const items = new Map(source.contentLibraryItems.map(i => [i.id, i]));
  const include = new Set<string>();
  const bound = new Set<string>();
  const aliases = new Map<string, string>();
  function bind(id: string) {
    check(items.get(id)?.kind === "group", "工作流引用的分组已失效，请先修复选项来源");
    bound.add(id);
    let current: string | null = id;
    while (current && !include.has(current)) {
      include.add(current);
      const row: ContentLibraryItemRecord | undefined = items.get(current);
      check(row, "内容库分组路径不完整");
      current = row.parentId;
    }
    if (!aliases.has(id)) aliases.set(id, "g" + (aliases.size + 1));
    return aliases.get(id)!;
  }
  const workflows = [...new Set(templateIds)].map(id => {
    const t = source.eventTemplates.find(t => t.id === id && t.status === "active");
    check(t && source.templateVersions.some(v => v.templateId === id && v.id === t.publishedVersionId && v.state === "published"), "所选工作流未发布或已归档");
    const category = source.eventCategories.find(c => c.id === t.categoryId);
    const rows = source.templateNodes.filter(n => n.templateVersionId === t.publishedVersionId);
    let seen = 0;
    function steps(parent: string | null, depth: number): Step[] {
      const nodes = rows.filter(n => n.parentId === parent).sort((a,b) => a.order - b.order);
      return nodes.map(n => {
        check(depth <= 24 && ++seen <= rows.length, "模板层级过深或存在循环");
        const { description, placeholder, multiple, required, allowCustom, libraryGroupId } = n.config;
        return {
          kind: n.kind, title: n.title, fields: portableFields(n),
          value: n.kind === "assets" ? undefined : n.values.value as Scalar | undefined,
          config: { description, placeholder, multiple, required, allowCustom,
            libraryGroupId: n.kind === "choice" && libraryGroupId ? bind(libraryGroupId) : undefined },
          children: steps(n.id, depth + 1),
        };
      });
    }
    const nodes = steps(null, 1);
    check(seen === rows.length, "工作流包含缺失父级或循环节点");
    return { name: t.name, description: t.description, category: category && { name: category.name, color: category.color }, steps: nodes };
  });
  const visited = new Set<string>();
  function library(parent: string | null, all: boolean, depth: number): Item[] {
    return source.contentLibraryItems.filter(i => i.parentId === parent && (all || include.has(i.id)))
      .sort((a,b) => a.sortOrder - b.sortOrder).map(i => {
        check(depth <= 24 && !visited.has(i.id), "内容库过深或存在重复记录");
        visited.add(i.id);
        if (i.kind === "group" && !aliases.has(i.id)) aliases.set(i.id, "g" + (aliases.size + 1));
        return { kind: i.kind, key: aliases.get(i.id), name: i.name, description: i.description,
          archived: i.archived, fields: portableFields(i), children: library(i.id, all || bound.has(i.id), depth + 1) };
      });
  }
  const roots = library(null, fullLibrary, 1);
  check(fullLibrary ? visited.size === items.size : [...include].every(id => visited.has(id)), "内容库包含失效父级或循环引用");
  const text = JSON.stringify({ format, version: 1, library: roots, workflows }, null, 2);
  parseMaterialBundle(text);
  return text;
}

function inflate(fields: Field[] | undefined, value?: Scalar): WithFields {
  const values: Record<string, unknown> = value === undefined ? {} : { value };
  const definitions = (fields ?? []).map(({ value, ...definition }) => {
    const id = createId("field");
    if (value !== undefined) values[id] = value;
    return { ...definition, id };
  });
  return { fields: definitions, values };
}
function fieldSignature(fields: Field[] = []) {
  return JSON.stringify(fields.map(f => [f.label, f.type, f.required, f.placeholder, f.value]));
}

function configSignature(config: TemplateNodeConfig = {}, aliases?: Map<string, string>) {
  const { description, placeholder, required, multiple, allowCustom, libraryGroupId } = config;
  const group = libraryGroupId && aliases ? aliases.get(libraryGroupId) : libraryGroupId;
  return JSON.stringify([description, placeholder, required, multiple, allowCustom, group]);
}

// Compare the issued version only. Drafts, archived templates and previous
// versions must not consume a new workflow that happens to have the same name.
function sameSteps(steps: Step[], nodes: TemplateNodeRecord[], aliases: Map<string, string>) {
  const tree = new Map<string | null, TemplateNodeRecord[]>();
  for (const row of nodes) {
    if (!tree.has(row.parentId)) tree.set(row.parentId, []);
    tree.get(row.parentId)!.push(row);
  }
  let seen = 0;
  function sameBranch(branch: Step[], parent: string | null): boolean {
    const rows = (tree.get(parent) ?? []).sort((a, b) => a.order - b.order);
    return branch.length === rows.length && branch.every((step, index) => {
      const row = rows[index];
      seen++;
      return step.kind === row.kind && step.title === row.title
        && (step.kind === "assets" || step.value === row.values.value)
        && configSignature(step.config, aliases) === configSignature(row.config)
        && fieldSignature(step.fields) === fieldSignature(portableFields(row))
        && sameBranch(step.children ?? [], row.id);
    });
  }
  return sameBranch(steps, null) && seen === nodes.length;
}

export function planMaterialBundle(bundle: MaterialBundle, source: MaterialSource) {
  const stamp = new Date().toISOString();
  const times = { createdAt: stamp, updatedAt: stamp };
  const add: MaterialSource = { contentLibraryItems: [], eventCategories: [], eventTemplates: [], templateVersions: [], templateNodes: [] };
  const aliases = new Map<string, string>();
  const skipped: string[] = [];
  const renamed: string[] = [];
  const existing = new Map<string | null, ContentLibraryItemRecord[]>();
  for (const row of source.contentLibraryItems) {
    if (!existing.has(row.parentId)) existing.set(row.parentId, []);
    existing.get(row.parentId)!.push(row);
  }
  for (const siblings of existing.values()) siblings.sort((a,b) => a.sortOrder - b.sortOrder);

  // Only reuse a matching tree. Never append options to a user's live choice list.
  function matches(i: Item, current: ContentLibraryItemRecord): boolean {
    if (i.kind !== current.kind || (i.description ?? "") !== current.description || Boolean(i.archived) !== current.archived
      || fieldSignature(i.fields) !== fieldSignature(portableFields(current))) return false;
    const rows = existing.get(current.id) ?? [];
    const children = i.children ?? [];
    return rows.length === children.length && children.every((child, index) =>
      child.name === rows[index].name && matches(child, rows[index]));
  }
  function reuse(i: Item, current: ContentLibraryItemRecord) {
    if (i.key) aliases.set(i.key, current.id);
    i.children?.forEach((child, index) => reuse(child, existing.get(current.id)![index]));
  }
  function append(item: Item, parentId: string | null, sortOrder: number) {
    const id = createId("lib");
    if (item.key) aliases.set(item.key, id);
    add.contentLibraryItems.push({ ...times, id, parentId, sortOrder, kind: item.kind, name: item.name,
      description: item.description ?? "", archived: !!item.archived, builtIn: false, ...inflate(item.fields) });
    item.children?.forEach((child, index) => append(child, id, index));
  }
  const roots = existing.get(null) ?? [];
  const names = new Set(roots.map(i => i.name));
  const taken = new Set<string>();
  let position = (roots[roots.length - 1]?.sortOrder ?? -1) + 1;
  let reused = 0;
  for (const item of bundle.library) {
    let name = item.name;
    let number = 1;
    let match: ContentLibraryItemRecord | undefined;
    while (names.has(name)) {
      match = roots.find(row => !taken.has(row.id) && row.name === name && matches(item, row));
      if (match) break;
      name = item.name + "（" + (++number) + "）";
    }
    if (match) {
      taken.add(match.id);
      reuse(item, match);
      reused++;
    } else {
      if (name !== item.name) renamed.push(name);
      names.add(name);
      append({ ...item, name }, null, position++);
    }
  }
  const templates = new Map<string, EventTemplateRecord[]>();
  const published = new Map(source.templateVersions.filter(v => v.state === "published").map(v => [v.id, v.templateId]));
  const byVersion = new Map<string, TemplateNodeRecord[]>();
  for (const t of source.eventTemplates) {
    if (!templates.has(t.name)) templates.set(t.name, []);
    templates.get(t.name)!.push(t);
  }
  for (const n of source.templateNodes) {
    if (!byVersion.has(n.templateVersionId)) byVersion.set(n.templateVersionId, []);
    byVersion.get(n.templateVersionId)!.push(n);
  }
  const renamedWorkflows: string[] = [];
  const categories = new Map(source.eventCategories.map(c => [c.name, c.id]));
  for (const flow of bundle.workflows) {
    const cat = flow.category;
    let name = flow.name;
    let suffix = 1;
    let matched = false;
    while (templates.has(name)) {
      matched = templates.get(name)!.some(t => t.status === "active" && !!t.publishedVersionId
        && published.get(t.publishedVersionId) === t.id && (flow.description ?? "") === t.description
        && (cat ? categories.has(cat.name) && categories.get(cat.name) === t.categoryId : !t.categoryId)
        && sameSteps(flow.steps, byVersion.get(t.publishedVersionId) ?? [], aliases));
      if (matched) break;
      name = flow.name + "（" + (++suffix) + "）";
    }
    if (matched) { skipped.push(name); continue; }
    if (name !== flow.name) renamedWorkflows.push(name);
    if (cat && !categories.has(cat.name)) {
      const id = createId("cat");
      categories.set(cat.name, id);
      add.eventCategories.push({ ...times, id, ...cat, builtIn: false, sortOrder: categories.size - 1 });
    }
    const id = createId("tpl"), version = createId("tplv");
    const template: EventTemplateRecord = { ...times, id, name, description: flow.description ?? "",
      status: "active", categoryId: cat && categories.get(cat.name), builtIn: false,
      publishedVersionId: version, draftVersionId: version };
    add.eventTemplates.push(template);
    templates.set(name, [template]);
    published.set(version, id);
    const start = add.templateNodes.length;
    add.templateVersions.push({ ...times, id: version, templateId: id, version: 1, state: "published", publishedAt: stamp });
    function branch(steps: Step[], parentId: string | null) {
      steps.forEach((step, order) => {
        const id = createId("tn"), config = { ...step.config };
        if (config.libraryGroupId) {
          const group = aliases.get(config.libraryGroupId);
          check(group, "工作流缺少选项分组");
          config.libraryGroupId = group;
        }
        add.templateNodes.push({ ...times, id, templateVersionId: version, parentId, order, config,
          title: step.title, kind: step.kind, ...inflate(step.fields, step.value) });
        branch(step.children ?? [], id);
      });
    }
    branch(flow.steps, null);
    byVersion.set(version, add.templateNodes.slice(start));
  }
  const groups = add.contentLibraryItems.filter(i => i.kind === "group").length;
  const summary = { groups, options: add.contentLibraryItems.length - groups, categories: add.eventCategories.length,
    workflows: add.eventTemplates.map(t => t.name), skipped, reused, renamed, renamedWorkflows };
  return { add, summary };
}

export function importMaterialBundle(text: string, preview: ReturnType<typeof planMaterialBundle>["summary"]) {
  const bundle = parseMaterialBundle(text);
  const tables = [db.contentLibraryItems, db.eventCategories, db.eventTemplates, db.templateVersions, db.templateNodes];
  return db.transaction("rw", tables, async () => {
    const [contentLibraryItems, eventCategories, eventTemplates, templateVersions, templateNodes] = await Promise.all([
      db.contentLibraryItems.toArray(), db.eventCategories.toArray(), db.eventTemplates.toArray(),
      db.templateVersions.toArray(), db.templateNodes.toArray(),
    ]);
    const { add, summary } = planMaterialBundle(bundle, { contentLibraryItems, eventCategories, eventTemplates, templateNodes, templateVersions });
    check(JSON.stringify(summary) === JSON.stringify(preview), "资料已变动，请刷新后重新预览");
    check(add.contentLibraryItems.length + add.eventTemplates.length > 0, "已存在全部内容，无需重复导入");
    await db.contentLibraryItems.bulkAdd(add.contentLibraryItems);
    await db.eventCategories.bulkAdd(add.eventCategories);
    await db.eventTemplates.bulkAdd(add.eventTemplates);
    await db.templateVersions.bulkAdd(add.templateVersions);
    await db.templateNodes.bulkAdd(add.templateNodes);
    return summary;
  });
}

function preset(name: string, category: string, color: string, groups: [string, string[]][], prompt: string) {
  const library: Item[] = groups.map(([title, options], index) => ({
    kind: "group", name: title, key: "g" + index,
    children: options.map(name => ({ kind: "option", name })),
  }));
  const steps: Step[] = library.map(item => ({
    kind: "choice", title: item.name, config: { libraryGroupId: item.key, multiple: true, allowCustom: true },
  }));
  steps.push({ kind: "text", title: "补充说明", config: { placeholder: prompt } }, { kind: "assets", title: "参考照片" });
  const bundle: MaterialBundle = { format, version: 1,
    library: [{ kind: "group", key: "root", name, children: library }],
    workflows: [{ name, description: prompt, category: { name: category, color }, steps }],
  };
  return { name, labels: library.map(i => i.name), text: JSON.stringify(bundle, null, 2) };
}

export const materialPresets = [
  preset("摄影计划", "摄影", "#566A91", [
    ["服装准备", ["浅色衬衫", "针织外套", "长裙", "运动鞋", "备用造型"]],
    ["地点选择", ["老城街巷", "河岸步道", "室内影棚", "山野草地"]],
    ["拍摄清单", ["环境全景", "半身人像", "逆光轮廓", "局部特写", "收工合影"]],
    ["器材检查", ["相机与镜头", "备用电池", "存储卡", "反光板"]],
  ], "记录集合时间、想要的光线和备用场地"),
  preset("旅行准备", "旅行", "#116C5D", [
    ["交通方式", ["高铁", "飞机", "自驾", "徒步"]],
    ["行李清单", ["证件", "换洗衣物", "充电器", "常用药"]],
    ["每日行程", ["看日出", "逛市集", "参观博物馆", "尝当地菜"]],
  ], "写下出发时间、住宿地点和每日预算"),
  preset("周末聚餐", "美食", "#A36436", [
    ["聚会地点", ["家里", "餐馆", "户外野餐"]],
    ["菜单安排", ["开胃小菜", "时令蔬菜", "主菜", "甜点", "饮品"]],
    ["行前确认", ["确认人数", "询问忌口", "预订座位", "准备餐具"]],
  ], "记录到场时间、分工和需要注意的饮食偏好"),
];
