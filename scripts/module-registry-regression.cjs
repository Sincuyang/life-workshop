const assert = require("node:assert/strict");
const fs = require("node:fs");
const registry = require("../src/modules/registry.json");

assert.equal(registry.schema, 1);
assert.ok(Array.isArray(registry.modules));
const modules = registry.modules;
assert.equal(new Set(modules.map((module) => module.id)).size, modules.length, "module ids must be unique");
assert.equal(new Set(modules.map((module) => module.route)).size, modules.length, "routes must be unique");
for (const module of modules) {
  assert.ok(module.id && module.route && module.title && module.subtitle && module.icon, "complete module metadata required");
  if (module.nav) {
    assert.ok(module.nav.label && Number.isInteger(module.nav.mobileOrder), "nav must have label/order");
    if (module.nav.count) assert.ok(["events", "assets"].includes(module.nav.count));
  }
}
const expectedDesktop = ["/", "/journal", "/timeline", "/explore", "/insights", "/library", "/search", "/studio", "/materials", "/settings"];
const nav = modules.filter((module) => module.nav);
assert.deepEqual(nav.map((module) => module.route), expectedDesktop, "desktop navigation order/labels contract changed");
assert.deepEqual(nav.map((module) => module.nav.label), ["首页", "记录", "时间线", "探索", "自我洞察", "资料库", "搜索", "创作空间", "人生素材箱", "设置"]);
const settings = modules.filter(module => module.settingsGroup);
assert.deepEqual(settings.map(m => [m.route, m.title, m.settingsGroup]), [
  ["/backup", "备份与恢复", "data"], ["/sync", "云同步", "data"], ["/download", "下载应用", "app"]
]);
assert.ok(settings.every(item => !item.nav), "settings children retain routes without duplicate navigation");
const mobile = [...nav].sort((a, b) => a.nav.mobileOrder - b.nav.mobileOrder);
assert.deepEqual(mobile.map((module) => module.route), ["/", "/journal", "/timeline", "/insights", "/library", "/explore", "/studio", "/materials", "/search", "/settings"]);
assert.deepEqual(mobile.map((module) => module.nav.mobileLabel ?? module.nav.label), ["首页", "记录", "时间线", "自我洞察", "资料库", "探索", "创作空间", "人生素材箱", "全局搜索", "设置"]);
assert.deepEqual(nav.map((module) => module.nav.mobileOrder), [1, 2, 3, 6, 4, 5, 10, 7, 8, 11]);
assert.deepEqual(nav.filter((module) => module.nav.primary).map((module) => module.route), ["/", "/journal", "/timeline", "/library"], "mobile bottom nav must keep four primary entries");
assert.equal(nav.find((module) => module.id === "timeline").nav.count, "events");
assert.equal(nav.find((module) => module.id === "library").nav.count, "assets");
assert.equal(modules.find((module) => module.id === "event-content").route, "events/:eventId");
const alias = modules.find(m => m.id === "content-library");
assert.equal(alias.route, "/content-library");
assert.equal(alias.nav, undefined);
assert.match(fs.readFileSync("src/modules/registry.ts","utf8"), /"content-library": MaterialsPage/);
const app = fs.readFileSync("src/App.tsx", "utf8");
const shell = fs.readFileSync("src/components/AppShell.tsx", "utf8");
assert.ok(app.includes("APP_MODULES.map"), "App routes must come from registry");
assert.ok(!app.includes('from "./pages/'), "App must not duplicate page imports outside registry");
for (const token of ["NAV_MODULES.map", "PRIMARY_NAV_MODULES.map", "MOBILE_NAV_MODULES.map", "moduleForPath"]) assert.ok(shell.includes(token), "AppShell missing registry use " + token);
assert.ok(!shell.includes("const titles"), "title metadata must not be duplicated in AppShell");
assert.ok(!shell.includes("desktopLinks = ["), "desktop links must not be hardcoded in AppShell");
console.log("Module registry contract: 15 modules, unique routes, desktop/mobile order, labels, primary tabs and single composition root passed");
