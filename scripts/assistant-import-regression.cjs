const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const yaml = require("yaml");
function load(file, imports = {}) {
  const code = ts.transpile(fs.readFileSync("src/" + file + ".ts", "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const result = {};
  new Function("exports", "require", code)(result, name => imports[name]);
  return result;
}
const ai = load("lib/aiImport", { yaml });
const studio = load("lib/studio", { yaml });
const assistant = load("lib/assistant", { yaml, "./studio": studio, "./aiImport": ai });
const canvasProfiles = load("lib/canvasProfiles");
const cards = [{ id: "a", title: "根" }, { id: "b", parent: "a", title: "子" }];

const standard = JSON.stringify({ name: "标准", cards });
const parsedStandard = ai.parseAiReply(standard);
assert.equal(parsedStandard.ok, true);
assert.equal(parsedStandard.format, "json");
assert.deepEqual(parsedStandard.repairs, []);
assert.equal(parsedStandard.data.name, "标准");

const fenced = "\uFEFFChatGPT 回复如下：\r\n\r\n```json\r\n" + JSON.stringify({ name: "代码块", cards }, null, 2) + "\r\n```\r\n\r\n如要调整请告诉我。";
const parsedFenced = ai.parseAiReply(fenced);
assert.equal(parsedFenced.ok, true);
assert.equal(parsedFenced.format, "json");
assert.equal(parsedFenced.source, "code-block");
assert.equal(parsedFenced.data.name, "代码块");

const multiple = "说明\n```text\n这不是数据\n```\n```JSON\n" + standard + "\n```\n结束";
assert.equal(ai.parseAiReply(multiple).data.name, "标准");
const surrounding = "DeepSeek：整理完成，结果如下：\n" + standard + "\n以上。";
assert.equal(ai.parseAiReply(surrounding).data.name, "标准");

const escaped = String.raw`{"name":"松绑","cards":[{"id":"a","title":"根"},{"id":"b","parent":"a","title":"子","note":"回忆 \[青春\]"}],"tags":\["a","b"\]}`;
const beforeRepair = ai.parseAiReply(escaped, { repair: false });
assert.equal(beforeRepair.ok, false);
assert.equal(beforeRepair.error.code, "needs-repair");
assert.ok(beforeRepair.error.repairs.includes("移除 Markdown 多余反斜杠"));
assert.ok(beforeRepair.error.message.includes("第 1 行"));
assert.equal(beforeRepair.error.position.line, 1);
const afterRepair = ai.parseAiReply(escaped, { repair: true });
assert.equal(afterRepair.ok, true);
assert.equal(afterRepair.format, "json-repaired");
assert.equal(afterRepair.data.cards[1].note, "回忆 [青春]");
assert.deepEqual(afterRepair.data.tags, ["a", "b"]);
assert.ok(!JSON.stringify(afterRepair.data).includes("\\["));

const originalNote = "第一行\n第二行\tC:\\temp\\[保留]\\u4e2d";
const legal = JSON.stringify({ name: "合法转义", note: originalNote, labels: ["a\\b"], cards });
const parsedLegal = ai.parseAiReply(legal);
assert.equal(parsedLegal.ok, true);
assert.equal(parsedLegal.format, "json");
assert.deepEqual(parsedLegal.repairs, []);
assert.equal(parsedLegal.data.note, originalNote);
assert.deepEqual(parsedLegal.data.labels, ["a\\b"]);

const trailing = '{"name":"逗号","cards":[{"id":"a","title":"根"},{"id":"b","parent":"a","title":"子"},],}';
const needsTrailing = ai.parseAiReply(trailing, { repair: false });
assert.equal(needsTrailing.ok, false);
assert.equal(needsTrailing.error.code, "needs-repair");
assert.ok(needsTrailing.error.repairs.includes("移除对象/数组末尾的多余逗号"));
const fixedTrailing = ai.parseAiReply(trailing, { repair: true });
assert.equal(fixedTrailing.ok, true);
assert.equal(fixedTrailing.format, "json-repaired");
assert.equal(fixedTrailing.data.cards.length, 2);

const messy = '{\n // AI 生成说明\n "name":"多行",\n "cards":[{"id":"a","title":"根","note":"第一行\n第二行"}],\n}';
const previewMessy = ai.parseAiReply(messy, { repair: false });
assert.equal(previewMessy.ok, false);
assert.equal(previewMessy.error.code, "needs-repair");
assert.ok(previewMessy.error.repairs.includes("移除 JSON 注释"));
assert.ok(previewMessy.error.repairs.includes("转义字符串内的换行或控制字符"));
const fixedMessy = ai.parseAiReply(messy, { repair: true });
assert.equal(fixedMessy.ok, true);
assert.equal(fixedMessy.data.cards[0].note, "第一行\n第二行");
assert.ok(fixedMessy.repairs.length >= 3);

const urls = JSON.stringify({ name: "链接保留", url: "https://example.com/a/*b*/", cards });
const parsedUrls = ai.parseAiReply(urls);
assert.equal(parsedUrls.ok, true);
assert.equal(parsedUrls.format, "json");
assert.deepEqual(parsedUrls.repairs, []);
assert.equal(parsedUrls.data.url, "https://example.com/a/*b*/");

const truncated = '{"name":"截断","cards":[{"id":"a","title":"根"';
const failedStrict = ai.parseAiReply(truncated, { repair: false });
assert.equal(failedStrict.ok, false);
assert.equal(failedStrict.error.code, "parse-error");
assert.ok(failedStrict.error.message.includes("JSON"));
assert.ok(failedStrict.error.message.includes("原始输入已保留"));
assert.ok(failedStrict.error.position.line >= 1 && failedStrict.error.position.column >= 1);
const failedRepair = ai.parseAiReply(truncated, { repair: true });
assert.equal(failedRepair.ok, false);
assert.ok(failedRepair.error.message.includes("原始输入已保留"));
const missingComma = ai.parseAiReply('{"name":"错" "cards":[]}', { repair: true });
assert.equal(missingComma.ok, false);
assert.ok(missingComma.error.position.offset > 0);
assert.ok(missingComma.error.message.includes("第 1 行"));

assert.equal(ai.parseAiReply("抱歉，我没有生成蓝图。").ok, false);
assert.equal(ai.parseAiReply("抱歉，我没有生成蓝图。").error.code, "no-object");
assert.equal(ai.parseAiReply("   ").error.code, "empty");

assert.equal(assistant.draftFromData(JSON.parse(standard), "人生树", 3, true, new Map()).board.cards.length, 2);
assert.throws(() => assistant.draftFromData({ name: "重复", cards: [{ id: "a", title: "一" }, { id: "a", title: "二" }] }, "人生树", 3, true, new Map()), /卡片 ID 重复：a/);
assert.throws(() => assistant.draftFromData({ name: "缺父", cards: [{ id: "a", title: "根" }, { id: "b", parent: "missing", title: "子" }] }, "人生树", 3, true, new Map()), /parent 指向不存在的编号 missing/);
assert.throws(() => assistant.draftFromData({ name: "循环", cards: [{ id: "a", title: "A", parent: "b" }, { id: "b", title: "B", parent: "a" }] }, "人生树", 3, true, new Map()), /循环依赖：a → b → a/);
assert.throws(() => assistant.draftFromData({ name: "自环", cards: [{ id: "a", title: "A", parent: "a" }] }, "人生树", 3, true, new Map()), /循环依赖：a → a/);
assert.throws(() => assistant.draftFromData({ name: "错卡片", cards: {} }, "人生树", 3, true, new Map()), /需要 cards 列表/);
assert.throws(() => assistant.draftFromData({ name: "空项", cards: [null] }, "人生树", 3, true, new Map()), /第 1 张卡片格式错误/);

const original = assistant.draftFromData(JSON.parse(standard), "人生树", 3, true, new Map()).board;
const updated = assistant.draftFromData({ cards: [{ id: "b", title: "子 · 更新" }] }, "人生树", 3, true, new Map(), original).board;
assert.equal(updated.cards.find(card => card.id === "b").title, "子 · 更新");
assert.equal(updated.cards.find(card => card.id === "b").parent, "a");
assert.throws(() => assistant.draftFromData({ cards: [], remove: ["a"] }, "人生树", 3, true, new Map(), original), /parent 指向不存在的编号 a/);
assert.equal(assistant.extract('\uFEFF结果：{"name":"兼容旧入口","cards":[{"id":"a","title":"根"},],} 完').name, "兼容旧入口");

const tree = assistant.draftFromData({ name: "局部树", cards: [{ id: "root", title: "根" }, { id: "db", parent: "root", title: "数据库" }, { id: "other", parent: "root", title: "其他" }] }, "人生树", 3, true, new Map()).board;
const frozen = JSON.stringify(tree);
const context = assistant.selectedContext(tree, "db", false);
assert.equal(context.selected.id, "db");
assert.equal(context.selected.parent, "root");
assert.equal(context.ancestors[0].id, "root");
assert.equal(context.children.length, 0);
assert.equal(Object.hasOwn(context.selected, "note"), false);
assert.equal(assistant.selectedContext(tree, "db", true).selected.note, "");
assert.equal(assistant.selectedContext(tree, "missing", true), undefined);

const grown = assistant.draftFromData({ cards: [{ id: "mysql", parent: "db", title: "MySQL" }, { id: "practice", parent: "mysql", title: "数据库实践" }] }, "人生树", 3, true, new Map(), tree, "db");
assert.deepEqual({ added: grown.stats.added, modified: grown.stats.modified, removed: grown.stats.removed }, { added: 2, modified: 0, removed: 0 });
assert.equal(grown.board.cards.find(card => card.id === "mysql").parent, "db");
assert.equal(grown.board.cards.find(card => card.id === "practice").parent, "mysql");
for (const id of ["root", "db", "other"]) {
  const old = tree.cards.find(card => card.id === id), next = grown.board.cards.find(card => card.id === id);
  assert.equal(next.x, old.x); assert.equal(next.y, old.y);
}
for (const id of ["mysql", "practice"]) {
  const card = grown.board.cards.find(item => item.id === id);
  assert.ok(Number.isFinite(card.x) && Number.isFinite(card.y));
  assert.ok(!tree.cards.some(old => Math.abs(old.x - card.x) < 150 && Math.abs(old.y - card.y) < 100));
}
assert.equal(JSON.stringify(tree), frozen, "AI preview must not mutate the original board");
assert.ok(grown.changes.includes("仅放置新增节点，原有节点位置保持"));

const modified = assistant.draftFromData({ cards: [{ id: "db", note: "完善后的说明" }] }, "人生树", 3, true, new Map(), tree, "db");
assert.equal(modified.stats.modified, 1);
assert.equal(modified.stats.added, 0);
assert.equal(modified.stats.removed, 0);
assert.equal(modified.board.cards.find(card => card.id === "db").note, "完善后的说明");
assert.equal(modified.board.cards.find(card => card.id === "db").parent, "root");
assert.equal(modified.board.cards.find(card => card.id === "other").x, tree.cards.find(card => card.id === "other").x);
assert.throws(() => assistant.draftFromData({ cards: [{ id: "outside", parent: "root", title: "越界" }] }, "人生树", 3, true, new Map(), tree, "db"), /新增节点必须归属于选中节点的子树/);
assert.throws(() => assistant.draftFromData({ cards: [{ id: "other", title: "越界修改" }] }, "人生树", 3, true, new Map(), tree, "db"), /只能修改选中节点或其子树/);
assert.throws(() => assistant.draftFromData({ cards: [], remove: ["other"] }, "人生树", 3, true, new Map(), tree, "db"), /只能删除选中节点或其子树/);
assert.throws(() => assistant.draftFromData({ cards: [], remove: ["db"] }, "人生树", 3, true, new Map(), tree, "db"), /不能删除当前选中节点/);
const removed = assistant.draftFromData({ cards: [], remove: ["practice"] }, "人生树", 3, true, new Map(), grown.board, "db");
assert.equal(removed.stats.removed, 1);
assert.deepEqual(removed.stats.removedCards, [{ id: "practice", title: "数据库实践" }]);
assert.equal(removed.board.cards.some(card => card.id === "practice"), false);
assert.equal(removed.board.cards.some(card => card.id === "db"), true);

for (const mode of ["时间轴", "人生树", "旅程轴", "自由画布", "星系图", "故事册", "成长路线", "自定义轴"]) {
  const profile = canvasProfiles.canvasProfileFor(mode);
  assert.equal(profile.mode, mode);
  assert.ok(profile.summary && profile.promptRules.length && profile.actions.length >= 3);
  assert.equal(new Set(profile.actions.map(action => action.id)).size, profile.actions.length);
  assert.equal(profile.scope, mode === "人生树" ? "subtree" : "selection");
  assert.equal(assistant.draftFromData(profile.example, mode, 3, true, new Map()).board.cards.length > 0, true, "profile example must produce a valid board: " + mode);
}
assert.equal(canvasProfiles.canvasProfileFor("未注册结构").kind, "unknown");
assert.equal(canvasProfiles.canvasProfileFor("未注册结构").scope, "selection");
assert.ok(canvasProfiles.canvasProfileFor("时间轴").promptRules.join(" ").includes("不要求 parent"));
assert.ok(canvasProfiles.canvasProfileFor("自由画布").promptRules.join(" ").includes("不要求 parent"));

const timeline = assistant.draftFromData({ name: "时间事件", cards: [{ id: "a", title: "开始", date: "2026-01-01" }, { id: "b", title: "后续", date: "2026-02-01" }] }, "时间轴", 0, true, new Map()).board;
const timelineAdded = assistant.draftFromData({ cards: [{ id: "c", title: "相关事件", date: "2026-01-15" }] }, "时间轴", 0, true, new Map(), timeline, "a", "selection");
assert.deepEqual({ added: timelineAdded.stats.added, modified: timelineAdded.stats.modified, removed: timelineAdded.stats.removed }, { added: 1, modified: 0, removed: 0 });
assert.equal(timelineAdded.board.cards.find(card => card.id === "c").parent, undefined);
assert.equal(timelineAdded.board.cards.find(card => card.id === "a").x, timeline.cards.find(card => card.id === "a").x);
assert.throws(() => assistant.draftFromData({ cards: [{ id: "b", title: "越界修改" }] }, "时间轴", 0, true, new Map(), timeline, "a", "selection"), /只能修改选中节点/);
assert.throws(() => assistant.draftFromData({ cards: [], remove: ["b"] }, "时间轴", 0, true, new Map(), timeline, "a", "selection"), /不能删除其他节点 b/);
const free = assistant.draftFromData({ name: "自由", cards: [{ id: "x", title: "甲" }, { id: "y", title: "乙" }] }, "自由画布", 6, true, new Map()).board;
const freeAdded = assistant.draftFromData({ cards: [{ id: "z", title: "相关卡片" }] }, "自由画布", 6, true, new Map(), free, "x", "selection");
assert.equal(freeAdded.stats.added, 1);
assert.equal(freeAdded.board.cards.find(card => card.id === "z").parent, undefined);
console.log("AI assistant import formats, safe JSON repair, Chinese diagnostics/positions, card graph validation and legacy extraction passed");
