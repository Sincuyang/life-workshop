import { blueprint, readBoard, type Board, type Card } from "./studio";
import type { ContentLibraryItemRecord } from "../types";

type LocalCard = Card & { materialIds?: string[] };
export type CreativeRecipe = { id: string; board: Board };
const prefix = "lifeWorkshop.creativeRecipes.v1.";
const changed = "作品模板已在其他页面更改，请重新确认。";
export const recipeEvent = "lifeWorkshop:creative-recipes-changed";

function namespace(collection: string) {
  if (!collection.trim()) throw Error("请先选择栏目");
  return prefix + encodeURIComponent(collection) + ":";
}
function keyOf(collection: string, id: string) {
  if (!/^recipe:user:[a-zA-Z0-9:.-]+$/.test(id)) throw Error("不能修改内置模板");
  return namespace(collection) + id;
}
function portable(board: Board) {
  // Only the properties accepted by Studio's own parser can enter a template.
  return readBoard(JSON.stringify(blueprint(board)));
}

// Only locally saved projects may retain live option links. Import never calls
// this function on untrusted cards before passing through readBoard.
function localBoard(board: Board) {
  const checked = portable(board);
  checked.cards.forEach((card: LocalCard, i) => {
    const ids = (board.cards[i] as LocalCard).materialIds;
    if (ids === undefined) return;
    if (!Array.isArray(ids) || ids.some(id => typeof id !== "string" || !id.trim())) throw Error("共享素材引用无效");
    card.materialIds = [...new Set(ids)];
  });
  return checked;
}

function decode(raw: string, id: string): CreativeRecipe {
  const row = JSON.parse(raw);
  if (row?.version !== 1 || row.id !== id) throw Error("作品模板版本或编号不匹配");
  return { id, board: localBoard(row.board) };
}
function encode(row: CreativeRecipe) {
  return JSON.stringify({ version: 1, id: row.id, board: row.board });
}

export function recipeShelf(collection: string) {
  const rows: CreativeRecipe[] = [];
  let unreadable = 0;
  try {
    const scope = namespace(collection);
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(scope)) continue;
      const id = key.slice(scope.length);
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      try {
        keyOf(collection, id);
        rows.push(decode(raw, id));
      } catch { unreadable++; }
    }
    rows.sort((a, b) => b.id.localeCompare(a.id));
    return { rows, error: unreadable ? unreadable + " 份本机模板无法读取，已原样保留。" : "" };
  } catch {
    return { rows: [], error: "无法访问此栏目的本机模板，请检查存储权限。" };
  }
}

export function listRecipes(collection: string): CreativeRecipe[] {
  return recipeShelf(collection).rows;
}

function notify() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(recipeEvent));
}
function write(key: string, row: CreativeRecipe) {
  try { localStorage.setItem(key, encode(row)); }
  catch { throw Error("本机存储空间不足或不可用，未保存。请减少内嵌图片或视频后重试。"); }
  notify();
}

// Separate keys allow two tabs to add different works without replacing a shared list.
export function saveRecipe(collection: string, board: Board): string {
  const checked = localBoard(board);
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = "recipe:user:" + Date.now() + ":" + Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
  const key = keyOf(collection, id);
  if (localStorage.getItem(key) !== null) throw Error("模板编号冲突，请重试");
  write(key, { id, board: checked });
  return id;
}

// Compare against what was shown when the operation began, including on browsers
// without Web Locks. No write to another template or collection is involved.
export async function changeRecipe(collection: string, expected: CreativeRecipe, action: "rename" | "delete", name = "") {
  const key = keyOf(collection, expected.id);
  const apply = () => {
    const raw = localStorage.getItem(key);
    if (!raw || encode(decode(raw, expected.id)) !== encode(expected)) throw Error(changed);
    if (action === "rename") {
      if (!name.trim()) throw Error("模板名称不能为空");
      const updated = { id: expected.id, board: localBoard({ ...expected.board, name: name.trim() }) };
      if (localStorage.getItem(key) !== raw) throw Error(changed);
      write(key, updated);
    } else if (action === "delete") {
      if (localStorage.getItem(key) !== raw) throw Error(changed);
      localStorage.removeItem(key);
      notify();
    }
  };
  if (typeof navigator !== "undefined" && navigator.locks) await navigator.locks.request(key, apply);
  else apply();
}

export function importRecipeBoard(text: string) {
  // readBoard whitelists structure and drops external IDs. Also strip option
  // references explicitly, even if the Studio reader later learns this field.
  const board = readBoard(text);
  board.cards = board.cards.map(({ materialIds, source, destination, fileIds, ...card }: LocalCard) => card);
  return board;
}

export function exportRecipeBoard(board: Board, items: ContentLibraryItemRecord[]) {
  const names = new Map(items.filter(item => item.kind === "option").map(item =>
    [item.id, item.name + (item.archived ? "（已停用）" : "")]));
  const cards = board.cards.map(({ materialIds, source, destination, fileIds, ...card }: LocalCard) => {
    const labels = materialIds?.map(id => names.get(id) ?? "素材已失效").join(" · ");
    if (!labels) return card;
    return card.title.trim()
      ? { ...card, note: [card.note, "共享素材 · " + labels].filter(Boolean).join("\n") }
      : { ...card, title: labels };
  });
  const text = JSON.stringify(blueprint(portable({ ...board, cards })), null, 2);
  readBoard(text);
  return text;
}
