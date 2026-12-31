import type { CaptureMetadata } from "./import/metadata";
import type { AssetRecord, AssetReference } from "../../types";

interface RecordBase {
  id: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  deletedAt?: string;
  purgedAt?: string;
}

interface Container extends RecordBase {
  workspaceId: string;
  name: string;
  description?: string;
  sortKey: string;
}

export interface AlbumRule {
  kind: "smart" | "timeline";
  timelineId?: string;
  media?: "image" | "video";
  from?: string;
  to?: string;
  category?: string;
  tag?: string;
}
const dayKey = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= "0001-01-01" &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
export function validAlbumRule(rule: AlbumRule) {
  if (!rule || !["smart","timeline"].includes(rule.kind)) return false;
  const keys = rule.kind === "timeline" ? ["kind","timelineId"] : ["kind","media","from","to","category","tag"];
  if (Object.entries(rule).some(([k,v]) => v !== undefined && (!keys.includes(k) || typeof v !== "string" || !v.trim()))) return false;
  if (rule.kind === "timeline") return !!rule.timelineId;
  return (!rule.media || ["image","video"].includes(rule.media)) &&
    (!rule.from || dayKey(rule.from)) && (!rule.to || dayKey(rule.to)) &&
    (!rule.from || !rule.to || rule.from <= rule.to);
}
export function matchesAlbumRule(asset: MediaAsset, rule: AlbumRule) {
  if (rule.kind !== "smart" || (asset.kind !== "image" && asset.kind !== "video")) return false;
  const day = asset.captureDay;
  if ((rule.from || rule.to) && (!day || asset.timeSource === "unknown" || !dayKey(day) ||
      (rule.from && day < rule.from) || (rule.to && day > rule.to))) return false;
  return (!rule.media || asset.kind === rule.media) &&
    (!rule.category || asset.category === rule.category) &&
    (!rule.tag || (Array.isArray(asset.tags) &&
      asset.tags.some(tag => typeof tag === "string" && normalizeTag(tag) === normalizeTag(rule.tag!))));
}
export interface Album extends Container {
  rule?: AlbumRule;
  coverAssetId?: string;
  sortMode: "manual" | "capture";
}
export interface Timeline extends Container {
  defaultViewId?: string;
  defaultPresentationId?: string;
}
export interface Tag extends RecordBase {
  scopeKey: "global";
  displayName: string;
  normalizedName: string;
  color?: string;
}
interface Link extends RecordBase { removedAt?: string }
export interface AlbumAsset extends Link {
  albumId: string; assetId: string; sortKey: string; caption?: string;
  excluded?: true;
  /** An exclusion that has never been an actual membership or access grant. */
  ruleOnly?: true;
  /** Read projection only. Never serialized or used as a persistent reference. */
  automatic?: true;
}
export interface TimelineEventLink extends Link { timelineId: string; eventId: string; sortKey: string }
export interface TimelineAlbum extends Link { timelineId: string; albumId: string; sortKey: string; label?: string }
export interface TagRelation extends Link {
  tagId: string;
  targetType: "asset" | "event" | "timeline" | "album";
  targetId: string;
}

// Old rows intentionally have no inferred capture time, hash or canonical key.
export interface MediaAsset extends AssetRecord, CaptureMetadata {
  contentHash?: string;
  byteRevision?: number;
}
export interface EventAsset extends AssetReference { directKey?: [string, string]; sortKey?: string }

export interface MemoryData {
  albums: Album[];
  timelines: Timeline[];
  tags: Tag[];
  albumAssets: AlbumAsset[];
  timelineEvents: TimelineEventLink[];
  timelineAlbums: TimelineAlbum[];
  tagRelations: TagRelation[];
}
export const stores = {
  albums: "id,[workspaceId+sortKey],[workspaceId+updatedAt],coverAssetId",
  timelines: "id,[workspaceId+sortKey],[workspaceId+updatedAt]",
  tags: "id,&[scopeKey+normalizedName]",
  albumAssets: "id,&[albumId+assetId],[albumId+sortKey],assetId",
  timelineEvents: "id,&[timelineId+eventId],[timelineId+sortKey],eventId",
  timelineAlbums: "id,&[timelineId+albumId],[timelineId+sortKey],albumId",
  tagRelations: "id,&[tagId+targetType+targetId],[targetType+targetId],[tagId+targetType]",
} satisfies Record<keyof MemoryData, string>;
export const memoryNames = Object.keys(stores) as (keyof MemoryData)[];
export const normalizeTag = (name: string) => name.trim().normalize("NFC").toLowerCase();
export const active = (row: { deletedAt?: string; purgedAt?: string; removedAt?: string }) =>
  !row.deletedAt && !row.purgedAt && !row.removedAt;
