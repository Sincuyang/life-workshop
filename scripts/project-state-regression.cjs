const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const cp = require("node:child_process");
const stateTool = require("./project-state.cjs");

(async () => {
  const liveState = stateTool.readState();
  assert.deepEqual(stateTool.validateState(liveState), []);
  assert.equal(liveState.schema, 2);
  // Lifecycle assertions use a clean equivalent fixture; real agents may legitimately hold active claims.
  const state = structuredClone(liveState);
  for (const task of state.tasks) {
    if (!["in_progress", "waiting_review", "waiting_merge"].includes(task.status)) continue;
    task.status = task.previousStatus === "paused" ? "paused" : "pending_claim";
    for (const key of ["previousStatus", "assignee", "claimedAt", "leaseExpiresAt", "branch", "worktree", "session", "writeScope"]) delete task[key];
  }
  // Only the structural validation above reads live assignments. Exercise fixed lifecycle roles.
  for (const [id, model, status, file] of [
    ["K01", "deepseek", "pending_claim", "scripts/smoke.ps1"],
    ["K09", "deepseek", "pending_claim", "scripts/creative-checks.cjs"],
    ["K04", "gpt", "paused", "src/index.css"],
  ]) {
    const row = state.tasks.find(t => t.id === id);
    Object.assign(row, { status, model, files: [file], dependsOn: [], commits: [] });
    for (const field of ["session", "writeScope", "worktree", "branch", "previousStatus", "assignee", "leaseExpiresAt"]) delete row[field];
  }
  state.current.activeTaskIds = [];
  state.current.nextTaskIds = state.tasks.filter(task => ["pending_claim", "paused", "pending_analysis"].includes(task.status)).slice(0, 2).map(task => task.id);
  assert.match(stateTool.statusText(state), /LifeWorkshop 项目状态/);
  assert.ok(stateTool.lookup(state, ["备份"]).some(line => line.startsWith("[F-BACKUP]")));
  assert.ok(stateTool.lookup(state, ["恢复"]).some(line => line.startsWith("[K02]")));

  const t0 = "2026-12-27T01:00:00.000Z";
  // Keep lease checks on the fixture clock, including when LW_LOCK_TTL_MS is configured.
  const leaseMs = Number(process.env.LW_LOCK_TTL_MS || 4 * 60 * 60 * 1000);
  const expiryMs = Date.parse(t0) + leaseMs;
  const atExpiry = new Date(expiryMs).toISOString();
  const claimed = stateTool.claimTask(state, "K01", "deepseek", "task/K01", t0);
  assert.equal(claimed.tasks.find(t => t.id === "K01").leaseExpiresAt, atExpiry);
  assert.equal(claimed.tasks.find(t => t.id === "K01").status, "in_progress");
  assert.ok(claimed.current.activeTaskIds.includes("K01"));
  assert.equal(state.tasks.find(t => t.id === "K01").status, "pending_claim", "pure claim must not mutate input");
  assert.equal(claimed.events.at(-1).type, "task.claimed");
  assert.throws(() => stateTool.claimTask(claimed, "K01", "deepseek", "other", t0), /已由 deepseek 认领/);
  const justBefore = new Date(expiryMs - 1).toISOString();
  assert.throws(() => stateTool.claimTask(claimed, "K01", "deepseek", "other", justBefore), /已由 deepseek 认领/);

  const parallel = stateTool.claimTask(claimed, "K09", "deepseek", "task/K09", t0);
  assert.deepEqual(parallel.current.activeTaskIds, ["K01", "K09"], "independent paths may be claimed in parallel");
  const together = stateTool.progressTask(parallel, "K01", "deepseek", "已定位旧脚本失败点", t0, "1cea779");
  assert.equal(together.tasks.find(t => t.id === "K01").progress.at(-1).commit, "1cea779");
  assert.throws(() => stateTool.heartbeatTask(parallel, "K01", "gpt", t0), /未由 gpt 认领/);
  const halfway = new Date(Date.parse(t0) + Math.floor(leaseMs / 2)).toISOString();
  const beat = stateTool.heartbeatTask(parallel, "K01", "deepseek", halfway);
  assert.ok(Date.parse(beat.tasks.find(t => t.id === "K01").leaseExpiresAt) > Date.parse(claimed.tasks.find(t => t.id === "K01").leaseExpiresAt));
  assert.throws(() => stateTool.claimTask(beat, "K01", "deepseek", "other", atExpiry), /已由 deepseek 认领/);
  assert.throws(() => stateTool.claimTask(parallel, "K04", "deepseek", "task/K04", t0), /推荐由 gpt 执行/);
  const gptTask = stateTool.claimTask(parallel, "K04", "gpt", "task/K04", t0);
  assert.equal(gptTask.tasks.find(t => t.id === "K04").assignee, "gpt");
  const overlapping = structuredClone(state);
  overlapping.tasks.find(t => t.id === "K09").files.push("scripts/smoke.ps1");
  const firstClaim = stateTool.claimTask(overlapping, "K09", "deepseek", "task/K09", t0);
  assert.throws(() => stateTool.claimTask(firstClaim, "K01", "deepseek", "task/K01", t0), /修改重叠文件/);

  const takeover = stateTool.claimTask(together, "K01", "deepseek", "task/K01-takeover", atExpiry);
  assert.equal(takeover.tasks.find(t => t.id === "K01").progress.at(-1).commit, "1cea779");
  assert.deepEqual(takeover.events.slice(-2).map(e => e.type), ["lock.expired", "task.claimed"]);
  const expired = stateTool.claimTask(parallel, "K01", "deepseek", "task/K01-takeover", new Date(expiryMs + 1).toISOString());
  assert.equal(expired.tasks.find(t => t.id === "K01").assignee, "deepseek");
  assert.ok(expired.events.some(e => e.type === "lock.expired"));
  const released = stateTool.releaseTask(expired, "K01", "deepseek", new Date(expiryMs + 60000).toISOString());
  assert.equal(released.tasks.find(t => t.id === "K01").status, "pending_claim");
  assert.equal(released.tasks.find(t => t.id === "K09").status, "in_progress", "releasing one task leaves the parallel claim intact");

  const review = stateTool.transitionTask(parallel, "K01", "deepseek", "waiting_review", "2026-12-27T01:40:00.000Z", "等待复核", "1cea779");
  assert.equal(review.tasks.find(t => t.id === "K01").status, "waiting_review");
  assert.ok(review.events.some(e => e.type === "review.requested"));
  const queued = stateTool.transitionTask(review, "K01", "gpt", "waiting_merge", "2026-12-27T01:45:00.000Z", "复核通过");
  assert.equal(queued.tasks.find(t => t.id === "K01").status, "waiting_merge");
  assert.ok(queued.events.some(e => e.type === "review.approved"));
  const done = stateTool.transitionTask(queued, "K01", "deepseek", "completed", "2026-12-27T01:50:00.000Z", "合并完成", "1cea779");
  assert.equal(done.tasks.find(t => t.id === "K01").status, "completed");
  assert.ok(done.events.some(e => e.type === "task.completed"));
  assert.throws(() => stateTool.transitionTask(claimed, "K02", "deepseek", "completed", t0, "skip"), /不允许/);
  const messaged = stateTool.addMessage(parallel, "K09", "deepseek", "interface.changed", "测试记录接口变更", t0, "1cea779");
  assert.ok(messaged.events.some(e => e.type === "interface.changed" && e.commit === "1cea779"));

  const preview = stateTool.intake(state, "优化积分统计界面；修复同步冲突提示", t0, false);
  assert.ok(preview.proposals.length >= 2);
  assert.ok(preview.proposals.some(p => p.risk === "high"));
  assert.ok(preview.proposals.some(p => p.model === "deepseek"));
  const added = stateTool.intake(state, "为图库增加批量导出按钮", t0, true);
  assert.equal(added.added.length, 1);
  assert.equal(added.state.tasks.at(-1).status, "pending_analysis");
  assert.equal(added.state.tasks.at(-1).source, "intake");

  const broken = structuredClone(state);
  broken.tasks[0].dependsOn = ["K-invalid-fixture"];
  broken.tasks[1].commits = ["deadbee"];
  broken.features[0].modules = ["M-MISSING"];
  broken.current.activeTaskIds = ["K09"];
  const issues = stateTool.validateState(broken, { checkGit: true });
  assert.ok(issues.some(issue => issue.includes("unknown dependency K-invalid-fixture")));
  assert.ok(issues.some(issue => issue.includes("unknown module M-MISSING")));
  assert.ok(issues.some(issue => issue.includes("commit not found deadbee")));
  assert.ok(issues.some(issue => issue.includes("current.activeTaskIds")));

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lw-project-state-"));
  try {
    fs.mkdirSync(path.join(tempRoot, "docs"), { recursive: true });
    fs.mkdirSync(path.join(tempRoot, ".git"), { recursive: true });
    fs.writeFileSync(path.join(tempRoot, "docs", "project-state.json"), JSON.stringify(state));
    const worker = "const tool=require(" + JSON.stringify(path.join(stateTool.ROOT, "scripts", "project-state.cjs")) + ");const root=process.argv[1];try{tool.mutateState(root,s=>tool.claimTask(s,\"K09\",\"deepseek\",\"race\",new Date().toISOString())," + JSON.stringify(stateTool.ROOT) + ");console.log(\"ACQUIRED\")}catch(e){console.log(\"REJECTED \"+e.message)}";
    const spawnWorker = () => new Promise((resolve, reject) => { const child = cp.spawn(process.execPath, ["-e", worker, tempRoot], { stdio: ["ignore", "pipe", "pipe"] }); let out = "", err = ""; child.stdout.on("data", d => out += d); child.stderr.on("data", d => err += d); child.on("exit", code => resolve({ code, out: out.trim(), err: err.trim() })); child.on("error", reject); });
    const results = await Promise.all([spawnWorker(), spawnWorker(), spawnWorker(), spawnWorker()]);
    assert.equal(results.filter(r => r.out.includes("ACQUIRED")).length, 1, results.map(r => r.out + r.err).join("\n"));
    const shared = stateTool.readShared(tempRoot);
    assert.equal(shared.tasks.find(t => t.id === "K09").assignee, "deepseek");
    stateTool.mutateState(tempRoot, s => stateTool.releaseTask(s, "K09", "deepseek"), stateTool.ROOT);
    assert.equal(stateTool.readShared(tempRoot).tasks.find(t => t.id === "K09").status, "pending_claim");
  } finally { fs.rmSync(tempRoot, { recursive: true, force: true }); }
  console.log("Project-state v2 validation, lookup, atomic parallel claim, model routing, lease takeover, progress, messages, review/merge flow and intake passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
