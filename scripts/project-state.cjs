// Shared project state: validation, natural-language intake, atomic claims, worktrees, progress and events.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const cp = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const STATE_PATH = path.join(ROOT, "docs", "project-state.json");
const FEATURE_STATUS = new Set(["implemented", "partial", "defective", "unimplemented"]);
const TASK_STATUS = new Set(["pending_analysis", "pending_claim", "in_progress", "blocked", "waiting_review", "waiting_merge", "completed", "paused"]);
const RISK = new Set(["low", "medium", "high"]);
const COMPLEXITY = new Set(["low", "medium", "high"]);
const MODEL = new Set(["deepseek", "gpt", "human", "unassigned"]);
const ACTIVE = new Set(["in_progress", "waiting_review", "waiting_merge"]);
const DEFAULT_TTL = Number(process.env.LW_LOCK_TTL_MS || 4 * 60 * 60 * 1000);
const sleepCell = new Int32Array(new SharedArrayBuffer(4));

// Normally completion needs a real commit. The only exception is a delivery the
// user explicitly accepted while forbidding commit/push: keep commits empty and
// require a recorded approval basis rather than inventing or borrowing a SHA.
function hasCompletionEvidence(task) {
 return Boolean((task.commits || []).length || (task.completionEvidence?.kind === "user-approved-uncommitted-delivery" && task.completionEvidence.approvedBy === "user" && task.completionEvidence.noCommitRequested === true && task.completionEvidence.recordedAt && task.completionEvidence.approval && task.completionEvidence.worktreeHead));
}

function wait(ms) { Atomics.wait(sleepCell, 0, 0, ms); }
function git(root, args, options = {}) { return cp.execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 16e6, ...options }); }
function readState(file = STATE_PATH) { return JSON.parse(fs.readFileSync(file, "utf8")); }

function sharedPaths(root = ROOT) {
  let common;
  const dotGit = path.join(root, ".git");
  const hasGit = fs.existsSync(dotGit) && (fs.statSync(dotGit).isFile() || fs.existsSync(path.join(dotGit, "HEAD")));
  if (hasGit) { try { common = path.resolve(root, git(root, ["rev-parse", "--git-common-dir"]).trim()); } catch { common = dotGit; } }
  else common = dotGit;
  const dir = path.join(common, "lifeworkshop");
  return { dir, file: path.join(dir, "state.json"), lock: path.join(dir, "state.lock") };
}

function readShared(root = ROOT) {
  const shared = sharedPaths(root);
  return fs.existsSync(shared.file) ? readState(shared.file) : readState(path.join(root, "docs", "project-state.json"));
}

function writeMirror(root, state) {
  const file = path.join(root, "docs", "project-state.json");
  if (fs.existsSync(path.dirname(file))) fs.writeFileSync(file, JSON.stringify(state, null, 2) + "\n", "utf8");
}

// Atomic across sessions/processes and linked worktrees sharing the same Git common dir.
function mutateState(root, change, validationRoot = root) {
  const shared = sharedPaths(root);
  fs.mkdirSync(shared.dir, { recursive: true });
  const started = Date.now();
  while (true) {
    try { fs.mkdirSync(shared.lock); fs.writeFileSync(path.join(shared.lock, "owner"), `${process.pid} ${new Date().toISOString()}`); break; }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      try { if (Date.now() - fs.statSync(shared.lock).mtimeMs > 30000) { fs.rmSync(shared.lock, { recursive: true, force: true }); continue; } } catch {}
      if (Date.now() - started > 8000) throw Error("项目状态锁被占用超过 8 秒；请检查其他 Agent 或过期锁目录 " + shared.lock);
      wait(25);
    }
  }
  try {
    const before = readShared(root);
    const next = change(before);
    const issues = validateState(next, { root: validationRoot, checkGit: true });
    if (issues.length) throw Error("状态变更未通过校验：\n" + issues.join("\n"));
    const temp = shared.file + "." + process.pid + ".tmp";
    fs.writeFileSync(temp, JSON.stringify(next, null, 2) + "\n", "utf8");
    fs.renameSync(temp, shared.file);
    writeMirror(root, next);
    return next;
  } finally { fs.rmSync(shared.lock, { recursive: true, force: true }); }
}

function syncState(root = ROOT) {
  const shared = sharedPaths(root);
  if (!fs.existsSync(shared.file)) {
    fs.mkdirSync(shared.dir, { recursive: true });
    fs.copyFileSync(path.join(root, "docs", "project-state.json"), shared.file);
  }
  const state = readState(shared.file);
  const issues = validateState(state, { root, checkGit: true });
  if (issues.length) throw Error(issues.join("\n"));
  writeMirror(root, state);
  return state;
}

function validateState(state, { root = ROOT, checkGit = true } = {}) {
  const issues = [];
  if (state?.schema !== 2) issues.push("schema must be 2");
  for (const key of ["features", "modules", "tasks", "decisions", "events"]) if (!Array.isArray(state?.[key])) issues.push(`${key} must be an array`);
  if (issues.length) return issues;
  const exists = rel => fs.existsSync(path.join(root, rel));
  const unique = (items, label) => { const seen = new Set(); for (const id of items) { if (!id || seen.has(id)) issues.push(`duplicate/missing ${label}: ${id}`); seen.add(id); } };
  unique(state.features.map(x => x.id), "feature id");
  unique(state.modules.map(x => x.id), "module id");
  unique(state.tasks.map(x => x.id), "task id");
  unique(state.decisions.map(x => x.id), "decision id");
  unique(state.events.map(x => x.id), "event id");
  const featureIds = new Set(state.features.map(x => x.id));
  const moduleIds = new Set(state.modules.map(x => x.id));
  const tasks = new Map(state.tasks.map(x => [x.id, x]));
  for (const item of state.features) {
    if (!featureIds.has(item.id) || !FEATURE_STATUS.has(item.status) || !item.name || !item.summary) issues.push(`${item.id}: invalid feature`);
    for (const file of item.entrypoints || []) if (!exists(file)) issues.push(`${item.id}: missing entrypoint ${file}`);
    for (const id of item.modules || []) if (!moduleIds.has(id)) issues.push(`${item.id}: unknown module ${id}`);
    for (const id of item.issues || []) if (!tasks.has(id)) issues.push(`${item.id}: unknown issue ${id}`);
  }
  for (const item of state.modules) {
    if (!item.name) issues.push(`${item.id}: name required`);
    for (const file of item.entrypoints || []) if (!exists(file)) issues.push(`${item.id}: missing entrypoint ${file}`);
    for (const id of item.dependsOn || []) if (!moduleIds.has(id)) issues.push(`${item.id}: unknown dependency ${id}`);
    for (const file of item.docs || []) if (!exists(file)) issues.push(`${item.id}: missing doc ${file}`);
  }
  let previousId = 0;
  for (const item of state.tasks) {
    const n = Number(String(item.id).replace(/^K/, ""));
    if (!/^K\d{2,}$/.test(item.id) || n <= previousId) issues.push(`${item.id}: task ids must be increasing Kxx`);
    previousId = n;
    if (!item.title || !item.acceptance) issues.push(`${item.id}: title/acceptance required`);
    if (!TASK_STATUS.has(item.status)) issues.push(`${item.id}: invalid status ${item.status}`);
    if (!RISK.has(item.risk)) issues.push(`${item.id}: invalid risk ${item.risk}`);
    if (item.complexity && !COMPLEXITY.has(item.complexity)) issues.push(`${item.id}: invalid complexity ${item.complexity}`);
    if (!MODEL.has(item.model)) issues.push(`${item.id}: invalid model ${item.model}`);
    for (const id of item.dependsOn || []) if (!tasks.has(id)) issues.push(`${item.id}: unknown dependency ${id}`);
    for (const file of item.files || []) if (!exists(file)) issues.push(`${item.id}: missing file ${file}`);
    if (item.status === "in_progress" && (!item.assignee || !item.claimedAt || !item.leaseExpiresAt)) issues.push(`${item.id}: in_progress requires assignee/claimedAt/leaseExpiresAt`);
    if (item.status === "completed" && !hasCompletionEvidence(item)) issues.push(`${item.id}: ${item.status} requires commit evidence or explicit user-approved uncommitted completion`);
    for (const sha of item.commits || []) {
      if (!/^[0-9a-f]{7,40}$/.test(sha)) issues.push(`${item.id}: invalid commit ${sha}`);
      else if (checkGit) { try { git(root, ["cat-file", "-e", `${sha}^{commit}`], { stdio: "ignore" }); } catch { issues.push(`${item.id}: commit not found ${sha}`); } }
    }
  }
  for (const item of state.decisions) if (!/^D\d{2}$/.test(item.id) || !item.title || !item.status) issues.push(`invalid decision ${item.id}`);
  for (const [id, file] of Object.entries(state.documents || {})) if (!exists(file)) issues.push(`document ${id}: missing ${file}`);
  if (exists("docs/DECISIONS.md")) for (const item of state.decisions) if (!fs.readFileSync(path.join(root, "docs/DECISIONS.md"), "utf8").includes(`## ${item.id} `)) issues.push(`decision ${item.id}: missing in docs/DECISIONS.md`);
  const active = state.tasks.filter(x => x.status === "in_progress").map(x => x.id).sort();
  if (!state.current || typeof state.current !== "object") issues.push("current object required");
  else {
    if (JSON.stringify([...(state.current.activeTaskIds || [])].sort()) !== JSON.stringify(active)) issues.push("current.activeTaskIds must equal in_progress task ids");
    for (const id of state.current.nextTaskIds || []) if (!tasks.has(id) || !["pending_claim", "paused", "pending_analysis"].includes(tasks.get(id).status)) issues.push(`nextTaskIds: ${id} is not actionable`);
  }
  for (const event of state.events) {
    if (!event.id || !event.type || !event.at || !event.message) issues.push("invalid event");
    if (!/^[a-z][a-z0-9_.-]+$/.test(event.type || "")) issues.push(`event type ${event.type}`);
    if (event.taskId && !tasks.has(event.taskId)) issues.push(`event ${event.id}: unknown task ${event.taskId}`);
    if (event.commit && checkGit) { try { git(root, ["cat-file", "-e", `${event.commit}^{commit}`], { stdio: "ignore" }); } catch { issues.push(`event ${event.id}: commit not found ${event.commit}`); } }
  }
  if (state.latestRelease?.commit && checkGit) { try { git(root, ["cat-file", "-e", `${state.latestRelease.commit}^{commit}`], { stdio: "ignore" }); } catch { issues.push(`latestRelease.commit not found ${state.latestRelease.commit}`); } }
  return issues;
}

function addEvent(state, type, data, now = new Date().toISOString()) {
  state.events = state.events || [];
  const event = { id: `evt-${now}-${state.events.length + 1}`, at: now, type, ...data };
  state.events.push(event);
  if (state.events.length > 300) state.events = state.events.slice(-300);
  return event;
}
function activeIds(state) { return state.tasks.filter(x => x.status === "in_progress").map(x => x.id).sort(); }
function refreshCurrent(state) { state.current.activeTaskIds = activeIds(state); state.current.nextTaskIds = (state.current.nextTaskIds || []).filter(id => state.tasks.some(x => x.id === id && ["pending_claim", "paused", "pending_analysis"].includes(x.status))); }
function overlap(a, b) { const left = new Set(a.files || []); return (b.files || []).some(file => left.has(file)); }

function claimTask(state, id, model, branch, now = new Date().toISOString(), options = {}) {
  if (!["deepseek", "gpt", "human"].includes(model)) throw Error("认领模型必须是 deepseek/gpt/human");
  const next = structuredClone(state);
  const task = next.tasks.find(x => x.id === id);
  if (!task) throw Error(`未知任务 ${id}`);
  const nowMs = Date.parse(now);
  const ttl = options.ttlMs || DEFAULT_TTL;
  let takeover = false;
  if (task.status === "in_progress") {
    const expiry = Date.parse(task.leaseExpiresAt || "");
    if (!Number.isFinite(expiry) || nowMs < expiry) throw Error(`${id} 已由 ${task.assignee || "其他 Agent"} 认领，租约到 ${task.leaseExpiresAt || "未知"}`);
    takeover = true;
  } else if (!["pending_claim", "paused"].includes(task.status)) throw Error(`${id} 当前状态 ${task.status} 不可认领`);
  if (!options.override && task.model !== "unassigned" && task.model !== model) throw Error(`${id} 推荐由 ${task.model} 执行；${model} 请先 reassign 或使用 --override 说明原因`);
  for (const dep of task.dependsOn || []) { const required = next.tasks.find(x => x.id === dep); if (required.status !== "completed") throw Error(`${id} 依赖 ${dep} 尚未 completed（当前 ${required.status}）`); }
  const conflicts = next.tasks.filter(x => x.id !== id && x.status === "in_progress" && (Date.parse(x.leaseExpiresAt || "") > nowMs || !x.leaseExpiresAt) && overlap(task, x));
  if (conflicts.length) throw Error(`${id} 与进行中任务 ${conflicts.map(x => x.id).join(",")} 修改重叠文件：${task.files.filter(f => conflicts.some(x => (x.files || []).includes(f))).join(", ")}`);
  if (takeover) addEvent(next, "lock.expired", { taskId: id, from: task.assignee, to: model, message: `租约 ${task.leaseExpiresAt} 过期，${model} 接管；保留已有进度。` }, now);
  if (task.status !== "in_progress") task.previousStatus = task.status;
  task.status = "in_progress";
  task.assignee = model;
  task.claimedAt = now;
  task.leaseExpiresAt = new Date(nowMs + ttl).toISOString();
  task.branch = branch;
  if (options.worktree) task.worktree = options.worktree;
  addEvent(next, "task.claimed", { taskId: id, from: model, message: `${model} 认领 ${id} @ ${branch}${options.override ? "（override：" + (options.reason || "人工调整") + "）" : ""}` }, now);
  next.updatedAt = now; next.updatedBy = model;
  next.current.summary = `${model} 正在执行 ${id}：${task.title}`;
  refreshCurrent(next);
  return next;
}

function requireOwner(task, model) {
  if (task.status !== "in_progress" || task.assignee !== model) throw Error(`${task.id} 未由 ${model} 认领；当前 ${task.status}/${task.assignee || "无"}`);
}
function heartbeatTask(state, id, model, now = new Date().toISOString(), ttl = DEFAULT_TTL) {
  const next = structuredClone(state); const task = next.tasks.find(x => x.id === id); if (!task) throw Error(`未知任务 ${id}`);
  requireOwner(task, model); task.leaseExpiresAt = new Date(Date.parse(now) + ttl).toISOString();
  addEvent(next, "task.heartbeat", { taskId: id, from: model, message: `续租至 ${task.leaseExpiresAt}` }, now);
  next.updatedAt = now; next.updatedBy = model; return next;
}
function releaseTask(state, id, model, now = new Date().toISOString()) {
  const next = structuredClone(state); const task = next.tasks.find(x => x.id === id); if (!task) throw Error(`未知任务 ${id}`);
  if (!task.assignee || (model && task.assignee !== model)) throw Error(`${id} 由 ${task.assignee} 认领，${model} 不能释放`);
  task.status = task.previousStatus === "paused" ? "paused" : "pending_claim";
  for (const key of ["previousStatus", "assignee", "claimedAt", "leaseExpiresAt", "branch", "worktree"]) delete task[key];
  addEvent(next, "task.released", { taskId: id, from: model, message: `${model} 释放 ${id}` }, now);
  refreshCurrent(next); next.current.nextTaskIds = [id, ...(next.current.nextTaskIds || []).filter(x => x !== id)];
  next.updatedAt = now; next.updatedBy = model; return next;
}
function progressTask(state, id, model, note, now = new Date().toISOString(), commit, gitHead) {
  if (!note || !note.trim()) throw Error("进度说明不能为空");
  const next = structuredClone(state); const task = next.tasks.find(x => x.id === id); if (!task) throw Error(`未知任务 ${id}`);
  requireOwner(task, model);
  task.progress = [...(task.progress || []), { at: now, by: model, note: note.trim(), ...(commit ? { commit } : {}), ...(gitHead ? { gitHead } : {}) }].slice(-50);
  addEvent(next, "task.progress", { taskId: id, from: model, ...(commit ? { commit } : {}), message: note.trim() }, now);
  next.updatedAt = now; next.updatedBy = model; return next;
}
function addMessage(state, taskId, from, type, message, now = new Date().toISOString(), commit, to) {
  if (!message) throw Error("消息内容不能为空"); if (!/^[a-z][a-z0-9_.-]+$/.test(type)) throw Error("非法消息类型");
  const next = structuredClone(state); if (!next.tasks.some(x => x.id === taskId)) throw Error(`未知任务 ${taskId}`);
  addEvent(next, type, { taskId, from, ...(to ? { to } : {}), ...(commit ? { commit } : {}), message }, now);
  next.updatedAt = now; next.updatedBy = from; return next;
}
function transitionTask(state, id, model, to, now = new Date().toISOString(), note = "", commit) {
  const next = structuredClone(state); const task = next.tasks.find(x => x.id === id); if (!task) throw Error(`未知任务 ${id}`);
  if (commit) { if (!/^[0-9a-f]{7,40}$/.test(commit)) throw Error("非法提交编号"); task.commits = [...new Set([...(task.commits || []), commit])]; }
  const from = task.status;
  const allowed = {
    pending_analysis: ["pending_claim", "paused"], pending_claim: ["paused", "blocked"], paused: ["pending_claim"],
    in_progress: ["waiting_review", "waiting_merge", "paused", "blocked"], blocked: ["pending_claim", "paused"],
    waiting_review: ["waiting_merge", "in_progress", "paused"], waiting_merge: ["completed"], completed: [],
  };
  if (!(allowed[from] || []).includes(to)) throw Error(`不允许 ${id} 从 ${from} 转为 ${to}`);
  if (to === "blocked" && !note.trim()) throw Error("阻塞必须提供原因"); if (to === "completed" && !hasCompletionEvidence(task)) throw Error("完成必须提供提交证据，或记录用户明确同意未提交交付的验收依据");
  if (from === "in_progress" && !["paused", "blocked"].includes(to)) { requireOwner(task, model); }
  task.status = to;
  if (["blocked", "paused"].includes(to)) { task.blockers = [...(task.blockers || []), note || `由 ${model} 暂停`].filter(Boolean); }
  if (["waiting_review", "waiting_merge", "completed"].includes(to)) { delete task.assignee; delete task.leaseExpiresAt; }
  if (["waiting_review", "waiting_merge"].includes(to)) { task.submittedBy = model; task.reviewNotes = note || task.reviewNotes; }
  const type = to === "waiting_review" ? "review.requested" : to === "waiting_merge" ? "review.approved" : to === "completed" ? "task.completed" : to === "blocked" ? "task.blocked" : `task.${to}`;
  addEvent(next, type, { taskId: id, from: model, ...(to ? { to } : {}), ...(commit ? { commit } : {}), message: note.trim() || `${id}: ${from} → ${to}` }, now);
  if (to === "completed") for (const dependent of next.tasks) if ((dependent.dependsOn || []).includes(id)) addEvent(next, "dependency.completed", { taskId: dependent.id, from: model, message: `依赖 ${id} 已完成` }, now);
  refreshCurrent(next); next.current.summary = `${id}: ${from} → ${to}`; next.updatedAt = now; next.updatedBy = model; return next;
}

function intake(state, text, now = new Date().toISOString(), add = false) {
  const clean = text.trim(); if (!clean) throw Error("需求文本不能为空");
  const clauses = clean.split(/[；;\n]+/).map(x => x.trim()).filter(x => x.length >= 4); if (!clauses.length) clauses.push(clean);
  const matches = lookup(state, [clean]).slice(0, 8);
  const tokens = clean.toLowerCase().split(/[^a-z0-9_\u4e00-\u9fff.-]+/).filter(x => x.length >= 2);
  const duplicates = state.tasks.filter(task => tokens.some(token => (task.title + " " + task.acceptance).toLowerCase().includes(token) && ["pending_analysis", "pending_claim", "in_progress", "waiting_review", "waiting_merge", "paused"].includes(task.status)));
  if (!add) return { added: [], matches, duplicates: duplicates.map(x => x.id), proposals: clauses.map(proposeTask) };
  const next = structuredClone(state);
  let max = next.tasks.reduce((n, task) => Math.max(n, Number(task.id.slice(1))), 0);
  const added = clauses.map(clause => {
    const p = proposeTask(clause); const id = `K${String(++max).padStart(2, "0")}`;
    next.tasks.push({ id, title: p.title, description: p.source, status: "pending_analysis", model: p.model, risk: p.risk, complexity: p.complexity, dependsOn: p.dependencyCandidates, acceptance: p.acceptance, commits: [], files: [], progress: [], source: "intake", createdAt: now });
    return id;
  });
  addEvent(next, "task.intake", { from: "deepseek", message: `录入需求：${clean}`, ...(added[0] ? { taskId: added[0] } : {}) }, now);
  refreshCurrent(next); next.updatedAt = now; next.updatedBy = "deepseek"; return { state: next, added, matches, duplicates: duplicates.map(x => x.id) };
}
function proposeTask(clause) {
  const risk = /同步|备份|恢复|迁移|数据库|删除|安全|加密|权限|架构|worker|schema|store/i.test(clause) ? "high" : /样式|颜色|字体|间距|圆角|排版|文案|界面/i.test(clause) ? "low" : "medium";
  const complexity = risk === "low" ? "low" : clause.length > 80 || /系统|全部|批量|跨端|架构|重构/.test(clause) ? "high" : "medium";
  const model = risk === "high" || /架构|复杂交互|设计系统|重设计|性能/.test(clause) ? "gpt" : "deepseek";
  return { title: clause.slice(0, 72), source: clause, risk, complexity, model, dependencyCandidates: [], acceptance: `复现并确认“${clause.slice(0, 80)}”的需求/问题，实施最小完整改动，运行相关回归并记录真实结果与提交。` };
}

function taskView(t) { return `[${t.id}] ${t.status} · ${t.risk}/${t.complexity || "?"} · ${t.model}${t.assignee ? "/" + t.assignee : ""} · ${t.title}`; }
function statusText(state) {
  const count = (items, values) => Object.fromEntries([...values].map(k => [k, items.filter(x => x.status === k).length]));
  const taskCounts = count(state.tasks, TASK_STATUS), featureCounts = count(state.features, FEATURE_STATUS);
  return [
    `LifeWorkshop 项目状态 · 更新 ${state.updatedAt} · ${state.updatedBy}`,
    `当前进行中：${(state.current.activeTaskIds || []).join("、") || "无"} — ${state.current.summary || ""}`,
    `下一步候选：${(state.current.nextTaskIds || []).join("、") || "无"}`,
    `功能：${Object.entries(featureCounts).map(([k, v]) => `${k} ${v}`).join(" / ")}`,
    `任务：${Object.entries(taskCounts).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(" / ")}`,
    `最新发行：${state.latestRelease?.version || "无"} ${state.latestRelease?.url || ""}`,
    "待处理任务：", ...state.tasks.filter(x => x.status !== "completed").map(x => "  " + taskView(x)),
    "功能地图：", ...state.features.map(x => `  ${x.id} ${x.status} · ${x.name}`),
    `最近事件：${(state.events || []).slice(-5).map(x => `${x.type}(${x.taskId || "-"})`).join(" | ") || "无"}`,
  ].join("\n");
}
function detailOf(item, kind) {
  const lines = [taskView(item)];
  for (const key of ["description", "acceptance", "dependsOn", "commits", "assignee", "branch", "worktree", "claimedAt", "leaseExpiresAt", "blockers", "reviewNotes", "files"]) {
    const value = item[key]; if (value !== undefined && (!Array.isArray(value) || value.length)) lines.push(`${key}: ${Array.isArray(value) ? value.join(", ") : value}`);
  }
  if (kind === "feature") for (const key of ["summary", "entrypoints", "modules", "issues", "tests"]) if (item[key] !== undefined) lines.push(`${key}: ${Array.isArray(item[key]) ? item[key].join(", ") : item[key]}`);
  if (item.progress?.length) lines.push("progress:\n" + item.progress.map(x => `  ${x.at} ${x.by}${x.commit ? " @ " + x.commit : ""}: ${x.note}`).join("\n"));
  return lines.join("\n");
}
function lookup(state, terms) {
  const phrase = terms.join(" ").toLowerCase(), hits = [];
  for (const x of state.tasks) if ([x.id, x.title, x.description, x.acceptance, ...(x.files || [])].join(" ").toLowerCase().includes(phrase)) hits.push(taskView(x));
  for (const x of state.features) if ([x.id, x.name, x.summary, ...(x.entrypoints || [])].join(" ").toLowerCase().includes(phrase)) hits.push(`[${x.id}] ${x.status} · ${x.name}`);
  for (const x of state.modules) if ([x.id, x.name, x.responsibilities?.join(" "), ...(x.entrypoints || [])].join(" ").toLowerCase().includes(phrase)) hits.push(`[${x.id}] ${x.name} · ${(x.entrypoints || []).join(", ")}`);
  return hits;
}

function cli(args, { root = ROOT } = {}) {
  const [command, ...rest] = args;
  const now = new Date().toISOString();
  try {
    if (command === "sync") { syncState(root); console.log("已同步共享状态到 docs/project-state.json"); return; }
    if (command === "status") { console.log(statusText(readShared(root))); return; }
    if (command === "tasks") { const filter = rest[0]; for (const x of readShared(root).tasks.filter(x => !filter || x.status === filter || x.model === filter)) console.log(taskView(x)); return; }
    if (command === "task") {
      if (!rest[0]) { for (const x of readShared(root).tasks) console.log(taskView(x)); return; }
      const x = readShared(root).tasks.find(x => x.id.toLowerCase() === rest[0].toLowerCase()); if (!x) throw Error(`未找到任务 ${rest[0]}`); console.log(detailOf(x, "task")); return;
    }
    if (command === "features") { for (const x of readShared(root).features) console.log(`[${x.id}] ${x.status} · ${x.name}`); return; }
    if (command === "feature") { const x = readShared(root).features.find(x => x.id.toLowerCase() === (rest[0] || "").toLowerCase()); if (!x) throw Error(`未找到功能 ${rest[0] || ""}`); console.log(detailOf(x, "feature")); return; }
    if (command === "lookup") { if (!rest.length) throw Error("用法：lookup <关键词...>"); const hits = lookup(readShared(root), rest); console.log(hits.length ? hits.join("\n") : "未找到匹配；查看 status/tasks，再决定是否录入新任务避免重复。"); return; }
    if (command === "intake") {
      const add = rest.includes("--add"), force = rest.includes("--force"); const text = rest.filter(x => !["--add", "--force"].includes(x)).join(" "); if (!text) throw Error("用法：intake <自然语言需求> [--add] [--force]");
      const state = readShared(root); const preview = intake(state, text, now, false);
      console.log("可能关联：\n" + (preview.matches.join("\n") || "无")); console.log("可能重复任务：" + (preview.duplicates.join("、") || "无")); console.log("建议拆分：\n" + preview.proposals.map((p, i) => `${i + 1}. [${p.risk}/${p.complexity}/${p.model}] ${p.title}`).join("\n"));
      if (!add) { console.log("预览完成；确认新需求后加 --add 原子写入任务池。"); return; }
      if (preview.duplicates.length && !force) throw Error("发现可能重复任务 " + preview.duplicates.join(",") + "；先复用/更新现有任务；确需新建用 --force");
      let result;
      const next = mutateState(root, s => { result = intake(s, text, now, true); return result.state; });
      console.log("已录入：" + result.added.map(id => id + "·" + next.tasks.find(x => x.id === id).title).join(" | ")); return;
    }
    if (command === "claim") {
      const override = rest.includes("--override"); const cleaned = rest.filter(x => x !== "--override"); if (cleaned.length < 2) throw Error("用法：claim <任务ID> <deepseek|gpt|human> [branch] [--override]");
      const branch = cleaned[2] || git(root, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
      const next = mutateState(root, s => claimTask(s, cleaned[0], cleaned[1], branch, now, { override }));
      const task = next.tasks.find(x => x.id === cleaned[0]); console.log(`已认领 ${task.id} → ${task.assignee} @ ${task.branch}；租约至 ${task.leaseExpiresAt}`); return;
    }
    if (command === "worktree") {
      if (rest.length < 2) throw Error("用法：worktree <任务ID> <model>"); const id = rest[0], model = rest[1]; const task0 = readShared(root).tasks.find(x => x.id === id); if (!task0) throw Error(`未知任务 ${id}`);
      const rel = path.join(".worktrees", id), target = path.join(root, rel), branch = `task/${id}`;
      if (fs.existsSync(target)) throw Error(`worktree 目录已存在：${rel}`);
      let next = mutateState(root, s => claimTask(s, id, model, branch, now, { worktree: rel }));
      try { git(root, ["worktree", "add", "-b", branch, target, "HEAD"], { stdio: "pipe" }); }
      catch (error) { next = mutateState(root, s => releaseTask(s, id, model, new Date().toISOString())); throw Error("创建 worktree 失败，已释放认领：" + (error.stderr || error.message)); }
      console.log(`已认领 ${id} 并创建独立 worktree ${rel} @ ${branch}；进入该目录后先运行 node scripts/context.cjs sync`); return;
    }
    if (command === "release") { if (!rest[0]) throw Error("用法：release <任务ID> [model]"); const next = mutateState(root, s => releaseTask(s, rest[0], rest[1] || undefined, now)); console.log(`已释放 ${rest[0]}；当前：${next.tasks.find(x => x.id === rest[0]).status}`); return; }
    if (command === "heartbeat") { if (rest.length < 2) throw Error("用法：heartbeat <任务ID> <model>"); const next = mutateState(root, s => heartbeatTask(s, rest[0], rest[1], now)); console.log(`已续租 ${rest[0]} 至 ${next.tasks.find(x => x.id === rest[0]).leaseExpiresAt}`); return; }
    if (command === "progress") { if (rest.length < 3) throw Error("用法：progress <任务ID> <model> <说明>"); const note = rest.slice(2).join(" "); let head; try { head = git(root, ["rev-parse", "HEAD"]).trim(); } catch {} mutateState(root, s => progressTask(s, rest[0], rest[1], note, now, undefined, head)); console.log(`已记录 ${rest[0]} 进度`); return; }
    if (command === "message") { if (rest.length < 4) throw Error("用法：message <任务ID> <type> <from> <内容>"); mutateState(root, s => addMessage(s, rest[0], rest[2], rest[1], rest.slice(3).join(" "), now)); console.log("消息已记录"); return; }
    if (command === "events") { const state = readShared(root); const list = (state.events || []).filter(x => !rest[0] || x.taskId === rest[0]).slice(-30); for (const x of list) console.log(`${x.at} ${x.type} ${x.taskId || "-"} from=${x.from || "-"}${x.commit ? " @" + x.commit : ""} ${x.message}`); return; }
    if (command === "transition") {
      if (rest.length < 4) throw Error("用法：transition <任务ID> <model> <目标状态> <说明> [--commit <sha>]");
      const ci = rest.indexOf("--commit"), commit = ci >= 0 ? rest[ci + 1] : undefined; const parts = ci >= 0 ? rest.filter((_, i) => i !== ci && i !== ci + 1) : rest;
      const next = mutateState(root, s => transitionTask(s, parts[0], parts[1], parts[2], now, parts.slice(3).join(" "), commit)); console.log(`${parts[0]} → ${next.tasks.find(x => x.id === parts[0]).status}`); return;
    }
    if (command === "reassign") { if (rest.length < 3) throw Error("用法：reassign <任务ID> <新模型> <原因>"); const [id, model, ...why] = rest; if (!["deepseek", "gpt", "unassigned"].includes(model)) throw Error("非法模型"); mutateState(root, s => { const n = structuredClone(s); const t = n.tasks.find(x => x.id === id); if (!t) throw Error(`未知任务 ${id}`); if (["in_progress", "completed"].includes(t.status)) throw Error("进行中/已完成任务不能直接重分配；先 release 或走审查流程"); t.model = model; if (["pending_claim", "paused"].includes(t.status)) t.status = "pending_claim"; addEvent(n, "task.reassigned", { taskId: id, from: model, message: `建议执行模型调整为 ${model}：${why.join(" ")}` }, now); n.updatedAt = now; n.updatedBy = "integrator"; return n; }); console.log(`已重新分配 ${id} → ${model}`); return; }
    throw Error("用法：status | sync | tasks [status/model] | task <ID> | features | feature <ID> | lookup <关键词...> | intake <需求> [--add] | claim <ID> <model> [branch] | worktree <ID> <model> | heartbeat <ID> <model> | release <ID> <model> | progress <ID> <model> <说明> | message <ID> <type> <from> <内容> | events [ID] | transition <ID> <model> <status> <说明> [--commit sha] | reassign <ID> <model> <原因>");
  } catch (error) { console.error(String(error.message || error)); process.exitCode = 1; }
}

module.exports = { ROOT, STATE_PATH, DEFAULT_TTL, FEATURE_STATUS, TASK_STATUS, readState, readShared, sharedPaths, syncState, mutateState, validateState, claimTask, releaseTask, heartbeatTask, progressTask, addMessage, transitionTask, intake, statusText, lookup, cli };
if (require.main === module) cli(process.argv.slice(2));
