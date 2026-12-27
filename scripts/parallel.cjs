// Codex session orchestration. Workers never write the tracked task mirror.
const cp = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const state = require("./project-state.cjs");

const commands = new Set(["board", "plan", "start", "worktree", "claim", "check-scope", "heartbeat",
  "progress", "release", "transition", "submit", "integrate", "recover", "sync", "resume", "park", "reassign"]);
const integration = "integration/lifeworkshop";
const active = new Set(["in_progress", "waiting_review", "waiting_merge"]);
const rootOf = (root, ...args) => cp.execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 16e6 });
const git = (root, ...args) => rootOf(root, ...args).trim();
const split = data => data.split("\0").filter(Boolean);
const branch = root => git(root, "branch", "--show-current");
const head = root => git(root, "rev-parse", "HEAD");
const iso = () => new Date().toISOString();
const sharedFile = /^(?:agents\.md|package(?:-lock)?\.json|vite\.config\.ts|tsconfig[^/]*\.json|index\.html|capacitor\.config\.ts|src\/(?:app\.tsx|main\.tsx|db\.ts|store\.ts|types\.ts|backup\.ts|index\.css|modules\/.*|features\/timeline\/(?:coords\.ts|timelinecanvas\.tsx))|docs\/(?:current_state|changelog|handoff|decisions|data_model|architecture|known_issues|testing|ai_workflow|parallel_development)\.md|(?:\.github|\.agents|cloudflare-sync|android)\/.*|scripts\/(?:context|project-state|parallel)\.cjs)$/i;

function fail(reason) { throw Error(reason); }
function task(s, id) { return s.tasks.find(t => t.id === id) || fail("未知任务 " + id); }
function controller(root) {
  if (branch(root) !== integration) fail("请从集成分支 " + integration + " 所在目录发起");
}
function identity() {
  const value = process.env.LW_SESSION_ID || process.env.CODEX_THREAD_ID || process.env.CODEX_SESSION_ID;
  if (!value?.trim()) fail("缺少会话标识，非 Codex 环境请为每个会话指定不同的 LW_SESSION_ID");
  return crypto.createHash("sha256").update(value).digest("hex").slice(0, 24);
}
function clean(root) {
  const dirty = split(rootOf(root, "status", "--porcelain=v1", "-z", "-uall"));
  if (dirty.length) fail("工作树有未交付的改动，先保留并核对 " + dirty.slice(0, 5).join(", "));
}
function normalize(f) {
  const file = f.replaceAll("\\", "/").normalize("NFC");
  if (!file || /[:*?"<>|\x00-\x1f]/.test(file) ||
      file.split("/").some(x => !x || /[. ]$/.test(x) || /^(?:\.git|\.worktrees|node_modules|dist|artifacts)$/i.test(x)) ||
      /(^|\/)(?:\.env(?:\..*)?|\.npmrc|local\.properties|.*\.(?:key|jks|keystore|pem))$|^docs\/project-state\.json$/i.test(file))
    fail("请填写允许的仓库相对文件路径 " + f);
  return file;
}
function key(f) { return f.replaceAll("\\", "/").normalize("NFC").toLowerCase(); }
function touches(a, b) { return a === b || a.startsWith(b + "/") || b.startsWith(a + "/"); }
function overlap(a, b) {
  const left = (a.writeScope || a.files || []).map(key);
  return (b.writeScope || b.files || []).some(f => left.some(x => touches(x, key(f))));
}
function sessionOwner(root, t, model) {
  if (!t.session || t.session.id !== identity() || branch(root) !== t.branch || t.assignee !== model)
    fail(t.id + " 身份或分支不匹配，请在认领会话的工作树操作");
  if (t.status !== "in_progress" || !(Date.parse(t.leaseExpiresAt) > Date.now())) fail(t.id + " 非活动或租约已过期");
}
function board(s) {
  const rows = s.tasks.filter(t => active.has(t.status)).map(t => ({
    id: t.id, status: t.status, title: t.title, branch: t.branch, model: t.assignee || t.submittedBy,
    port: t.session?.port, base: t.session?.base, worktree: t.worktree, files: t.writeScope || t.files,
    warnings: [
      t.status === "in_progress" && !(Date.parse(t.leaseExpiresAt) > Date.now()) && "租约过期，核查进度后接管",
      !(t.writeScope || t.files)?.length && "未声明文件",
      t.session?.intent && "有未完成集成，请先核对现场",
      t.session?.integrated && "集成候选待验收",
      t.session?.lastAttempt && "待修复集成候选",
      !t.session && "旧任务，核对历史交接"
    ].filter(Boolean)
  }));
  return rows;
}
function parse(args) {
  const files = [], dependencies = [], acknowledged = new Set();
  let mode, shared = false;
  for (const arg of args) {
    if (arg === "--shared") shared = true;
    else if (arg === "--files" || arg === "--depends" || arg === "--ack") mode = arg;
    else if (arg.startsWith("--") || !mode) fail("用法：start <需求或ID> [--shared] [--depends Kxx] [--ack Kxx] --files <文件...>");
    else if (mode === "--files") files.push(normalize(arg));
    else if (mode === "--depends") dependencies.push(arg);
    else acknowledged.add(arg);
  }
  return { files, dependencies, acknowledged, shared };
}
function inspect(root, s, input, model, options) {
  if (!input?.trim() || /[;；\r\n]/.test(input)) fail("每次分配一个需求");
  const existing = /^K\d+$/.test(input) ? task(s, input) : null;
  if (!existing) {
    const preview = state.intake(s, input);
    if (preview.duplicates.length) fail("疑似重复，请使用已有任务 ID 或先查明 " + preview.duplicates.join(","));
  }
  if (existing?.session && ["pending_claim", "paused"].includes(existing.status) && !options.resume) fail("已有工作树，请使用 resume 恢复现场");
  const scope = options.files.length ? options.files : (existing?.files || []).map(normalize);
  if (!scope.length || new Set(scope.map(key)).size !== scope.length) fail("写任务必须明确列出非重复文件，含计划新增文件");
  for (const f of scope) {
    let cursor = root;
    for (const part of f.split("/")) {
      cursor = path.join(cursor, part);
      const stat = fs.lstatSync(cursor, { throwIfNoEntry: false });
      if (stat?.isSymbolicLink() || (cursor === path.join(root, f) && stat?.isDirectory())) fail("不接受链接或目录 " + f);
    }
  }
  const shared = scope.filter(f => sharedFile.test(f));
  if (shared.length && !options.shared) fail("公共路径需集成人明确分配 --shared " + shared.join(", "));
  const blocked = [];
  if (existing && !["pending_analysis", "paused", "pending_claim"].includes(existing.status)) blocked.push(existing.id + " " + existing.status);
  if (existing && !["unassigned", model].includes(existing.model)) blocked.push("请先 reassign " + existing.id);
  for (const id of [...(existing?.dependsOn || []), ...options.dependencies]) {
    const dep = task(s, id);
    if (dep.status !== "completed") blocked.push("依赖未完成 " + id);
  }
  for (const t of s.tasks.filter(t => t !== existing && active.has(t.status))) {
    const hit = overlap({ writeScope: scope }, t);
    // Pre-migration reviews may already be in the baseline. Never override a managed reservation.
    if (t.session || t.writeScope) {
      if (hit || (shared.length && t.writeScope?.some(f => sharedFile.test(f)))) blocked.push("修改重叠文件或公共接口占用 " + t.id);
    } else if (t.status === "in_progress" && Date.parse(t.leaseExpiresAt) > Date.now()) {
      if (!t.files?.length || hit) blocked.push("旧活动任务 " + t.id);
    } else if (hit && !options.acknowledged.has(t.id)) blocked.push("核查旧任务后使用 --ack " + t.id);
  }
  return { scope, shared, blocked, legacyUnknown: board(s).filter(x => !x.files?.length).map(x => x.id) };
}
function reserve(root, input, model, options, attach, preview) {
  if (attach) {
    if (!/^K\d+$/.test(input) || branch(root) !== "task/" + input) fail("已有工作树须在对应 task/Kxx 分支");
    if (head(root) !== git(root, "rev-parse", "refs/heads/" + integration)) fail("基线不一致");
  } else controller(root);
  const base = head(root);
  if (preview) {
    const current = state.readShared(root);
    pendingAcceptance(current);
    const plan = inspect(root, current, input, model, options);
    if (git(root, "status", "--porcelain=v1", "-uall")) plan.blocked.push("集成目录有未交付改动");
    return { base, ...plan };
  }
  clean(root);
  const idKey = identity();
  let id, rel, target;
  const next = state.mutateState(root, s => {
    pendingAcceptance(s);
    if (base !== head(root) || base !== git(root, "rev-parse", "refs/heads/" + integration)) fail("分配期间基线改变，请重新规划");
    clean(root);
    const now = iso();
    const { scope, blocked } = inspect(root, s, input, model, options);
    if (blocked.length) fail(blocked.join(" / "));
    if (/^K\d+$/.test(input)) {
      id = input;
      if (task(s, id).session) fail("已有工作树，请使用 resume 恢复现场");
    }
    else {
      const result = state.intake(s, input, now, true);
      id = result.added[0];
      s = result.state;
      task(s, id).model = model;
      s.events.at(-1).from = model;
    }
    if (task(s, id).status === "pending_analysis")
      s = state.transitionTask(s, id, model, "pending_claim", now, "已检查范围、依赖和历史任务");
    const item = task(s, id);
    item.dependsOn = [...new Set([...(item.dependsOn || []), ...options.dependencies])];
    const port = availablePort(s);
    const session = { id: idKey, base, port, acknowledged: [...options.acknowledged] };
    rel = ".worktrees/" + id;
    target = path.join(root, rel);
    if (!attach && fs.existsSync(target)) fail("已有工作树 " + rel + "，请先核查");
    const n = state.claimTask(s, id, model, "task/" + id, now, { scope, session, worktree: attach ? "external/" + id : rel });
    n.events.at(-1).message += " · " + base.slice(0, 10) + " · " + scope.join(", ");
    return n;
  });
  const item = task(next, id);
  if (!attach) {
    try { git(root, "worktree", "add", "-b", item.branch, target, base); }
    catch (error) {
      state.mutateState(root, s => {
        if (task(s, id).session?.id !== idKey) fail("任务已被接管，保留现场");
        return state.releaseTask(s, id, model);
      });
      fail("创建工作树失败，已释放本次认领，保留已有文件 " + error.message);
    }
  }
  return { id, directory: attach ? root : target, branch: item.branch, base, port: item.session.port,
    files: item.writeScope, leaseExpiresAt: item.leaseExpiresAt };
}

function changed(root, base, tip) {
  return split(rootOf(root, "diff", "--no-renames", "--name-only", "-z", base, tip, "--"));
}
function scopeCheck(root, t, tip, includeLocal) {
  git(root, "merge-base", "--is-ancestor", t.session.base, tip);
  const files = new Set(changed(root, t.session.base, tip));
  if (includeLocal) {
    for (const f of split(rootOf(root, "diff", "--name-only", "--no-renames", "-z", "HEAD", "--"))) files.add(f);
    for (const f of split(rootOf(root, "ls-files", "--others", "--exclude-standard", "-z"))) files.add(f);
  }
  const excess = [...files].filter(f => !t.writeScope.includes(f));
  if (excess.length) fail("越界文件 " + excess.join(", "));
  if (!files.size && !includeLocal) fail("任务没有交付差异");
  return [...files];
}
function reviewTip(root, t) {
  controller(root);
  const tip = git(root, "rev-parse", "refs/heads/" + t.branch);
  if (tip !== t.session.submitted) fail("提交后分支发生变化，退回重审");
  scopeCheck(root, t, tip, false);
  return tip;
}
function pendingAcceptance(s, repairing) {
  const intent = s.tasks.find(t => t.session?.intent);
  if (intent) fail("存在未完成集成，请核查并 recover " + intent.id);
  const pending = s.tasks.find(t => (t.status === "waiting_merge" && t.session?.integrated) ||
    (t.id !== repairing && t.status !== "completed" && t.session?.lastAttempt));
  if (pending) fail("候选 " + pending.id + " 已集成，先在该提交验收或退回");
}
function availablePort(s, preferred = 5200) {
  const used = new Set(s.tasks.filter(t => active.has(t.status)).map(t => t.session?.port));
  while (used.has(preferred)) preferred++;
  return preferred;
}
function resume(root, s, t, model, note, now) {
  const expired = t.status === "in_progress" && Date.parse(t.leaseExpiresAt) <= Date.now();
  if (!t.session || branch(root) !== t.branch ||
      !(expired || ["paused", "pending_claim"].includes(t.status)) || !note.trim())
    fail("在原工作树核对现场后说明接管理由。只支持暂停、已释放或租约过期任务");
  pendingAcceptance(s, t.id);
  scopeCheck(root, t, head(root), true);
  const options = { resume: true, files: t.writeScope, dependencies: [], shared: true, acknowledged: new Set(t.session.acknowledged) };
  const check = structuredClone(s);
  task(check, t.id).status = "paused";
  const { blocked } = inspect(root, check, t.id, model, options);
  if (blocked.length) fail(blocked.join(" / "));
  const moved = changed(root, t.session.base, "refs/heads/" + integration);
  if (!expired && !t.session.lastAttempt && overlap(t, { files: moved })) fail("暂停期间集成分支已修改相关文件，需集成人核查后另起任务");
  const session = { ...t.session, id: identity(), port: expired ? t.session.port : availablePort(s, t.session.port) };
  const next = state.claimTask(s, t.id, model, t.branch, now, { session });
  return state.progressTask(next, t.id, model, note, now, undefined, head(root));
}
function administer(root, s, t, cmd, model, note, now) {
  controller(root);
  if (cmd === "park") {
    if (t.session || t.status !== "in_progress" || !(Date.parse(t.leaseExpiresAt) <= Date.now()) || !note.trim())
      fail("仅允许注明原因暂停无会话凭据的过期旧任务");
    return state.transitionTask(s, t.id, t.assignee, "paused", now, note + "（集成人 " + model + " 核对旧租约）");
  }
  if (!["deepseek", "gpt", "unassigned", "human"].includes(model) || !note.trim()) fail("请提供模型和重分配依据");
  if (active.has(t.status) || t.status === "completed") fail("活动、待审或已完成任务不可重分配");
  t.model = model;
  return state.addMessage(s, t.id, "integrator", "task.reassigned", model + " · " + note, now);
}
// Record the intent before advancing Git. A crash between the two stores must
// never make an unverified commit available as a new task's base.
function integrate(root, id) {
  const prepared = state.mutateState(root, s => {
    controller(root);
    clean(root);
    pendingAcceptance(s, id);
    const t = task(s, id);
    if (!t.session || t.status !== "waiting_merge") fail("需先完成独立审查，当前 " + t.status);
    const tip = reviewTip(root, t);
    const before = head(root);
    const pivot = t.session.lastAttempt || t.session.base;
    git(root, "merge-base", "--is-ancestor", pivot, before);
    const overlapFiles = changed(root, pivot, before).filter(f => overlap(t, { files: [f] }));
    if (overlapFiles.length) fail("基线已改动任务文件，请重新审查 " + overlapFiles.join(", "));
    const tree = git(root, "merge-tree", "--write-tree", before, tip);
    if (tree === git(root, "rev-parse", "HEAD^{tree}")) fail("没有可集成差异，请核查历史");
    const files = new Set(split(rootOf(root, "ls-tree", "-rz", "--name-only", tree)));
    const issues = state.validateState(s, { root, tree, files });
    if (issues.length) fail("候选树校验失败 " + issues.join(", "));
    t.session.intent = { before, tree, tip };
    return s;
  });
  return finalize(root, id, task(prepared, id).session.intent);
}
function finalize(root, id, intent) {
  let result;
  state.mutateState(root, s => {
    controller(root);
    clean(root);
    const t = task(s, id);
    const pending = t.session?.intent;
    if (t.status !== "waiting_merge" || !pending) fail("没有待恢复的集成记录");
    const { before, tree, tip } = pending;
    if (intent) {
      if (before !== head(root) || JSON.stringify(pending) !== JSON.stringify(intent) || reviewTip(root, t) !== tip)
        fail("集成现场变化，请核对后 recover");
      git(root, "merge", "--no-ff", "--no-edit", "-m", "integrate(" + id + "): " + t.title, tip);
    }
    const integrated = head(root);
    delete t.session.intent;
    if (!intent && integrated === before) {
      result = { id, before, next: "未发生合入，已取消意图，可重试" };
      return state.addMessage(s, id, "integrator", "integration.cancelled", result.next);
    }
    const parents = git(root, "show", "-s", "--format=%P", integrated);
    if (parents !== before + " " + tip || tree !== git(root, "rev-parse", integrated + "^{tree}"))
      fail("现场与预期父提交或树不符，请保留现场调查");
    t.session.integrated = integrated;
    result = { id, before, head: integrated, next: "运行集成回归，通过后 transition completed 并同步状态" };
    return state.addMessage(s, id, "integrator", "integration.pending", "待验收 " + integrated, iso(), integrated);
  });
  return result;
}
function transfer(root, s, id, model, to, note, commit, now) {
  const t = task(s, id);
  if (t.status === "in_progress") {
    sessionOwner(root, t, model);
    if (!["waiting_review", "paused", "blocked"].includes(to)) fail("必须经过独立审查");
    if (to === "waiting_review") {
      clean(root);
      const tip = head(root);
      if (commit && git(root, "rev-parse", "--verify", commit + "^{commit}") !== tip) fail("请提交当前 HEAD");
      scopeCheck(root, t, tip, false);
      commit = t.session.submitted = tip;
    }
  } else {
    controller(root);
    if (t.session && t.status === "waiting_review" && to === "waiting_merge") {
      reviewTip(root, t);
      if (t.session.id === identity()) fail("请由另一会话审查");
    }
    if (t.session && to === "in_progress" && t.session.integrated) {
      t.session.lastAttempt = t.session.integrated;
      delete t.session.integrated;
    }
    if (t.session && t.status === "waiting_merge" && to === "completed") {
      if (t.session.integrated !== commit) fail("需要已验证的集成提交");
      clean(root);
      if (head(root) !== commit) fail("需填写本次集成验收的完整 HEAD");
      git(root, "merge-base", "--is-ancestor", t.session.submitted, commit);
    }
  }
  if (!note.trim()) fail("请记录交接、验收或阻塞依据");
  return state.transitionTask(s, id, model, to, now, note, commit);
}
function execute(root, [cmd, id, model, ...rest]) {
  if (cmd === "board") return { current: branch(root), head: head(root), tasks: board(state.readShared(root)) };
  if (cmd === "sync") {
    controller(root);
    const file = "docs/project-state.json";
    if (git(root, "status", "--porcelain", "--", file)) fail("状态镜像存在未提交修改，请先核对，不覆盖");
    return { updatedAt: state.syncState(root).updatedAt };
  }
  if (cmd === "start" || cmd === "plan")
    return reserve(root, id, "gpt", parse([model, ...rest].filter(Boolean)), false, cmd === "plan");
  if (cmd === "worktree" || cmd === "claim")
    return reserve(root, id, model, parse(rest), cmd === "claim", false);
  if (cmd === "integrate") return integrate(root, id);
  if (cmd === "recover") return finalize(root, id);
  if (cmd === "check-scope") {
    const t = task(state.readShared(root), id);
    sessionOwner(root, t, t.assignee);
    return scopeCheck(root, t, head(root), true);
  }
  const result = state.mutateState(root, s => {
    const t = task(s, id), now = iso();
    if (t.session?.intent) fail("集成中断，请先 recover");
    if (cmd === "resume") return resume(root, s, t, model, rest.join(" "), now);
    if (cmd === "park" || cmd === "reassign") return administer(root, s, t, cmd, model, rest.join(" "), now);
    if (cmd === "submit") return transfer(root, s, id, t.assignee, "waiting_review", [model, ...rest].join(" "), undefined, now);
    if (cmd === "transition") {
      const to = rest.shift();
      const ci = rest.indexOf("--commit");
      const commit = ci < 0 ? undefined : rest.splice(ci, 2)[1];
      return transfer(root, s, id, model, to, rest.join(" "), commit, now);
    }
    sessionOwner(root, t, model);
    if (cmd === "progress") return state.progressTask(s, id, model, rest.join(" "), now, undefined, head(root));
    if (cmd === "heartbeat") return state.heartbeatTask(s, id, model, now);
    if (cmd === "release") {
      const next = state.releaseTask(s, id, model, now);
      const { session, branch, writeScope, worktree } = t;
      Object.assign(task(next, id), { session, branch, writeScope, worktree });
      return next;
    }
    fail("未知命令");
  });
  const t = task(result, id);
  return { id, status: t.status, expires: t.leaseExpiresAt, submitted: t.session?.submitted };
}
function cli(args, root = state.ROOT) {
  try { console.log(JSON.stringify(execute(root, args), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { commands, cli, execute, overlap, normalize, board, identity, scopeCheck };
