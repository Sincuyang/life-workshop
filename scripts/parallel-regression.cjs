// Exercise the public CLI, real Git worktrees and the common-dir lock in an isolated repository.
const assert = require("node:assert/strict");
const cp = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");

const exec = promisify(cp.execFile);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "lw-parallel-"));
const env = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(root, "no-global"),
  GIT_TERMINAL_PROMPT: "0", LW_LOCK_TTL_MS: "3600000" };
// Never inherit a parent checkout's index, refs or working directory from a hook.
for (const name of ["GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT"]) delete env[name];

function git(cwd, ...args) {
  return cp.execFileSync("git", args, { cwd, env, encoding: "utf8", windowsHide: true }).trim();
}
function write(cwd, file, data) {
  const target = path.join(cwd, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
}
async function cli(cwd, actor, ...args) {
  const { stdout } = await exec(process.execPath, ["scripts/context.cjs", ...args], {
    cwd, env: { ...env, LW_SESSION_ID: actor }, encoding: "utf8", windowsHide: true, timeout: 60000
  });
  return JSON.parse(stdout);
}
function denied(action, expected) {
  return assert.rejects(action, error => {
    assert.equal(error.code, 1, error.message);
    assert.match(error.stderr, expected);
    return true;
  });
}
const control = (...args) => cli(root, "reviewer", ...args);
const mirror = () => fs.readFileSync(path.join(root, "docs", "project-state.json"), "utf8");

async function run() {
  git(root, "init", "-b", "integration/lifeworkshop");
  git(root, "config", "user.name", "Parallel fixture");
  git(root, "config", "user.email", "fixture@example.invalid");
  git(root, "config", "commit.gpgsign", "false");
  git(root, "config", "core.autocrlf", "false");
  git(root, "config", "core.hooksPath", path.join(root, "no-hooks"));
  write(root, ".gitignore", ".worktrees/\n");
  const initial = JSON.stringify({ schema: 2, tasks: [], events: [], modules: [], features: [], decisions: [],
    current: { activeTaskIds: [], nextTaskIds: [] } }) + "\n";
  write(root, "docs/project-state.json", initial);
  for (const file of ["context.cjs", "parallel.cjs", "project-state.cjs", "run-verified-check.cjs"]) {
    write(root, "scripts/" + file, fs.readFileSync(path.join(__dirname, file)));
  }
  git(root, "add", ".");
  git(root, "commit", "-m", "fixture");
  const base = git(root, "rev-parse", "HEAD");

  await denied(control("start", "路径检查", "--files", "../unowned"), /路径/);
  await denied(control("start", "公共文件检查", "--files", "src/db.ts"), /公共路径/);
  await denied(control("start", "空范围检查"), /明确列出/);
  const candidates = [
    ["alpha", "照片标签编辑", "src/照片 A.txt"],
    ["beta", "照片排序动作", "SRC\\照片 a.TXT"],
    ["gamma", "日历预览样式", "calendar.txt"],
  ];
  const results = await Promise.allSettled(candidates.map(([actor, title, file]) =>
    cli(root, actor, "start", title, "--files", file)));
  const winners = [];
  for (const [i, result] of results.entries()) {
    if (result.status === "fulfilled") winners.push({ ...result.value, actor: candidates[i][0] });
    else {
      assert.notEqual(i, 2, result.reason.message);
      assert.equal(result.reason.code, 1, result.reason.message);
      assert.match(result.reason.stderr, /重叠/);
    }
  }
  assert.equal(winners.length, 2);
  const [a, b] = winners;
  assert.notEqual(a.port, b.port);
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.directory, b.directory);
  assert.equal((await control("board")).tasks.length, 2);
  for (const t of winners) {
    assert.equal(t.base, base);
    const resolvePort = "console.log(require('./scripts/run-verified-check.cjs').browserTarget().port)";
    const portEnv = { ...env };
    delete portEnv.LW_TEST_PORT;
    assert.equal(Number((await exec(process.execPath, ["-e", resolvePort], { cwd: t.directory, env: portEnv })).stdout), t.port);
    await assert.rejects(exec(process.execPath, ["-e", resolvePort], { cwd: t.directory, env: { ...portEnv, LW_TEST_PORT: "5173" } }), /matching/);
    assert.equal(git(t.directory, "rev-parse", "HEAD"), base);
    assert.equal(git(t.directory, "branch", "--show-current"), "task/" + t.id);
    assert.equal((await cli(t.directory, t.actor, "heartbeat", t.id, "gpt")).status, "in_progress");
  }
  await denied(cli(a.directory, b.actor, "release", a.id, "gpt"), /身份|会话/);
  await denied(cli(b.directory, a.actor, "progress", a.id, "gpt", "错误工作树"), /分支|工作树/);
  await denied(cli(a.directory, a.actor, "sync"), /集成/);
  await denied(control("start", "依赖验证", "--depends", a.id, "--files", "next.txt"), /依赖/);
  await denied(control("integrate", a.id), /审查/);

  // Each session writes only its allocated file. Both operate on the same starting commit.
  // A parked task retains its checkout, pending edits and history across sessions.
  write(b.directory, b.files[0], "draft");
  await cli(b.directory, b.actor, "transition", b.id, "gpt", "paused", "暂停开发");
  await control("reassign", b.id, "gpt", "核对新的接手会话");
  await cli(b.directory, "successor", "resume", b.id, "gpt", "保留原现场");
  assert.equal(fs.readFileSync(path.join(b.directory, b.files[0]), "utf8"), "draft");
  await denied(cli(b.directory, b.actor, "heartbeat", b.id, "gpt"), /身份/);
  b.actor = "successor";
  await cli(b.directory, b.actor, "release", b.id, "gpt");
  await cli(b.directory, b.actor, "resume", b.id, "gpt", "核对释放后恢复");

  const deliveries = await Promise.allSettled(winners.map(async t => {
    const file = t.files[0];
    write(t.directory, file, t.actor + "\n");
    assert.deepEqual(await cli(t.directory, t.actor, "check-scope", t.id), [file]);
    git(t.directory, "add", "--", file);
    git(t.directory, "commit", "-m", t.id);
    const r = await cli(t.directory, t.actor, "submit", t.id, "本地专项验证通过");
    assert.equal(r.status, "waiting_review");
    assert.equal(r.submitted, git(t.directory, "rev-parse", "HEAD"));
  }));
  for (const delivery of deliveries) if (delivery.status === "rejected") throw delivery.reason;
  await denied(control("start", "待审路径检查", "--ack", a.id, "--files", a.files[0]), /重叠/);
  await denied(cli(root, a.actor, "transition", a.id, "gpt", "waiting_merge", "自审"), /另一会话/);
  for (const t of winners) {
    assert.equal((await control("transition", t.id, "gpt", "waiting_merge", "独立审查通过")).status, "waiting_merge");
    await denied(control("transition", t.id, "gpt", "completed", "错误证据", "--commit", "deadbee"), /HEAD|提交/);
    if (t === a) {
      write(a.directory, a.files[0], "second revision\n");
      git(a.directory, "commit", "-am", "revise after approval");
      await denied(control("integrate", a.id), /分支发生变化/);
      await control("transition", a.id, "gpt", "in_progress", "重新验证变动");
      await cli(a.directory, a.actor, "submit", a.id, "更新测试");
      await control("transition", a.id, "gpt", "waiting_merge", "复审通过");
    }
    const before = git(root, "rev-parse", "HEAD");
    let merged = await control("integrate", t.id);
    await denied(control("start", "候选未验收", "--files", "other.txt"), /验收/);
    if (t === a) {
      await control("transition", a.id, "gpt", "in_progress", "整合后发现需要修订");
      write(a.directory, a.files[0], a.actor + "\n");
      git(a.directory, "commit", "-am", "repair failed candidate");
      await cli(a.directory, a.actor, "submit", a.id, "重验修复");
      await control("transition", a.id, "gpt", "waiting_merge", "复审修复");
      const previous = merged.head;
      merged = await control("integrate", t.id);
      assert.equal(merged.before, previous);
    } else assert.equal(merged.before, before);
    if (t === b) {
      // Restore the private fixture to the exact pre-state-write window after Git advanced.
      const pool = path.join(root, ".git", "lifeworkshop", "state.json");
      const interrupted = JSON.parse(fs.readFileSync(pool, "utf8"));
      const row = interrupted.tasks.find(x => x.id === t.id);
      row.session.intent = { before, tip: row.session.submitted, tree: git(root, "rev-parse", "HEAD^{tree}") };
      delete row.session.integrated;
      fs.writeFileSync(pool, JSON.stringify(interrupted));
      await denied(control("start", "中断保护", "--files", "blocked.txt"), /recover/);
      const recovered = await control("recover", t.id);
      assert.equal(recovered.head, merged.head);
      assert.equal(git(root, "rev-parse", "HEAD"), merged.head);
    }
    assert.equal(merged.head, git(root, "rev-parse", "HEAD"));
    assert.equal(git(root, "rev-parse", "HEAD^2"), git(t.directory, "rev-parse", "HEAD"));
    assert.equal(fs.readFileSync(path.join(root, t.files[0]), "utf8"), t.actor + "\n");
    assert.equal((await control("transition", t.id, "gpt", "completed", "整合复核通过", "--commit", merged.head)).status, "completed");
  }
  assert.equal((await control("board")).tasks.length, 0);
  assert.deepEqual((await control("plan", "依赖验证", "--depends", a.id, "--files", "next.txt")).blocked, []);
  assert.equal(mirror(), initial);
  assert.equal(git(root, "status", "--porcelain"), "");

  const outside = await cli(root, "delta", "start", "文件范围检查", "--files", "inside.txt");
  write(outside.directory, "outside.txt", "undeclared\n");
  await denied(cli(outside.directory, "delta", "check-scope", outside.id), /越界.*outside\.txt/);
  git(outside.directory, "add", "outside.txt");
  git(outside.directory, "commit", "-m", "intentional out-of-scope fixture");
  await denied(cli(outside.directory, "delta", "submit", outside.id, "越界提交"), /越界.*outside\.txt/);
  assert.equal(mirror(), initial);
  await control("sync");
  const published = JSON.parse(mirror());
  assert.equal(published.tasks.filter(t => t.status === "completed").length, 2);
  assert.deepEqual(published.current.activeTaskIds, [outside.id]);
  assert.equal(fs.existsSync(path.join(root, "outside.txt")), false);
  console.log("Parallel CLI regression passed: 3 competing sessions, 2 isolated worktrees integrated, review and scope guards, explicit sync");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  // Wait for every worktree process before removing only this disposable fixture.
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
