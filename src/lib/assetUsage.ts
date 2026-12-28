import type { PresentationRecord, ExploreMembershipStoredRecord, ExploreThemeStoredRecord, SettingRecord } from "../types";

export interface AssetUsage {
  key: string;
  label: string;
  kind: "canvas" | "art" | "explore" | "event" | "contentNode" | "libraryItem" | "album" | "tag" | "invalid";
  objectId?: string;
  cover?: boolean;
  attached?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function addUsage(usage: Map<string, AssetUsage[]>, assetId: unknown, item: AssetUsage) {
  if (typeof assetId !== "string" || !assetId) return;
  const list = usage.get(assetId) ?? [];
  if (!list.some((entry) => entry.key === item.key && entry.label === item.label && entry.kind === item.kind)) list.push(item);
  usage.set(assetId, list);
}

export function findSettingsAssetUsage(settings: readonly SettingRecord[], presentations: readonly PresentationRecord[] = [], detailed = false) {
  const usage = new Map<string, AssetUsage[]>();
  for (const { id, name, display } of presentations) {
    if (detailed && display != null && !isRecord(display)) throw Error("展示方案引用不可读");
    const ref = { key: "presentation:" + id, objectId: id, kind: "art" as const };
    const label = "展示方案「" + name + "」";
    const background = { ...ref, label: label + " · 背景照片" };
    const node = { ...ref, label: label + " · 节点照片" };
    if (display?.background?.type === "image") addUsage(usage, display.background.imageAssetId, background);
    addUsage(usage, display?.art?.photo, background);
    addUsage(usage, display?.art?.node?.asset, node);
    for (const [target, patch] of Object.entries(display?.art?.overrides ?? {}))
      addUsage(usage, patch?.asset, detailed ? { ...node, key: ref.key + ":override:" + target, label: label + " · 指定节点照片 " + target } : node);
  }
  for (const setting of settings) {
    if (detailed && setting.key.startsWith("studio.v1.") && !Array.isArray(setting.value)) throw Error("作品引用不可读");
    if (detailed && setting.key.startsWith("axis.art.v1.") && (!isRecord(setting.value) || !Array.isArray(setting.value.list))) throw Error("艺术轴引用不可读");
    if (setting.key.startsWith("studio.v1.") && Array.isArray(setting.value)) {
      for (const [i, project] of setting.value.entries()) {
        if (detailed && (!isRecord(project) || !Array.isArray(project.cards))) throw Error("画布引用不可读");
        if (!isRecord(project) || !Array.isArray(project.cards)) continue;
        const board = typeof project.name === "string" && project.name ? project.name : "未命名作品";
        for (const [j, card] of project.cards.entries()) {
          if (detailed && (!isRecord(card) || (card.fileIds != null && !Array.isArray(card.fileIds)))) throw Error("卡片引用不可读");
          const objectId = String(project.id ?? i);
          const key = detailed ? JSON.stringify([setting.key, objectId, card?.id ?? j]) : setting.key;
          if (!isRecord(card)) continue;
          const title = typeof card.title === "string" && card.title ? card.title : "未命名";
          if (isRecord(card.source) && card.source.type === "asset") {
            addUsage(usage, card.source.id, { key, objectId, label: `主题画布「${board}」· 卡片「${title}」`, kind: "canvas" });
          }
          if (Array.isArray(card.fileIds)) {
            for (const id of card.fileIds) addUsage(usage, id, { key, objectId, label: `主题画布「${board}」· 附件「${title}」`, kind: "canvas" });
          }
        }
      }
    }
    if (setting.key.startsWith("axis.art.v1.") && isRecord(setting.value) && Array.isArray(setting.value.list)) {
      for (const [i, scheme] of setting.value.list.entries()) {
        if (detailed && (!isRecord(scheme) || !isRecord(scheme.art))) throw Error("艺术方案引用不可读");
        if (!isRecord(scheme) || !isRecord(scheme.art)) continue;
        const name = typeof scheme.name === "string" && scheme.name ? scheme.name : "未命名方案";
        const art = scheme.art;
        const objectId = String(scheme.id ?? i);
        const key = detailed ? JSON.stringify([setting.key, objectId]) : setting.key;
        addUsage(usage, art.photo, { key, objectId, label: `时间轴设计「${name}」· 背景照片`, kind: "art" });
        if (isRecord(art.node)) addUsage(usage, art.node.asset, { key, objectId, label: `时间轴设计「${name}」· 节点照片`, kind: "art" });
        if (isRecord(art.overrides)) {
          for (const [target, patch] of Object.entries(art.overrides)) {
            if (isRecord(patch)) addUsage(usage, patch.asset, { key: detailed ? key + ":override:" + target : key, objectId, label: `时间轴设计「${name}」· 节点照片` + (detailed ? " " + target : ""), kind: "art" });
          }
        }
      }
    }
  }
  return usage;
}

/**
 * Explore references are usage, not ownership. Retained themes (including
 * archived or recycled ones) protect the original asset/Blob from destructive
 * cleanup. A purged theme or a removed membership no longer protects it.
 */
export function findExploreAssetUsage(
  themes: readonly ExploreThemeStoredRecord[],
  memberships: readonly ExploreMembershipStoredRecord[],
  protectUnresolved = false,
): Map<string, AssetUsage[]> {
  const usage = new Map<string, AssetUsage[]>();
  const themeNames = new Map<string, string>();
  const purged = new Set<string>();
  for (const theme of themes) {
    if (theme.purgedAt) { purged.add(theme.id); continue; }
    if (protectUnresolved && !("name" in theme)) throw Error("主题封面引用不可读");
    if (!("name" in theme) || (!theme.name && !protectUnresolved)) continue;
    themeNames.set(theme.id, theme.name || "名称不可用");
    if (theme.cover?.targetType === "asset") {
      addUsage(usage, theme.cover.targetId, { objectId: theme.id, key: `explore-cover:${theme.id}`, label: `探索主题「${theme.name}」· 封面`, kind: "explore" });
    }
  }
  for (const membership of memberships) {
    if (protectUnresolved && !membership.purgedAt && !("relationKey" in membership)) throw Error("主题成员引用不可读");
    if (!("relationKey" in membership) || membership.removedAt || membership.purgedAt || membership.targetType !== "asset") continue;
    const name = themeNames.get(membership.themeId);
    if (!name) {
      if (protectUnresolved && !purged.has(membership.themeId)) addUsage(usage, membership.targetId,
        {key: "unresolved:" + membership.id, kind: "invalid", objectId: membership.themeId, label: "主题来源暂不可用"});
      continue;
    }
    addUsage(usage, membership.targetId, { objectId: membership.themeId, key: `explore-member:${membership.id}`, label: `探索主题「${name}」· 直接成员`, kind: "explore" });
  }
  return usage;
}
