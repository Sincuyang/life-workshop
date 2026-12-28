const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(path, imports = {}) {
  const code = ts.transpile(fs.readFileSync("src/" + path + ".ts", "utf8"),
    { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const result = {};
  new Function("exports", "require", code)(result, key => imports[key]);
  return result;
}

const empty = () => ({
  contentLibraryItems: [], eventCategories: [], eventTemplates: [], templateVersions: [], templateNodes: [],
});
const seed = load("contentDefaults").defaultContentEngine();
const source = { ...empty(), contentLibraryItems: seed.libraryItems, eventTemplates: seed.templates,
  templateNodes: seed.templateNodes, templateVersions: seed.templateVersions };
const catalog = load("features/timeline/catalog", { "./cardTemplates": { cardTemplates: [{ previewEvent: {} }] } });
let sequence = 0;
let store = empty();
let fail;
const db = {};
// Table double checks the transaction boundary and duplicate keys. Real IndexedDB is covered in browser integration.
for (const table of Object.keys(store)) {
  db[table] = {
    async toArray() { return structuredClone(store[table]); },
    async bulkAdd(rows) {
      assert.ok(inTransaction);
      if (fail === table) throw Error("injected");
      for (const row of rows) {
        assert.ok(!store[table].some(old => old.id === row.id));
        store[table].push(structuredClone(row));
      }
    },
  };
}
let inTransaction = false;
db.transaction = async (mode, tables, fn) => {
  assert.equal(mode, "rw");
  assert.deepEqual(new Set(tables), new Set(Object.keys(store).map(k => db[k])));
  const before = structuredClone(store);
  inTransaction = true;
  try { return await fn(); }
  catch (error) { store = before; throw error; }
  finally { inTransaction = false; }
};
const {
  exportMaterialBundle: pack, parseMaterialBundle: parse, planMaterialBundle: plan,
  importMaterialBundle: install, materialPresets,
} = load("lib/materialBundle", { "../db": { db, createId: prefix => prefix + "_new" + (++sequence) } });

function assertBindings(data) {
  for (const row of data.contentLibraryItems) {
    if (row.parentId) assert.ok(data.contentLibraryItems.some(p => p.kind === "group" && p.id === row.parentId));
  }
  const cards = catalog.buildCatalog(data.eventCategories, data.eventTemplates, data.templateVersions, data.templateNodes);
  for (const flow of data.eventTemplates) {
    assert.equal(flow.builtIn, false);
    assert.equal(cards.get("published:" + flow.id).create.templateVersionId, flow.publishedVersionId);
    if (flow.categoryId) assert.ok(data.eventCategories.some(c => c.id === flow.categoryId));
  }
  for (const step of data.templateNodes) {
    if (step.parentId) assert.ok(data.templateNodes.some(p => p.id === step.parentId && p.templateVersionId === step.templateVersionId));
    if (!step.config.libraryGroupId) continue;
    assert.equal(step.kind, "choice");
    assert.ok(data.contentLibraryItems.some(g => g.kind === "group" && g.id === step.config.libraryGroupId));
    assert.ok(data.contentLibraryItems.some(o => o.kind === "option" && !o.archived && o.parentId === step.config.libraryGroupId));
  }
}

async function run() {
  const original = structuredClone(source);
  const photo = pack(source, ["tpl_photo", "tpl_photo"], false);
  assert.deepEqual(source, original);
  assert.equal(parse(photo).workflows.length, 1);
  assert.doesNotMatch(photo, /lib_photo|tpl_photo|field_color|训练部位|训练动作/);
  const { add } = plan(parse(photo), empty());
  assertBindings(add);
  const shirt = add.contentLibraryItems.find(i => i.name === "白衬衫");
  const field = shirt.fields.find(f => f.label === "颜色");
  assert.notEqual(field.id, "field_color");
  assert.equal(shirt.values[field.id], "白色");
  assert.equal(pack(add, [add.eventTemplates[0].id], false), photo);
  const full = plan(parse(pack(source, [], true)), empty()).add;
  assert.equal(full.contentLibraryItems.length, seed.libraryItems.length);
  assert.equal(full.eventTemplates.length, 0);
  const custom = structuredClone(source);
  const assets = custom.templateNodes.find(n => n.kind === "assets");
  assets.values = { value: "private.png", assetIds: ["secret-id"] };
  const text = custom.templateNodes.find(n => n.kind === "text");
  text.fields.push({ id: "custom-id", type: "boolean", label: "必拍", required: true });
  text.values = { "custom-id": false, value: "午后", extra: "private.png" };
  custom.templateNodes.push({ ...text, id: "draft", templateVersionId: "draft", title: "unpublished" });
  const safe = pack(custom, ["tpl_photo"], false);
  assert.doesNotMatch(safe, /private.png|secret-id|custom-id|unpublished/);
  const imported = plan(parse(safe), empty()).add.templateNodes.find(s => s.title === text.title);
  assert.equal(imported.values.value, "午后");
  assert.equal(imported.values[imported.fields[0].id], false);
  assert.notEqual(imported.fields[0].id, "custom-id");

  assert.ok(materialPresets.length >= 3);
  for (const { text, name } of materialPresets) {
    const before = structuredClone(store);
    const { summary } = plan(parse(text), store);
    assert.deepEqual(summary.workflows, [name]);
    assert.equal(summary.reused, 0);
    fail = "templateNodes";
    await assert.rejects(install(text, summary), /injected/);
    assert.deepEqual(store, before);
    fail = undefined;
    await install(text, summary);
    assertBindings(store);
    const after = structuredClone(store);
    await assert.rejects(install(text, summary), /变动/);
    const repeated = plan(parse(text), store);
    assert.equal(repeated.summary.reused, 1);
    assert.deepEqual(repeated.summary.skipped, [name]);
    assert.deepEqual(repeated.add, empty());
    await assert.rejects(install(text, repeated.summary), /重复/);
    assert.deepEqual(store, after);
  }
  const ids = store.eventTemplates.map(t => t.id);
  const all = pack(store, ids, true);
  const restored = plan(parse(all), empty()).add;
  assertBindings(restored);
  assert.equal(pack(restored, restored.eventTemplates.map(t => t.id), true), all);
  const renamed = parse(materialPresets[0].text);
  renamed.library[0].children[0].children[0].name = "不同的服装";
  renamed.workflows[0].name = "第二次拍摄";
  const before = structuredClone(store);
  const next = plan(renamed, store);
  assert.deepEqual(next.summary.renamed, ["摄影计划（2）"]);
  assert.equal(next.summary.categories, 0);
  assert.deepEqual(store, before);
  await install(JSON.stringify(renamed), next.summary);
  assertBindings(store);
  assert.deepEqual(plan(renamed, store).add, empty());
  for (const key of Object.keys(before)) assert.deepEqual(store[key].slice(0, before[key].length), before[key]);

  const prior = structuredClone(store);
  const variant = parse(materialPresets[0].text);
  variant.workflows[0].steps[0].fields = [{ label: "天气", type: "text", required: false, value: "晴天" }];
  const fieldsOnly = plan(variant, store);
  assert.deepEqual(fieldsOnly.summary.renamedWorkflows, ["摄影计划（2）"]);
  assert.equal(fieldsOnly.add.contentLibraryItems.length, 0);
  await install(JSON.stringify(variant), fieldsOnly.summary);
  assert.deepEqual(plan(variant, store).add, empty());
  variant.library[0].children[0].children[0].fields = [{ label: "尺码", type: "text", required: false, value: "M" }];
  const differentOption = plan(variant, store);
  assert.deepEqual(differentOption.summary.renamedWorkflows, ["摄影计划（3）"]);
  const choice = differentOption.add.templateNodes.find(n => n.title === "服装准备");
  assert.equal(choice.config.libraryGroupId, differentOption.add.contentLibraryItems.find(i => i.name === "服装准备").id);
  await install(JSON.stringify(variant), differentOption.summary);
  assert.deepEqual(plan(variant, store).add, empty());
  assert.deepEqual(plan(parse(materialPresets[0].text), store).add, empty());
  assertBindings(store);
  for (const key of Object.keys(prior)) assert.deepEqual(store[key].slice(0, prior[key].length), prior[key]);
  const past = structuredClone(store);
  past.templateVersions[0].state = "superseded";
  const notLive = plan(parse(materialPresets[0].text), past);
  assert.deepEqual(notLive.summary.renamedWorkflows, ["摄影计划（4）"]);
  const two = parse(materialPresets[0].text);
  two.workflows.push(structuredClone(two.workflows[0]));
  assert.equal(plan(two, empty()).add.eventTemplates.length, 1);
  two.workflows[1].steps[0].config.required = true;
  const pair = plan(two, empty());
  assert.equal(pair.add.eventTemplates.length, 2);
  assert.deepEqual(plan(two, pair.add).add, empty());

  const draft = () => parse(materialPresets[0].text);
  function bad(edit, reason) {
    const input = draft();
    edit(input);
    assert.throws(() => parse(JSON.stringify(input)), reason);
  }
  bad(b => b.version = 9, /v1/);
  bad(b => b.library = [], /来源/);
  bad(b => b.library[0].children[0].key = "root", /重复/);
  bad(b => b.library[0].children[0].kind = "option", /下级/);
  bad(b => b.workflows[0].steps = [], /至少/);
  bad(b => b.workflows[0].steps[0].config.libraryGroupId = "missing", /来源/);
  bad(b => b.workflows[0].steps[0].kind = "unknown", /节点/);
  bad(b => b.workflows[0].steps[0].value = "data:image/png;base64,secret", /图片/);
  bad(b => b.workflows[0].steps[0].assetId = "private", /不支持/);
  bad(b => b.workflows[0].steps[0].fields = [{ type: "binary", label: "x", required: true }], /字段/);
  bad(b => {
    for (let n = 0; n < 25; n++) b.library = [{ kind: "group", name: "组", key: "root" + n, children: b.library }];
  }, /24/);
  bad(b => b.library = Array(5001).fill({ kind: "option", name: "重复测试" }), /5000/);
  assert.throws(() => parse(".".repeat(2 * 1024 * 1024 + 1)), /2 MB/);
  assert.throws(() => parse("{"), /JSON/);
  assert.throws(() => pack(source, ["missing"], false), /未发布/);
  console.log("MATERIAL_BUNDLE_REGRESSION_PASSED", { presets: materialPresets.length, templates: store.eventTemplates.length });
}
run().catch(error => { console.error(error); process.exitCode = 1; });
