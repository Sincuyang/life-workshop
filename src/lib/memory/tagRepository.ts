import { db } from "../../db";
import { active, normalizeTag, type Tag } from "./schema";
import { requireCurrent, revise, stamp, valid, writeShelf, type Shelf } from "./albumRepository";

export type TagTarget = { type: "album" | "timeline"; id: string };
export function labelsFor(data: Shelf, target: TagTarget) {
  const ids = new Set(data.labels.filter(link => link.targetType === target.type &&
    link.targetId === target.id && active(link)).map(link => link.tagId));
  return data.tags.filter(tag => ids.has(tag.id));
}
function validateName(value: string) {
  const displayName = value.trim().normalize("NFC");
  if (!displayName || displayName.length > 32) throw Error("请输入 1–32 个字符的标签。");
  return {displayName, normalizedName: normalizeTag(displayName)};
}
function checkTarget(data: Shelf, target: TagTarget) {
  const rows = target.type === "album" ? data.albums : data.timelines;
  if (!rows.some(row => row.id === target.id && active(row))) throw Error("标注对象不可用。");
}
export const addTag = (space: string, target: TagTarget, value: string) => writeShelf(space, async data => {
  checkTarget(data,target);
  const name = validateName(value);
  const old = await db.tags.where("[scopeKey+normalizedName]").equals(["global",name.normalizedName]).first();
  if (old && !active(old)) throw Error("同名标签已停用，请换一个名称。");
  const tag: Tag = old ?? {...stamp("tag"),scopeKey:"global",...name};
  if (!old) await db.tags.add(tag);
  const link = data.labels.find(l => l.tagId === tag.id && l.targetType === target.type && l.targetId === target.id);
  if (link && active(link)) return tag;
  if (link?.deletedAt || link?.purgedAt) throw Error("标签关系已失效。");
  await db.tagRelations.put(link ? revise(link,{removedAt:undefined}) :
    { ...stamp("tag_relation"),tagId:tag.id,targetType:target.type,targetId:target.id });
  return tag;
});
export const unlinkTag = (space: string, target: TagTarget, tagId: string) => writeShelf(space, async data => {
  checkTarget(data,target);
  const link = data.labels.find(l => l.tagId === tagId && l.targetType === target.type && l.targetId === target.id);
  if (valid(link)) await db.tagRelations.put(revise(link,{removedAt:new Date().toISOString()}));
});
export const renameTag = (space: string, tag: Tag, value: string) => writeShelf(space, async data => {
  const row = requireCurrent(data.tags,tag);
  const name = validateName(value);
  const taken = await db.tags.where("[scopeKey+normalizedName]").equals(["global",name.normalizedName]).first();
  if (taken && taken.id !== row.id) throw Error("已有同名标签，请选择其他名称。");
  if (name.displayName !== row.displayName) await db.tags.put(revise(row,name));
});
