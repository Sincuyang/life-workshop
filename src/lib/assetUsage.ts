import type { PresentationRecord, ExploreMembershipStoredRecord, ExploreThemeStoredRecord, SettingRecord } from "../types";

export interface AssetUsage {
  key: string;
  label: string;
  kind: "canvas" | "art" | "explore";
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

export function findSettingsAssetUsage(settings: readonly SettingRecord[], presentations: readonly PresentationRecord[] = []) {
  const usage = new Map<string, AssetUsage[]>();
  for (const { id, name, display } of presentations) {
    const ref = { key: "presentation:" + id, kind: "art" as const };
    const label = "展示方案「" + name + "」";
    const background = { ...ref, label: label + " · 背景照片" };
    const node = { ...ref, label: label + " · 节点照片" };
    if (display?.background?.type === "image") addUsage(usage, display.background.imageAssetId, background);
    addUsage(usage, display?.art?.photo, background);
    addUsage(usage, display?.art?.node?.asset, node);
    for (const patch of Object.values(display?.art?.overrides ?? {})) addUsage(usage, patch?.asset, node);
  }
  for (const setting of settings) {
    if (setting.key.startsWith("studio.v1.") && Array.isArray(setting.value)) {
      for (const project of setting.value) {
        if (!isRecord(project) || !Array.isArray(project.cards)) continue;
        const board = typeof project.name === "string" && project.name ? project.name : "未命名作品";
        for (const card of project.cards) {
          if (!isRecord(card)) continue;
          const title = typeof card.title === "string" && card.title ? card.title : "未命名";
          if (isRecord(card.source) && card.source.type === "asset") {
            addUsage(usage, card.source.id, { key: setting.key, label: `主题画布「${board}」· 卡片「${title}」`, kind: "canvas" });
          }
          if (Array.isArray(card.fileIds)) {
            for (const id of card.fileIds) addUsage(usage, id, { key: setting.key, label: `主题画布「${board}」· 附件「${title}」`, kind: "canvas" });
          }
        }
      }
    }
    if (setting.key.startsWith("axis.art.v1.") && isRecord(setting.value) && Array.isArray(setting.value.list)) {
      for (const scheme of setting.value.list) {
        if (!isRecord(scheme) || !isRecord(scheme.art)) continue;
        const name = typeof scheme.name === "string" && scheme.name ? scheme.name : "未命名方案";
        const art = scheme.art;
        addUsage(usage, art.photo, { key: setting.key, label: `时间轴设计「${name}」· 背景照片`, kind: "art" });
        if (isRecord(art.node)) addUsage(usage, art.node.asset, { key: setting.key, label: `时间轴设计「${name}」· 节点照片`, kind: "art" });
        if (isRecord(art.overrides)) {
          for (const patch of Object.values(art.overrides)) {
            if (isRecord(patch)) addUsage(usage, patch.asset, { key: setting.key, label: `时间轴设计「${name}」· 节点照片`, kind: "art" });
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
): Map<string, AssetUsage[]> {
  const usage = new Map<string, AssetUsage[]>();
  const themeNames = new Map<string, string>();
  for (const theme of themes) {
    if (!("name" in theme) || !theme.name || theme.purgedAt) continue;
    themeNames.set(theme.id, theme.name);
    if (theme.cover?.targetType === "asset") {
      addUsage(usage, theme.cover.targetId, { key: `explore-cover:${theme.id}`, label: `探索主题「${theme.name}」· 封面`, kind: "explore" });
    }
  }
  for (const membership of memberships) {
    if (!("relationKey" in membership) || membership.removedAt || membership.purgedAt || membership.targetType !== "asset") continue;
    const name = themeNames.get(membership.themeId);
    if (!name) continue;
    addUsage(usage, membership.targetId, { key: `explore-member:${membership.id}`, label: `探索主题「${name}」· 直接成员`, kind: "explore" });
  }
  return usage;
}
