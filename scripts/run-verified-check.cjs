// Dependency-free local/CI check runner. Keeps full stdout/stderr and writes one uniform JSON record per run.
// Managed tasks own a dedicated Vite port. Keep conventional 5173 reuse for ordinary local checks.
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs"), path = require("node:path"), net = require("node:net");
const root = path.resolve(__dirname, ".."), artifacts = path.join(root, "artifacts", "test-results");
// Development and browser entry points also use this when invoked directly.
function browserTarget(configured = process.env.LW_TEST_PORT) {
  const branch = git(["branch", "--show-current"]);
  const task = branch && require("./project-state.cjs").readShared().tasks.find(t => t.branch === branch && t.session);
  if (task && !["in_progress", "waiting_review", "waiting_merge"].includes(task.status)) throw Error("任务端口租约已释放，请在活动任务或集成目录中运行");
  const port = task ? task.session.port : Number(configured ?? 5173);
  if (!Number.isInteger(port) || port < 1 || port > 65535 ||
      (configured !== undefined && String(port) !== configured)) {
    throw Object.assign(new Error("LW_TEST_PORT must be a decimal port (1–65535)" +
      (task ? " matching " + task.id + " port " + task.session.port : "")), { classification: "D_environment_port_config" });
  }
  return { port, origin: "http://127.0.0.1:" + port, managed: Boolean(task) };
}
module.exports = { browserTarget };
if (require.main !== module) return;
const npm = process.platform === "win32" ? "npm.cmd" : "npm", node = process.execPath;
const checks = {
  typecheck: { type: "typecheck", label: "TypeScript strict project check", command: [npm, ["run", "typecheck"]], timeoutMs: 120000 },
  context: { type: "documentation/integration", label: "Project state, links, skills and registries", command: [node, ["scripts/context.cjs", "check"]], timeoutMs: 60000 },
  test: { type: "unit/integration logic regressions", label: "Existing npm test suite (pure/mock regressions)", command: [npm, ["test"]], timeoutMs: 300000 },
  explore: { type: "unit regressions", label: "Explore model and persistence rules", command: [node, ["scripts/explore-regression.cjs"]], timeoutMs: 60000, follow: { command: [node, ["scripts/explore-persistence-regression.cjs"]], label: "Explore persistence rules" } },
  build: { type: "build verification", label: "Production TypeScript and Vite build", command: [npm, ["run", "build"]], timeoutMs: 240000 },
  "media-fixture": { type: "environment/media fixture verification", label: "Known valid/corrupt video classification in current Edge", command: [node, ["--experimental-websocket", "scripts/explore-media-fixture-check.cjs"]], timeoutMs: 120000, browser: true },
  "browser-explore-persistence": { type: "browser integration / E2E smoke", label: "Explore local persistence across desktop, mobile, tablet and synthetic v10 migration", command: [node, ["--experimental-websocket", "scripts/explore-persistence-browser-smoke.cjs"]], timeoutMs: 600000, browser: true },
  "browser-explore-polish": { type: "browser integration / diagnostic smoke", label: "Explore media/dark/mobile/tablet polish audit", command: [node, ["--experimental-websocket", "scripts/explore-polish-browser-smoke.cjs"]], timeoutMs: 600000, browser: true },
};
const id = process.argv.slice(2).find(arg => !arg.startsWith("--"));
if (!id || !checks[id]) {
  console.error("Usage: node scripts/run-verified-check.cjs <" + Object.keys(checks).join("|") + ">");
  process.exit(2);
}
const check = checks[id], startedAt = new Date().toISOString(), stamp = startedAt.replace(/[:.]/g, "-");
const dir = path.join(artifacts, `${stamp}-${id}`); fs.mkdirSync(dir, { recursive: true });
const stdoutFile = path.join(dir, "stdout.log"), stderrFile = path.join(dir, "stderr.log"), reportFile = path.join(dir, "report.json"), viteFile = path.join(dir, "vite.log");
let stdout = "", stderr = "";
function git(args) { try { return spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 15000 }).stdout?.trim() || ""; } catch { return ""; } }
function display(command) { const [exe, args] = command; return [path.basename(exe), ...args].join(" "); }
function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function portOpen(port) { return new Promise(resolve => { const socket = net.createConnection({ host: "127.0.0.1", port }); let done = false; const finish = value => { if (done) return; done = true; socket.destroy(); resolve(value); }; socket.setTimeout(500, () => finish(false)); socket.once("connect", () => finish(true)); socket.once("error", () => finish(false)); }); }
async function serverIsLifeWorkshop(origin) { try { const response = await fetch(origin, { signal: AbortSignal.timeout(2500) }); if (!response.ok) return false; const text = await response.text(); return text.includes("人生工坊") || text.includes("/src/main.tsx") || text.includes("/src/main.js"); } catch { return false; } }
async function ensureServer() {
  if (!check.browser) return { mode: "not-needed" };
  const { port, origin, managed } = browserTarget();
  report.server = { mode: "checking-port", port };
  if (await portOpen(port)) {
    if (managed || !(await serverIsLifeWorkshop(origin))) {
      throw Object.assign(new Error("Port " + port + " is occupied; refusing to reuse this server"), { classification: "D_environment_port_conflict" });
    }
    return { mode: "reused-existing-app-server", port };
  }
  const log = fs.createWriteStream(viteFile, { flags: "a" });
  log.write(`[${new Date().toISOString()}] Starting managed Vite on ${origin}\n`);
  const vite = spawn(node, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: root, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  // A second runner can win the bind after the port check. Wait for our own
  // strict-port process to announce its listener before probing that address.
  let output = "";
  vite.stdout.on("data", chunk => { log.write(chunk); output = (output + chunk).slice(-4096); }); vite.stderr.on("data", chunk => log.write(chunk));
  let exited = false; vite.once("exit", (code, signal) => { exited = true; if (!log.writableEnded) log.write(`[${new Date().toISOString()}] Vite exited code=${code} signal=${signal}\n`); });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (exited) { log.end(); throw Object.assign(new Error("Managed Vite exited before becoming ready; see vite.log"), { classification: "D_environment_server_start" }); }
    if (require("node:util").stripVTControlCharacters(output).includes(origin + "/") &&
        await serverIsLifeWorkshop(origin) && !exited) {
      return { mode: "spawned-managed-vite", port, process: vite, log };
    }
    await sleep(250);
  }
  if (!exited) vite.kill(); log.end(); throw Object.assign(new Error("Managed Vite did not become ready on " + origin + " within 60 seconds"), { classification: "D_environment_server_start" });
}
const results = [];
let server = { mode: "not-started" };
const report = { schemaVersion: 1, id, type: check.type, label: check.label, startedAt, finishedAt: null, durationMs: null, gitCommit: git(["rev-parse", "HEAD"]), gitBranch: git(["branch", "--show-current"]), gitWorkingTreeDirty: Boolean(git(["status", "--porcelain"])), node: process.version, npm: spawnSync(npm, ["--version"], { encoding: "utf8", shell: process.platform === "win32" }).stdout?.trim() || null, platform: process.platform, runner: process.argv.join(" "), logs: { directory: path.relative(root, dir).replace(/\\/g, "/"), vite: check.browser ? path.relative(root, viteFile).replace(/\\/g, "/") : null }, counts: { total: 0, passed: 0, failed: 0, skipped: 0 }, status: "running", exitCode: null, acceptance: "not_evaluated", failureClassification: null, errors: [], steps: results };
function runCommand(command, label) {
  const started = Date.now(), displayCommand = display(command);
  console.log(`\n[run-verified-check] START ${label}: ${displayCommand}`);
  const env = check.browser ? { ...process.env, LW_TEST_PORT: String(server.port) } : process.env;
  const result = spawnSync(command[0], command[1], { cwd: root, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: check.timeoutMs, shell: process.platform === "win32" && command[0] === npm, windowsHide: true });
  if (result.stdout) { stdout += result.stdout; process.stdout.write(result.stdout); }
  if (result.stderr) { stderr += result.stderr; process.stderr.write(result.stderr); }
  const entry = { label, command: displayCommand, startedAt: new Date(started).toISOString(), durationMs: Date.now() - started, exitCode: typeof result.status === "number" ? result.status : null, signal: result.signal || null, timedOut: Boolean(result.error && result.error.code === "ETIMEDOUT") };
  results.push(entry); report.counts.total += 1; if (entry.exitCode === 0) report.counts.passed += 1; else { report.counts.failed += 1; report.errors.push(entry); }
  console.log(`[run-verified-check] END ${label}: exit=${entry.exitCode} duration=${entry.durationMs}ms`);
  return entry.exitCode === 0;
}
(async () => {
  let passed = false;
  try {
    console.log(`[run-verified-check] ${id} / ${check.type} / ${check.label}`);
    server = await ensureServer(); report.server = { mode: server.mode, port: server.port || null };
    report.logs.vite = fs.existsSync(viteFile) ? path.relative(root, viteFile).replace(/\\/g, "/") : null;
    passed = runCommand(check.command, check.label);
    if (check.follow) passed = runCommand(check.follow.command, check.follow.label) && passed;
  } catch (error) {
    report.errors.push({ phase: "runner_environment", classification: error.classification || "D_environment_runner", name: error.name, message: error.message, stack: error.stack });
    report.failureClassification = error.classification || "D_environment_runner";
    console.error(`[run-verified-check] ERROR ${error.message}`);
  } finally {
    if (server.process && !server.process.killed) { server.process.kill(); await sleep(550); }
    if (server.log) server.log.end();
  }
  report.finishedAt = new Date().toISOString(); report.durationMs = Date.parse(report.finishedAt) - Date.parse(startedAt);
  report.exitCode = passed ? 0 : 1; report.status = passed ? "passed" : "failed"; report.acceptance = passed ? "automated_checks_passed_not_full_product_acceptance" : "automated_checks_failed";
  if (!passed && !report.failureClassification) report.failureClassification = "unclassified_requires_diagnosis";
  fs.writeFileSync(stdoutFile, stdout, "utf8"); fs.writeFileSync(stderrFile, stderr, "utf8");
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`\n[run-verified-check] RESULT ${JSON.stringify({ id, status: report.status, exitCode: report.exitCode, counts: report.counts, report: path.relative(root, reportFile).replace(/\\/g, "/") })}`);
  process.exitCode = report.exitCode;
})().catch(error => { try { fs.writeFileSync(stderrFile, stderr + "\n" + (error.stack || String(error)), "utf8"); } catch {} console.error(error); process.exitCode = 1; });
