// K38.1 P1 helper: independently classify the video fixtures in the current Edge build.
// Run with: node --experimental-websocket scripts/explore-media-fixture-check.cjs
const { origin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const http = require("node:http");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const out = path.resolve("artifacts/visual/k38-1"); const logs = path.join(out, "logs"); fs.mkdirSync(logs, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-"); const logFile = path.join(logs, `media-fixtures-${stamp}-${process.pid}.jsonl`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let seq = 0;
function emit(type, data = {}) { const line = JSON.stringify({ seq: ++seq, time: new Date().toISOString(), type, ...data }); fs.appendFileSync(logFile, line + "\n", "utf8"); process.stdout.write(line + "\n"); }
function errorDetails(error) { return { name: error?.name || "Error", message: error?.message || String(error), stack: error?.stack }; }
async function until(fn, label, attempts = 160) { for (let i = 0; i < attempts; i += 1) { if (await fn()) return; await sleep(65); } throw new Error("Timeout: " + label); }

(async () => {
  emit("run_start", { command: process.argv.join(" "), cwd: process.cwd(), node: process.version, logFile });
  const fixtures = path.resolve(__dirname, "fixtures");
  const validFile = path.join(fixtures, "explore-test-video-valid.webm"), corruptFile = path.join(fixtures, "explore-test-video-corrupt.webm");
  const valid = fs.readFileSync(validFile), corrupt = fs.readFileSync(corruptFile);
  const sha = crypto.createHash("sha256").update(valid).digest("hex");
  if (valid.length !== 554058 || sha !== "c6f8a348953395598a9a73b9bab1676436410797bce9f398f4be1531d6e76dda") throw new Error("Valid WebM fixture size/SHA-256 mismatch");
  if (corrupt.length !== 9) throw new Error("Corrupt WebM fixture size mismatch");
  emit("fixture_integrity", { valid: { file: validFile, bytes: valid.length, sha256: sha, magic: [...valid.subarray(0, 4)] }, corrupt: { file: corruptFile, bytes: corrupt.length, magic: [...corrupt.subarray(0, 4)] } });

  // A real interrupted HTTP response probes MEDIA_ERR_NETWORK without relying on an unused port.
  const interruptedServer = http.createServer((request, response) => {
    response.writeHead(200, { "Content-Type": "video/webm", "Content-Length": String(valid.length), "Accept-Ranges": "none", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" });
    response.flushHeaders();
    setTimeout(() => response.destroy(new Error("K38.1 deliberate interrupted download")), 25);
  });
  await new Promise((resolve, reject) => { interruptedServer.once("error", reject); interruptedServer.listen(0, "127.0.0.1", resolve); });
  const interruptedVideoUrl = `http://127.0.0.1:${interruptedServer.address().port}/interrupted-download.webm`;
  emit("network_failure_probe_server", { url: interruptedVideoUrl, behavior: "sends video/webm response headers with declared length then destroys the connection before any media body arrives" });

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-k381-fixture-"));
  emit("temp_profile", { directory: profile });
  const edge = spawn("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
  let ws;
  try {
    const file = path.join(profile, "DevToolsActivePort"); await until(() => fs.existsSync(file), "Edge CDP port");
    const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]); const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === "page");
    ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let id = 0; const pending = new Map();
    ws.onmessage = ({ data }) => { const message = JSON.parse(data); if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); } };
    const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error("CDP timeout " + method)), 30000); pending.set(++id, message => { clearTimeout(timer); message.error ? reject(new Error(message.error.message)) : resolve(message.result); }); ws.send(JSON.stringify({ id, method, params })); });
    const js = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text); return result.result.value; };
    await send("Runtime.enable"); await send("Page.navigate", { url: origin + "/mock/morning.svg" }); await sleep(400);
    const probes = await js(`(async()=>{
      const probe=async(kind,source)=>{const v=document.createElementNS('http://www.w3.org/1999/xhtml','video');v.crossOrigin='anonymous';v.muted=true;v.playsInline=true;v.preload='auto';v.style='position:fixed;left:-999px;top:0;width:320px;height:180px';document.documentElement.appendChild(v);const events=[];for(const n of ['loadstart','loadedmetadata','loadeddata','canplay','canplaythrough','playing','error','stalled','suspend','abort'])v.addEventListener(n,()=>events.push(n));const outcome=await new Promise(resolve=>{const timeout=setTimeout(()=>resolve('timeout'),10000);v.addEventListener('loadeddata',()=>{clearTimeout(timeout);resolve('loadeddata')});v.addEventListener('error',()=>{clearTimeout(timeout);resolve('error')});v.onerror=()=>{clearTimeout(timeout);resolve('error')};try{v.src=source;v.load()}catch(error){clearTimeout(timeout);resolve('exception:'+String(error))}});let frame=null,played=false,playException=null;if(outcome==='loadeddata'){await new Promise(r=>setTimeout(r,140));if(!v.error&&v.videoWidth>0){const c=document.createElementNS('http://www.w3.org/1999/xhtml','canvas');c.width=v.videoWidth;c.height=v.videoHeight;const g=c.getContext('2d');g.drawImage(v,0,0,c.width,c.height);const p=g.getImageData(0,0,c.width,c.height).data;let nonblack=0;for(let i=0;i<p.length;i+=4)if(p[i]||p[i+1]||p[i+2])nonblack++;frame={width:c.width,height:c.height,nonblack,total:p.length/4}}if(!v.error){try{await v.play();await new Promise(r=>setTimeout(r,240));played=v.currentTime>0;playException=null;v.pause()}catch(error){playException=String(error)}}}const code=v.error?.code||null;const classification=code===2?'loading_failure_network':kind==='interrupted-download'&&outcome==='error'?'loading_failure_transport':outcome==='loadeddata'&&v.videoWidth>0&&frame?.nonblack>0?'success_first_frame':outcome==='error'?'decode_failure':outcome;const result={kind,source,classification,outcome,events,readyState:v.readyState,videoWidth:v.videoWidth,videoHeight:v.videoHeight,duration:v.duration,currentTime:v.currentTime,played,frame,mediaError:v.error?{code:v.error.code,message:v.error.message}:null,playException};v.remove();return result};
      return [await probe('known-valid','${origin}/scripts/fixtures/explore-test-video-valid.webm'),await probe('known-corrupt','${origin}/scripts/fixtures/explore-test-video-corrupt.webm'),await probe('interrupted-download',${JSON.stringify(interruptedVideoUrl)})];
    })()`);
    for (const probe of probes) emit("video_probe", probe);
    const [validProbe, corruptProbe, loadProbe] = probes;
    if (validProbe.classification !== "success_first_frame" || validProbe.videoWidth !== 960 || validProbe.videoHeight !== 540 || !validProbe.played || validProbe.mediaError) throw new Error("Known-valid fixture did not succeed in current Edge: " + validProbe.classification);
    if (corruptProbe.classification !== "decode_failure" || corruptProbe.outcome !== "error" || corruptProbe.videoWidth !== 0 || !corruptProbe.mediaError?.code) throw new Error("Known-corrupt fixture did not produce a classified decode failure");
    if (loadProbe.classification !== "loading_failure_transport" || loadProbe.outcome !== "error" || loadProbe.videoWidth !== 0) throw new Error("Interrupted download did not produce a classified transport/loading failure: " + JSON.stringify(loadProbe));
    emit("classification_summary", { normal: validProbe.classification, corruptDecodeFailure: corruptProbe.classification, interruptedLoadingFailure: loadProbe.classification, corruptCode: corruptProbe.mediaError?.code ?? null, interruptedBrowserCode: loadProbe.mediaError?.code ?? null, interruptedMessage: loadProbe.mediaError?.message ?? "", note: "Current headless Edge reports the interrupted no-body transport as MediaError code 4 with 'MEDIA_ELEMENT_ERROR: Format error' rather than MEDIA_ERR_NETWORK (2). Tests distinguish it by the controlled transport cause and outcome, not by inventing code 2. The product component handles both via its error event." });
    await send("Browser.close").catch(() => {}); ws.close();
    emit("run_end", { status: "passed", exitCode: 0, finishedAt: new Date().toISOString(), eventCount: seq + 1 });
  } catch (error) {
    emit("error", { stage: "fixture_check", ...errorDetails(error) });
    emit("run_end", { status: "failed", exitCode: 1, finishedAt: new Date().toISOString(), eventCount: seq + 1 });
    process.exitCode = 1;
  } finally {
    interruptedServer.close(); if (edge.exitCode === null) edge.kill(); await sleep(350);
    if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-k381-fixture-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 2 }); } catch {} }
  }
})().catch(error => { emit("error", { stage: "fatal", ...errorDetails(error) }); emit("run_end", { status: "failed", exitCode: 1, finishedAt: new Date().toISOString(), eventCount: seq + 1 }); process.exitCode = 1; });
