// Structured project state: validation, queries and lightweight task claims.
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const ROOT = path.resolve(__dirname, "..");
const STATE_PATH = path.join(ROOT, "docs", "project-state.json");
const FEATURE_STATUS = new Set(["implemented", "partial", "defective", "unimplemented"]);
const TASK_STATUS = new Set(["open", "in_progress", "blocked", "waiting_model", "mitigated", "fixed"]);
const RISK = new Set(["low", "medium", "high"]);
const MODEL = new Set(["deepseek", "gpt", "human", "unassigned"]);

function readState(file = STATE_PATH) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function validateState(state, { root = ROOT, checkGit = true } = {}) {
  const issues = [];
  if (state?.schema !== 1) issues.push("schema must be 1");
  for (const key of ["features", "modules", "tasks", "decisions"]) if (!Array.isArray(state?.[key])) issues.push(`${key} must be an array`);
  if (issues.length) return issues;
  const exists = rel => fs.existsSync(path.join(root, rel));
  const duplicate = (items, label) => {
    const seen = new Set();
    for (const id of items) {
      if (!id || seen.has(id)) issues.push(`duplicate/missing ${label}: ${id}`);
      seen.add(id);
    }
  };
  duplicate(state.features.map(item => item.id), "feature id");
  duplicate(state.modules.map(item => item.id), "module id");
  duplicate(state.tasks.map(item => item.id), "task id");
  duplicate(state.decisions.map(item => item.id), "decision id");
  const featureIds = new Set(state.features.map(item => item.id));
  const moduleIds = new Set(state.modules.map(item => item.id));
  const taskIds = new Set(state.tasks.map(item => item.id));
  const decisionIds = new Set(state.decisions.map(item => item.id));
  for (const item of state.features) {
    if (!FEATURE_STATUS.has(item.status)) issues.push(`${item.id}: invalid feature status ${item.status}`);
    for (const file of item.entrypoints || []) if (!exists(file)) issues.push(`${item.id}: missing entrypoint ${file}`);
    for (const id of item.modules || []) if (!moduleIds.has(id)) issues.push(`${item.id}: unknown module ${id}`);
    for (const id of item.issues || []) if (!taskIds.has(id)) issues.push(`${item.id}: unknown issue ${id}`);
    if (!item.name || !item.summary) issues.push(`${item.id}: name/summary required`);
  }
  for (const item of state.modules) {
    if (!item.name) issues.push(`${item.id}: name required`);
    for (const file of item.entrypoints || []) if (!exists(file)) issues.push(`${item.id}: missing entrypoint ${file}`);
    for (const id of item.dependsOn || []) if (!moduleIds.has(id)) issues.push(`${item.id}: unknown dependency ${id}`);
    for (const file of item.docs || []) if (!exists(file)) issues.push(`${item.id}: missing doc ${file}`);
  }
  for (const item of state.tasks) {
    if (!/^K\d{2}$/.test(item.id)) issues.push(`${item.id}: task id must be Kxx`);
    if (!item.title || !item.acceptance) issues.push(`${item.id}: title/acceptance required`);
    if (!TASK_STATUS.has(item.status)) issues.push(`${item.id}: invalid status ${item.status}`);
    if (!RISK.has(item.risk)) issues.push(`${item.id}: invalid risk ${item.risk}`);
    if (!MODEL.has(item.model)) issues.push(`${item.id}: invalid model ${item.model}`);
    for (const id of item.dependsOn || []) if (!taskIds.has(id)) issues.push(`${item.id}: unknown task dependency ${id}`);
    for (const file of item.files || []) if (!exists(file)) issues.push(`${item.id}: missing file ${file}`);
    if (item.status === "in_progress" && (!item.assignee || !item.claimedAt)) issues.push(`${item.id}: in_progress requires assignee/claimedAt`);
    if (["fixed", "mitigated"].includes(item.status) && !(item.commits || []).length) issues.push(`${item.id}: ${item.status} requires commit evidence`);
    for (const sha of item.commits || []) {
      if (!/^[0-9a-f]{7,40}$/.test(sha)) issues.push(`${item.id}: invalid commit ${sha}`);
      else if (checkGit) {
        try { cp.execFileSync("git", ["cat-file", "-e", `${sha}^{commit}`], { cwd: root, stdio: "ignore" }); }
        catch { issues.push(`${item.id}: commit not found ${sha}`); }
      }
    }
  }
  for (const item of state.decisions) if (!decisionIds.has(item.id) || !item.title || !item.status) issues.push(`invalid decision ${item.id}`);
  for (const [id, file] of Object.entries(state.documents || {})) if (!exists(file)) issues.push(`document ${id}: missing ${file}`);
  const decisionsText = exists("docs/DECISIONS.md") ? fs.readFileSync(path.join(root, "docs/DECISIONS.md"), "utf8") : "";
  for (const id of decisionIds) if (!decisionsText.includes(`## ${id} `)) issues.push(`decision ${id}: missing in docs/DECISIONS.md`);
  const active = state.tasks.filter(item => item.status === "in_progress");
  if (state.current?.taskId) {
    const current = state.tasks.find(item => item.id === state.current.taskId);
    if (!current || current.status !== "in_progress") issues.push(`current.taskId ${state.current.taskId} is not in_progress`);
    if (active.length !== 1) issues.push("exactly one in_progress task is required while current.taskId is set");
  } else if (active.length) issues.push("in_progress task exists but current.taskId is empty");
  for (const id of state.current?.nextTaskIds || []) {
    const task = state.tasks.find(item => item.id === id);
    if (!task) issues.push(`nextTaskIds: unknown ${id}`);
    else if (["fixed", "in_progress"].includes(task.status)) issues.push(`nextTaskIds: ${id} is not actionable`);
  }
  if (state.latestRelease?.commit && checkGit) {
    try { cp.execFileSync("git", ["cat-file", "-e", `${state.latestRelease.commit}^{commit}`], { cwd: root, stdio: "ignore" }); }
    catch { issues.push(`latestRelease.commit not found ${state.latestRelease.commit}`); }
  }
  return issues;
}

function claimTask(state, id, model, branch, now = new Date().toISOString()) {
  const next = structuredClone(state);
  const task = next.tasks.find(item => item.id === id);
  if (!task) throw Error(`未知任务 ${id}`);
  if (task.status === "in_progress") throw Error(`${id} 已由 ${task.assignee || "其他 Agent"} 认领`);
  if (!["open", "waiting_model"].includes(task.status)) throw Error(`${id} 当前状态 ${task.status} 不可认领`);
  if (task.model !== "unassigned" && task.model !== model) throw Error(`${id} 指定由 ${task.model} 执行；${model} 不接管`);
  const active = next.tasks.find(item => item.status === "in_progress");
  if (active) throw Error(`已有进行中的任务 ${active.id}（${active.assignee}）；先完成或释放，或使用独立工作区协调`);
  task.previousStatus = task.status;
  task.status = "in_progress";
  task.assignee = model;
  task.claimedAt = now;
  task.branch = branch;
  next.current = next.current || {};
  next.current.taskId = id;
  next.current.summary = `${model} 正在执行 ${id}：${task.title}`;
  next.current.nextTaskIds = (next.current.nextTaskIds || []).filter(value => value !== id);
  next.updatedAt = now;
  next.updatedBy = model;
  return next;
}

function releaseTask(state, id, model, now = new Date().toISOString()) {
  const next = structuredClone(state);
  const task = next.tasks.find(item => item.id === id);
  if (!task) throw Error(`未知任务 ${id}`);
  if (task.status !== "in_progress") throw Error(`${id} 当前不是进行中状态`);
  if (model && task.assignee !== model) throw Error(`${id} 由 ${task.assignee} 认领，${model} 不能释放`);
  task.status = task.previousStatus === "waiting_model" ? "waiting_model" : "open";
  delete task.previousStatus;
  delete task.assignee;
  delete task.claimedAt;
  delete task.branch;
  if (!next.current || next.current.taskId === id) next.current = { ...(next.current || {}), taskId: null, summary: `已释放 ${id}，等待重新认领或继续下一步。` };
  next.current.nextTaskIds = [id, ...(next.current.nextTaskIds || []).filter(value => value !== id)];
  next.updatedAt = now;
  next.updatedBy = model || "unassigned";
  return next;
}

function taskView(item) {
  return `[${item.id}] ${item.status} · ${item.risk} · ${item.model}${item.assignee ? `/${item.assignee}` : ""} · ${item.title}`;
}

function statusText(state) {
  const featureCounts = Object.fromEntries([...FEATURE_STATUS].map(key => [key, state.features.filter(item => item.status === key).length]));
  const taskCounts = Object.fromEntries([...TASK_STATUS].map(key => [key, state.tasks.filter(item => item.status === key).length]));
  const lines = [
    `LifeWorkshop 项目状态 · 更新 ${state.updatedAt} · ${state.updatedBy}`,
    `当前任务：${state.current?.taskId || "无"} — ${state.current?.summary || ""}`,
    `下一步候选：${(state.current?.nextTaskIds || []).join("、") || "无"}`,
    `功能：${Object.entries(featureCounts).map(([key, value]) => `${key} ${value}`).join(" / ")}`,
    `任务：${Object.entries(taskCounts).filter(([, value]) => value).map(([key, value]) => `${key} ${value}`).join(" / ")}`,
    `最新发行：${state.latestRelease?.version || "无"} ${state.latestRelease?.url || ""}`,
    "待处理任务：",
    ...state.tasks.filter(item => !["fixed"].includes(item.status)).map(item => "  " + taskView(item)),
    "功能地图：",
    ...state.features.map(item => `  ${item.id} ${item.status} · ${item.name}`),
    `文档：${Object.values(state.documents || {}).join(" · ")}`,
  ];
  return lines.join("\n");
}

function detailOf(item, kind) {
  const lines = [taskView(item)];
  for (const key of ["acceptance", "blockers", "dependsOn", "commits", "files"]) {
    if (item[key] !== undefined && (!Array.isArray(item[key]) || item[key].length)) lines.push(`${key}: ${Array.isArray(item[key]) ? item[key].join(", ") : item[key]}`);
  }
  if (kind === "feature") {
    for (const key of ["summary", "entrypoints", "modules", "issues", "tests"]) if (item[key] !== undefined) lines.push(`${key}: ${Array.isArray(item[key]) ? item[key].join(", ") : item[key]}`);
  } else {
    for (const key of ["model", "status", "risk", "assignee", "branch", "claimedAt"]) if (item[key] !== undefined) lines.push(`${key}: ${item[key]}`);
  }
  return lines.join("\n");
}

function lookup(state, terms) {
  const words = terms.join(" ").toLowerCase();
  const hits = [];
  for (const item of state.tasks) if ([item.id, item.title, item.acceptance, ...(item.files || [])].join(" ").toLowerCase().includes(words)) hits.push(taskView(item));
  for (const item of state.features) if ([item.id, item.name, item.summary, ...(item.entrypoints || [])].join(" ").toLowerCase().includes(words)) hits.push(`[${item.id}] ${item.status} · ${item.name}`);
  for (const item of state.modules) if ([item.id, item.name, item.responsibilities?.join(" "), ...(item.entrypoints || [])].join(" ").toLowerCase().includes(words)) hits.push(`[${item.id}] ${item.name} · ${(item.entrypoints || []).join(", ")}`);
  return hits;
}

function cli(args, { root = ROOT, file = STATE_PATH } = {}) {
  const [command, ...rest] = args;
  try {
    const state = readState(file);
    if (command === "status") { console.log(statusText(state)); return; }
    if (command === "tasks") {
      const filter = rest[0];
      for (const item of state.tasks.filter(item => !filter || item.status === filter || item.model === filter)) console.log(taskView(item));
      return;
    }
    if (command === "task") {
      if (!rest[0]) { for (const item of state.tasks) console.log(taskView(item)); return; }
      const item = state.tasks.find(item => item.id.toLowerCase() === rest[0].toLowerCase());
      if (!item) throw Error(`未找到任务 ${rest[0]}；可运行 task 查看全部`);
      console.log(detailOf(item, "task")); return;
    }
    if (command === "features") { for (const item of state.features) console.log(`[${item.id}] ${item.status} · ${item.name}`); return; }
    if (command === "feature") {
      if (!rest[0]) { console.log("用法：feature <F-ID> 或 features"); return; }
      const item = state.features.find(item => item.id.toLowerCase() === rest[0].toLowerCase());
      if (!item) throw Error(`未找到功能 ${rest[0]}`);
      console.log(detailOf(item, "feature")); return;
    }
    if (command === "lookup") {
      if (!rest.length) throw Error("用法：lookup <关键词> [更多关键词]");
      const hits = lookup(state, rest);
      console.log(hits.length ? hits.join("\n") : "未找到匹配功能/模块/任务；先查看 status 再决定是否新建任务，避免重复。"); return;
    }
    if (command === "claim") {
      if (rest.length < 2) throw Error("用法：claim <任务ID> <deepseek|gpt|human> [branch]");
      let branch = rest[2];
      if (!branch) { try { branch = cp.execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: root, encoding: "utf8" }).trim(); } catch { branch = "unknown"; } }
      const next = claimTask(state, rest[0], rest[1], branch);
      const problems = validateState(next, { root, checkGit: true });
      if (problems.length) throw Error("认领后状态未通过校验：\n" + problems.join("\n"));
      fs.writeFileSync(file, JSON.stringify(next, null, 2) + "\n", "utf8");
      console.log(`已认领 ${rest[0]} -> ${rest[1]} @ ${branch}`); return;
    }
    if (command === "release") {
      if (!rest[0]) throw Error("用法：release <任务ID> [model]");
      const next = releaseTask(state, rest[0], rest[1]);
      const problems = validateState(next, { root, checkGit: true });
      if (problems.length) throw Error("释放后状态未通过校验：\n" + problems.join("\n"));
      fs.writeFileSync(file, JSON.stringify(next, null, 2) + "\n", "utf8");
      console.log(`已释放 ${rest[0]}`); return;
    }
    throw Error("用法：status | tasks [status/model] | task <ID> | features | feature <ID> | lookup <关键词...> | claim <ID> <model> [branch] | release <ID> [model]");
  } catch (error) {
    console.error(String(error.message || error));
    process.exitCode = 1;
  }
}

module.exports = { ROOT, STATE_PATH, FEATURE_STATUS, TASK_STATUS, readState, validateState, claimTask, releaseTask, statusText, lookup, cli };
if (require.main === module) cli(process.argv.slice(2));
