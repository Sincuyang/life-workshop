const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const yaml = require("yaml");
const crypto = require("node:crypto").webcrypto;

const values = new Map();
let full = false;
const storage = {
  get length() { return values.size; },
  key(index) { return [...values.keys()][index] ?? null; },
  getItem(key) { return values.get(key) ?? null; },
  setItem(key, text) {
    if (full) throw Error("QuotaExceededError");
    values.set(key, text);
  },
  removeItem(key) { values.delete(key); },
};

function load(name, imports = {}) {
  const code = ts.transpile(fs.readFileSync("src/lib/" + name + ".ts", "utf8"), {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  });
  const result = {};
  new Function("exports", "require", "localStorage", "crypto", code)(result, key => imports[key], storage, crypto);
  return result;
}

const studio = load("studio", { yaml });
const { listRecipes, saveRecipe, changeRecipe, recipeShelf, importRecipeBoard, exportRecipeBoard } =
  load("creativeRecipes", { "./studio": studio });

const root = {
  id: "A", title: "成长方向", icon: "🌱", note: "练习", date: "2026-12-03", size: 1.2, x: 55, y: -120,
  fields: [{ name: "目标", value: "练琴" }], materialIds: ["local-id"],
  source: { type: "event", id: "private-event" }, fileIds: ["private-image"], destination: "private-board",
  branch: { part: "树干", progress: 70, width: 8, bend: 15, manual: { x: 7, y: 13 }, planned: true },
};
const board = {
  id: "private-project", name: "周五计划", mode: "人生树", treeTemplate: "目标成长树", treeMode: "自由塑形",
  style: studio.skin(3), cards: [root, { id: "B", parent: "A", title: "", date: "", size: 1, x: 15, y: -15,
    icon: "🌿", note: "", materialIds: ["local-id"], rotation: 12, opacity: .7 }],
  wires: [{ from: "A", to: "B" }],
};

async function main() {
  const original = structuredClone(board);
  const first = saveRecipe("a", board);
  const second = saveRecipe("a", board);
  assert.match(first, /^recipe:user:/);
  assert.notEqual(first, second);
  assert.deepEqual(board, original);
  assert.equal(listRecipes("a").length, 2);
  assert.equal(listRecipes("a:").length, 0);
  const row = listRecipes("a").find(item => item.id === first);
  assert.equal(row.board.treeTemplate, "目标成长树");
  assert.deepEqual(row.board.style, board.style);
  assert.deepEqual(row.board.wires, board.wires);
  assert.equal(row.board.cards[1].parent, "A");
  assert.equal(row.board.cards[1].rotation, 12);
  assert.equal(row.board.cards[1].opacity, .7);
  assert.equal(row.board.cards[0].branch.progress, 70);
  assert.deepEqual(row.board.cards[0].branch.manual, { x: 7, y: 13 });
  assert.deepEqual(row.board.cards[0].materialIds, ["local-id"]);
  assert.doesNotMatch(JSON.stringify(row), /private-/);

  const text = exportRecipeBoard(row.board, [{ id: "local-id", kind: "option", name: "练习清单" }]);
  assert.doesNotMatch(text, /private-|materialIds|local-id/);
  const portable = studio.readBoard(text);
  assert.equal(portable.cards[1].title, "练习清单");
  assert.match(portable.cards[0].note, /练习清单/);
  assert.equal(portable.cards[0].x, 55);
  assert.equal(portable.treeTemplate, "目标成长树");
  assert.deepEqual(portable.wires, board.wires);
  assert.deepEqual(portable.cards[0].fields, root.fields);
  const input = JSON.parse(text);
  input.cards[0].materialIds = ["malicious"];
  input.cards[0].destination = "private-link";
  input.cards[0].fileIds = ["private-img"];
  input.cards[0].source = { type: "event", id: "private-evt" };
  for (const payload of [JSON.stringify(input), yaml.stringify(input)]) {
    const imported = importRecipeBoard(payload);
    assert.doesNotMatch(JSON.stringify(imported), /materialIds|malicious|private-/);
    saveRecipe("a:", imported);
  }
  assert.equal(listRecipes("a:").length, 2);
  assert.equal(listRecipes("a").length, 2);
  const snapshot = new Map(values);
  input.cards[0].parent = "B";
  assert.throws(() => importRecipeBoard(JSON.stringify(input)), /循环/);
  assert.throws(() => saveRecipe("a", { ...board, wires: [{ from: "A", to: "unknown" }] }), /连接/);
  assert.throws(() => saveRecipe("a", { ...board, cards: [{ ...root, materialIds: [2] }], wires: [] }), /引用/);
  assert.throws(() => saveRecipe(" ", board), /栏目/);
  await assert.rejects(changeRecipe("a", { id: "builtin", board }, "delete"), /内置/);
  await assert.rejects(changeRecipe("a", row, "rename", " "), /空/);
  full = true;
  assert.throws(() => saveRecipe("a", board), /空间/);
  await assert.rejects(changeRecipe("a", row, "rename", "新名"), /空间/);
  full = false;
  assert.deepEqual(values, snapshot);

  await changeRecipe("a", row, "rename", "已更新");
  await assert.rejects(changeRecipe("a", row, "delete"), /其他页面/);
  await assert.rejects(changeRecipe("a", row, "rename", "覆盖旧版"), /其他页面/);
  const changed = listRecipes("a").find(r => r.id === first);
  assert.equal(changed.board.name, "已更新");
  assert.deepEqual(changed.board.cards[0].materialIds, ["local-id"]);
  await changeRecipe("a", changed, "delete");
  assert.equal(listRecipes("a").length, 1);
  assert.equal(listRecipes("a")[0].id, second);
  assert.equal(listRecipes("a:").length, 2);
  const damaged = "lifeWorkshop.creativeRecipes.v1.a:recipe:user:bad";
  storage.setItem(damaged, "{");
  assert.match(recipeShelf("a").error, /无法读取/);
  const route = saveRecipe("a", { ...board, mode: "成长路线", treeTemplate: undefined, treeMode: undefined });
  assert.equal(listRecipes("a").find(r => r.id === route).board.mode, "成长路线");
  assert.equal(values.get(damaged), "{");
  console.log("CREATIVE_RECIPES_REGRESSION_PASSED");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
