const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const stateTool = require("./project-state.cjs");

const state = stateTool.readState();
assert.deepEqual(stateTool.validateState(state), []);
assert.match(stateTool.statusText(state), /LifeWorkshop 项目状态/);
assert.ok(stateTool.lookup(state, ["backup"]).some(line => line.startsWith("[K02]")));
assert.ok(stateTool.lookup(state, ["backup"]).some(line => line.startsWith("[F-BACKUP]")));
assert.ok(stateTool.lookup(state, ["backup"]).some(line => line.startsWith("[M-BACKUP]")));
assert.equal(stateTool.lookup(state, ["不会匹配的词"]).length, 0);

const claimed = stateTool.claimTask(state, "K01", "deepseek", "dev/deepseek", "2026-12-26T23:00:00.000Z");
assert.equal(claimed.tasks.find(task => task.id === "K01").status, "in_progress");
assert.equal(claimed.current.taskId, "K01");
assert.equal(state.tasks.find(task => task.id === "K01").status, "open", "pure claim must not mutate the input");
assert.throws(() => stateTool.claimTask(claimed, "K09", "deepseek", "dev/test"), /已有进行中的任务 K01/);
assert.throws(() => stateTool.claimTask(state, "K04", "deepseek", "dev/test"), /指定由 gpt 执行/);
assert.throws(() => stateTool.claimTask(state, "K02", "deepseek", "dev/test"), /固定|fixed|不可认领/);
const released = stateTool.releaseTask(claimed, "K01", "deepseek", "2026-12-26T23:05:00.000Z");
assert.equal(released.tasks.find(task => task.id === "K01").status, "open");
assert.equal(released.current.taskId, null);
assert.equal(Object.hasOwn(released.tasks.find(task => task.id === "K01"), "assignee"), false);
assert.throws(() => stateTool.releaseTask(claimed, "K01", "gpt"), /不能释放/);
const waiting = stateTool.claimTask(state, "K04", "gpt", "gpt/mobile", "2026-12-26T23:10:00.000Z");
assert.equal(waiting.tasks.find(task => task.id === "K04").status, "in_progress");
const waitingReleased = stateTool.releaseTask(waiting, "K04", "gpt", "2026-12-26T23:15:00.000Z");
assert.equal(waitingReleased.tasks.find(task => task.id === "K04").status, "waiting_model");

const broken = structuredClone(state);
broken.tasks[0].dependsOn = ["K99"];
broken.tasks[1].commits = ["deadbee"];
broken.features[0].modules = ["M-MISSING"];
const issues = stateTool.validateState(broken, { checkGit: true });
assert.ok(issues.some(issue => issue.includes("unknown task dependency K99")));
assert.ok(issues.some(issue => issue.includes("unknown module M-MISSING")));
assert.ok(issues.some(issue => issue.includes("commit not found deadbee")));

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lw-project-state-"));
const tempFile = path.join(tempDir, "project-state.json");
try {
  fs.copyFileSync(stateTool.STATE_PATH, tempFile);
  const originalExit = process.exitCode;
  stateTool.cli(["claim", "K09", "deepseek", "dev/deepseek"], { file: tempFile });
  assert.notEqual(process.exitCode, 1);
  const afterClaim = stateTool.readState(tempFile);
  assert.equal(afterClaim.current.taskId, "K09");
  assert.equal(afterClaim.tasks.find(task => task.id === "K09").assignee, "deepseek");
  stateTool.cli(["release", "K09", "deepseek"], { file: tempFile });
  assert.notEqual(process.exitCode, 1);
  const afterRelease = stateTool.readState(tempFile);
  assert.equal(afterRelease.current.taskId, null);
  assert.equal(afterRelease.tasks.find(task => task.id === "K09").status, "open");
  process.exitCode = originalExit;
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
console.log("Project-state validation, lookup, duplicate-claim guard, model routing, release and temp-file claim CLI passed");
