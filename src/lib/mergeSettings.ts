import type { SettingRecord } from "../types";
import type { Board, Card, Source } from "./studio";
import type { Art, ArtNode } from "./axisArt";
import type { Person } from "./bonds";
import type { Install, Shelf } from "./market";

type Project = Board & { id: string };
type ProjectMaps = MergeSettingMaps & { people: ReadonlyMap<string, string> };

export interface MergeSettingMaps {
  collections: ReadonlyMap<string, string>;
  events: ReadonlyMap<string, string>;
  assets: ReadonlyMap<string, string>;
  important: ReadonlyMap<string, string>;
  categories: ReadonlyMap<string, string>;
  templates: ReadonlyMap<string, string>;
}

export interface ExistingMergeSettings {
  lifeBirthday?: unknown;
  market?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function remapSource(source: Source | undefined, maps: ProjectMaps): Source | undefined {
  if (!source) return source;
  if (source.type === "board") return source;
  const mapped = source.type === "event" ? maps.events : source.type === "asset" ? maps.assets : source.type === "person" ? maps.people : undefined;
  if (!mapped) return undefined;
  const id = mapped.get(source.id);
  return id ? { ...source, id } : undefined;
}

function remapCard(card: Card, maps: ProjectMaps): Card {
  const { source, fileIds, ...rest } = card;
  const next = { ...rest } as Card;
  const mappedSource = remapSource(source, maps);
  if (mappedSource) next.source = mappedSource;
  if (fileIds) {
    const mappedFiles = fileIds.flatMap((id) => {
      const mapped = maps.assets.get(id);
      return mapped ? [mapped] : [];
    });
    if (mappedFiles.length) next.fileIds = mappedFiles;
  }
  return next;
}

function remapProjects(value: unknown, maps: ProjectMaps) {
  const boardIds = new Set<string>();
  if (!Array.isArray(value)) return { projects: [] as Project[], boardIds };
  const projects = value.filter(isRecord).map((project) => {
    if (typeof project.id === "string") boardIds.add(project.id);
    const cards = Array.isArray(project.cards) ? project.cards.filter(isRecord).map((card) => remapCard(card as unknown as Card, maps)) : project.cards;
    return { ...project, cards } as unknown as Project;
  });
  return { projects, boardIds };
}

function remapNode<T extends Partial<ArtNode>>(node: T, maps: MergeSettingMaps): T {
  if (typeof node.asset !== "string" || !node.asset) return { ...node };
  const mapped = maps.assets.get(node.asset);
  if (mapped) return { ...node, asset: mapped };
  const { asset: _removed, ...rest } = node;
  return rest as T;
}

function remapArt(art: Art, maps: MergeSettingMaps): Art {
  const overrides: Record<string, Partial<ArtNode>> = {};
  for (const [oldId, patch] of Object.entries(art.overrides ?? {})) {
    if (!isRecord(patch)) continue;
    const id = maps.events.get(oldId) ?? maps.important.get(oldId);
    if (id) overrides[id] = remapNode(patch as Partial<ArtNode>, maps);
  }
  const photo = typeof art.photo === "string" ? maps.assets.get(art.photo) ?? "" : "";
  return { ...art, photo, node: remapNode(art.node, maps), overrides };
}

function remapArtLibrary(value: unknown, maps: MergeSettingMaps): unknown {
  if (!isRecord(value) || !Array.isArray(value.list)) return undefined;
  const list = value.list.filter(isRecord).map((scheme) => ({ ...scheme, art: isRecord(scheme.art) ? remapArt(scheme.art as unknown as Art, maps) : scheme.art }));
  return { ...value, list };
}

function mergeMarket(existingValue: unknown, incomingValue: unknown, maps: MergeSettingMaps, now: string, makeId: (prefix: string) => string): Shelf {
  const existing = isRecord(existingValue) ? existingValue : {};
  const incoming = isRecord(incomingValue) ? incomingValue : {};
  const stars = [...(Array.isArray(existing.stars) ? existing.stars : [])] as Shelf["stars"];
  const starNames = new Set(stars.flatMap((star) => isRecord(star) && typeof star.name === "string" ? [star.name] : []));
  for (const star of Array.isArray(incoming.stars) ? incoming.stars : []) {
    if (!isRecord(star) || typeof star.name !== "string" || starNames.has(star.name)) continue;
    starNames.add(star.name);
    stars.push(star as unknown as Shelf["stars"][number]);
  }
  const packs = [...(Array.isArray(existing.packs) ? existing.packs : [])] as Install[];
  for (const raw of Array.isArray(incoming.packs) ? incoming.packs : []) {
    if (!isRecord(raw) || !isRecord(raw.pack)) continue;
    const cats = (Array.isArray(raw.cats) ? raw.cats : []).flatMap((id) => {
      const mapped = typeof id === "string" ? maps.categories.get(id) : undefined;
      return mapped ? [mapped] : [];
    });
    const templates = (Array.isArray(raw.templates) ? raw.templates : []).flatMap((id) => {
      const mapped = typeof id === "string" ? maps.templates.get(id) : undefined;
      return mapped ? [mapped] : [];
    });
    const icons = (Array.isArray(raw.icons) ? raw.icons : []).flatMap((icon) => {
      if (!isRecord(icon) || typeof icon.categoryId !== "string") return [];
      const categoryId = maps.categories.get(icon.categoryId);
      return categoryId ? [{ ...icon, id: makeId("icon"), categoryId }] : [];
    });
    packs.push({ ...raw, id: makeId("install"), icons, cats, templates, stamp: now } as unknown as Install);
  }
  return { stars, packs };
}

export function buildMergedSettings(
  payloadSettings: SettingRecord[],
  maps: MergeSettingMaps,
  existing: ExistingMergeSettings,
  now: string,
  makeId: (prefix: string) => string,
) {
  const byKey = new Map(payloadSettings.map((item) => [item.key, item.value]));
  const personIds = new Map<string, string>();
  const boardIds = new Set<string>();
  const settings: SettingRecord[] = [];

  for (const [oldCollection, newCollection] of maps.collections) {
    const peopleKey = "people:" + oldCollection;
    if (byKey.has(peopleKey)) {
      const raw = byKey.get(peopleKey);
      if (Array.isArray(raw)) {
        const people = raw.filter(isRecord).map((item) => {
          const oldId = typeof item.id === "string" ? item.id : "";
          let id = oldId ? personIds.get(oldId) : undefined;
          if (!id) {
            id = makeId("person");
            if (oldId) personIds.set(oldId, id);
          }
          return { ...item, id } as unknown as Person;
        });
        settings.push({ key: "people:" + newCollection, value: people });
      }
    }
    const profile = byKey.get("profile:" + oldCollection);
    if (profile !== undefined) settings.push({ key: "profile:" + newCollection, value: profile });
  }

  for (const [oldCollection, newCollection] of maps.collections) {
    const studio = byKey.get("studio.v1." + oldCollection);
    if (studio !== undefined) {
      const remapped = remapProjects(studio, { ...maps, people: personIds });
      if (Array.isArray(studio)) {
        for (const id of remapped.boardIds) boardIds.add(id);
        settings.push({ key: "studio.v1." + newCollection, value: remapped.projects });
      }
    }
    const art = byKey.get("axis.art.v1." + oldCollection);
    if (art !== undefined) {
      const remapped = remapArtLibrary(art, maps);
      if (remapped !== undefined) settings.push({ key: "axis.art.v1." + newCollection, value: remapped });
    }
  }

  if (byKey.has("life.market.v1")) settings.push({ key: "life.market.v1", value: mergeMarket(existing.market, byKey.get("life.market.v1"), maps, now, makeId) });
  const birthday = byKey.get("lifeBirthday");
  const currentBirthday = existing.lifeBirthday;
  if (typeof birthday === "string" && birthday && (currentBirthday === undefined || currentBirthday === null || currentBirthday === "")) {
    settings.push({ key: "lifeBirthday", value: birthday });
  }
  return { settings, personIds, boardIds };
}
