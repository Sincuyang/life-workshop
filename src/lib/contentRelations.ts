import type {
  AssetRecord, AssetReference, CollectionRecord, ContentLibraryItemRecord, ContentRelation,
  EventContentNode, ImportantEventRecord, PresentationRecord, TimelineEvent, WorkspaceRecord,
} from "../types";
import type { ExploreStudioWork, ExploreThemeView } from "./exploreRepository";
import { findSettingsAssetUsage } from "./assetUsage";

export const kindLabels = {
  event: "事件", asset: "素材", theme: "探索主题", work: "画布作品", plan: "重要日程",
  collection: "栏目", workspace: "工作空间", option: "内容库", scheme: "展示方案",
};
export type RelationKind = keyof typeof kindLabels;
export type RelationNode = {
  key: string; kind: RelationKind; id: string; title: string; detail: string;
  status: "active" | "archived" | "recycled" | "missing";
  collectionId?: string;
};
export type RelationInput = {
  workspace: WorkspaceRecord; collections: CollectionRecord[]; events: TimelineEvent[];
  assets: AssetRecord[]; assetRefs: AssetReference[]; contentRelations: ContentRelation[];
  importantEvents: ImportantEventRecord[]; contentLibraryItems: ContentLibraryItemRecord[];
  eventContentNodes: EventContentNode[]; presentations: PresentationRecord[];
  themes: ExploreThemeView[]; works: ExploreStudioWork[];
};

export const relationKey = (kind: RelationKind, id: string, collection?: string) =>
  kind === "work" ? JSON.stringify([kind, collection ?? "", id]) : kind + ":" + id;

type Edge = { from: string; to: string; labels: Set<string>; ownership: boolean };
type Links = { sources: Map<string, Edge>; uses: Map<string, Edge> };
export type RelationGraph = { nodes: Map<string, RelationNode>; links: Map<string, Links> };
const meanings: Record<ContentRelation["relationType"], string> = {
  related: "关联", participates: "参与", belongs: "归属", evidence: "佐证", place: "地点", outcome: "成果",
};

// Read-only projection. An edge points from the referenced content to its user.
// The same work ID in another collection identifies a different work.
export function buildRelations(input: RelationInput): RelationGraph {
  const { workspace, assets, contentLibraryItems, eventContentNodes } = input;
  const nodes = new Map<string, RelationNode>();
  const links = new Map<string, Links>();
  const key = relationKey;
  function add(kind: RelationKind, id: string, title: string, detail: string,
    status: RelationNode["status"] = "active", collectionId?: string) {
    const k = key(kind, id, collectionId);
    nodes.set(k, { key: k, kind, id, title: title || "未命名" + kindLabels[kind], detail, status, collectionId });
    links.set(k, { sources: new Map(), uses: new Map() });
    return k;
  }
  function edge(from: string, to: string, label: string, ownership = false) {
    if (from === to || !links.has(from) || !links.has(to)) return;
    const line = links.get(from)!.uses.get(to);
    if (line) {
      line.labels.add(label);
      line.ownership &&= ownership;
    } else {
      const newEdge = { from, to, labels: new Set([label]), ownership };
      links.get(from)!.uses.set(to, newEdge);
      links.get(to)!.sources.set(from, newEdge);
    }
  }
  // Scope-sensitive parents must already be authorized. Never disclose a missing target's ID or cached title.
  function ref(kind: RelationKind, id: string, owner: string, label: string, collectionId?: string) {
    if (!id || typeof id !== "string" || !nodes.has(owner)) return;
    const k = key(kind, id, collectionId);
    if (!nodes.has(k)) add(kind, id, "不可用的" + kindLabels[kind], "原件已移除或不在当前工作空间", "missing", collectionId);
    edge(k, owner, label);
  }

  const root = add("workspace", workspace.id, workspace.name, "当前关系范围");
  const collections = new Map(input.collections.filter(c => c.workspaceId === workspace.id).map(c => [c.id, c]));
  for (const c of collections.values()) {
    const owner = add("collection", c.id, c.name, workspace.name);
    edge(owner, root, "所属工作空间", true);
  }
  const events = input.events.filter(e => e.collectionId && collections.has(e.collectionId)
    && (!e.workspaceId || e.workspaceId === workspace.id));
  const allowed = new Set(events.map(event => event.id));
  for (const event of events) {
    const k = add("event", event.id, event.title, event.date + " · " + collections.get(event.collectionId!)!.name,
      "active", event.collectionId);
    edge(k, key("collection", event.collectionId!), "所属栏目", true);
  }
  for (const asset of assets) add("asset", asset.id, asset.name, asset.category || "未分类");
  for (const plan of input.importantEvents) add("plan", plan.id, plan.title, plan.startDate);
  const works = input.works.filter(w => collections.has(w.collectionId));
  for (const work of works) {
    const workId = add("work", work.id, work.name, collections.get(work.collectionId)!.name, "active", work.collectionId);
    edge(workId, key("collection", work.collectionId), "所属栏目", true);
  }
  for (const item of contentLibraryItems) {
    add("option", item.id, item.name, item.kind === "group" ? "分组" : "可复用选项", item.archived ? "archived" : "active");
  }
  for (const item of contentLibraryItems) {
    if (item.parentId) edge(key("option", item.id), key("option", item.parentId), "所属分组", true);
  }
  for (const event of events) {
    const owner = key("event", event.id);
    if (event.coverAssetId) ref("asset", event.coverAssetId, owner, "封面");
    if (event.studioId) ref("work", event.studioId, owner, "作品摘要", event.collectionId);
  }
  const knownEvents = new Set(input.events.map(e => e.id));
  const content = new Map(eventContentNodes.map(n => [n.id, n]));
  for (const link of input.assetRefs) {
    if (link.targetType === "libraryItem" && link.targetId) {
      const option = key("option", link.targetId);
      if (nodes.has(option)) ref("asset", link.assetId, option, "参考素材");
      continue;
    }
    // An event in a different workspace is not evidence of a deletion.
    if (!allowed.has(link.eventId)) {
      if (link.eventId && !knownEvents.has(link.eventId) && nodes.has(key("asset", link.assetId))) {
        addMissingEvent(link.eventId);
        edge(key("asset", link.assetId), key("event", link.eventId), "历史附件");
      }
      continue;
    }
    const owner = key("event", link.eventId);
    if (link.targetType === "contentNode") {
      const field = content.get(link.targetId ?? "");
      if (field?.eventId !== link.eventId) continue;
      ref("asset", link.assetId, owner, "内容字段 · " + field.title);
    } else ref("asset", link.assetId, owner, "附件");
  }
  function addMissingEvent(id: string) {
    if (!nodes.has(key("event", id))) add("event", id, "不可用的事件", "历史附件的事件已移除", "missing");
  }
  for (const field of eventContentNodes) {
    if (!allowed.has(field.eventId)) continue;
    for (const choice of field.selections ?? []) {
      if (choice.libraryItemId) ref("option", choice.libraryItemId, key("event", field.eventId), "选择字段 · " + field.title);
    }
  }
  for (const relation of input.contentRelations) {
    if (!allowed.has(relation.sourceEventId)) continue;
    ref(relation.targetType, relation.targetId, key("event", relation.sourceEventId), meanings[relation.relationType] ?? "关联");
  }
  for (const work of works) {
    const owner = key("work", work.id, work.collectionId);
    if (!Array.isArray(work.cards)) continue;
    for (const card of work.cards) {
      if (!card) continue;
      const label = typeof card.title === "string" && card.title ? " · " + card.title : "";
      const src = card.source;
      if (src?.type === "event" || src?.type === "asset") ref(src.type, src.id, owner, "引用卡片" + label);
      if (src?.type === "board") ref("work", src.id, owner, "作品引用" + label, work.collectionId);
      if (card.destination) ref("work", card.destination, owner, "作品跳转" + label, work.collectionId);
      if (Array.isArray(card.fileIds)) for (const file of card.fileIds) ref("asset", file, owner, "附件" + label);
      const options = (card as { materialIds?: string[] }).materialIds;
      if (Array.isArray(options)) for (const id of options) ref("option", id, owner, "素材选项" + label);
    }
  }
  for (const scheme of input.presentations) add("scheme", scheme.id, scheme.name, "展示方案");
  for (const [asset, usages] of findSettingsAssetUsage([], input.presentations)) {
    for (const usage of usages) ref("asset", asset, key("scheme", usage.key.slice("presentation:".length)), usage.label);
  }
  for (const theme of input.themes) {
    if (theme.workspaceId !== workspace.id) continue;
    const owner = add("theme", theme.id, theme.name, workspace.name,
      theme.deletedAt ? "recycled" : theme.archivedAt ? "archived" : "active");
    if (theme.cover) ref(theme.cover.kind, theme.cover.id, owner, "主题封面", theme.cover.collectionId);
    for (const member of theme.members) ref(member.kind, member.id, owner, "主题成员", member.collectionId);
  }
  return { nodes, links };
}

export type Neighbor = {
  node: RelationNode;
  direction: keyof Links;
  reasons: string[];
  via: RelationNode[];
};

// One hop plus same-direction usage through one live record. Do not infer a relation
// from shared ownership or chain through an archived, recycled or inaccessible source.
export function relationNeighborhood(graph: RelationGraph, center: string) {
  const around = graph.links.get(center);
  const result: Neighbor[] = [];
  if (!around || graph.nodes.get(center)?.status !== "active") return result;
  for (const direction of ["sources", "uses"] as const) {
    const section = new Map<string, Neighbor>();
    for (const [k, link] of around[direction]) {
      section.set(k, { node: graph.nodes.get(k)!, direction, reasons: [...link.labels], via: [] });
    }
    for (const [k, link] of around[direction]) {
      const middle = graph.nodes.get(k)!;
      if (link.ownership || middle.status !== "active") continue;
      for (const [target, next] of graph.links.get(k)![direction]) {
        if (target === center || next.ownership || around[direction].has(target)) continue;
        const node = graph.nodes.get(target)!;
        if (node.status !== "active") continue;
        let item = section.get(target);
        if (!item) {
          item = { node, direction, reasons: [], via: [] };
          section.set(target, item);
        }
        item.via.push(middle);
      }
    }
    result.push(...section.values());
  }
  return result;
}

