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

export interface Album extends Container {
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
export interface AlbumAsset extends Link { albumId: string; assetId: string; sortKey: string; caption?: string }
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
