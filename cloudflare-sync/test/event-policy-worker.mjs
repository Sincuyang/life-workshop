// No sockets or Cloudflare credentials. Invoke the Worker directly with synthetic D1/KV bindings.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import worker from "../src/index.js";

const token = "isolated-worker-test";
const hash = value => createHash("sha256").update(value).digest("hex");
const records = new Map();
const changes = [];
const blobs = new Map();
let beforeUpdate;

function row([collection, id, payload, content_hash, deleted, updated_at, blob_hash]) {
  return { collection, id, payload, content_hash, deleted, updated_at, blob_hash };
}

const env = {
  SYNC_TOKEN: token,
  DB: {
    prepare(sql) {
      return {
        bind(...args) { this.args = args; return this; },
        async first() {
          if (sql.includes("MAX(seq)")) return { seq: changes.length };
          if (sql.includes("COUNT(*) FROM") || sql.includes("COUNT(*) AS count"))
            return { count: sql.includes("blob_uploads") ? blobs.size : records.size };
          assert.match(sql, /FROM records WHERE collection = \? AND id = \?/);
          return records.get(this.args.join(":")) ?? null;
        },
        async all() {
          assert.match(sql, /FROM changes WHERE seq > \?/);
          const [since, limit] = this.args;
          return { results: changes.slice(since, since + limit) };
        },
        async run() {
          let applied = true;
          const a = this.args;
          if (sql.startsWith("INSERT OR IGNORE INTO records")) {
            const key = a[0] + ":" + a[1];
            applied = !records.has(key);
            if (applied) records.set(key, row(a));
          } else if (sql.startsWith("UPDATE records SET")) {
            assert.match(sql, /WHERE collection = \? AND id = \? AND content_hash = \?/);
            const key = a[5] + ":" + a[6];
            beforeUpdate?.(key);
            applied = records.get(key)?.content_hash === a[7];
            if (applied) records.set(key, row([a[5], a[6], ...a.slice(0, 5)]));
          } else if (sql.startsWith("INSERT INTO changes")) {
            changes.push({ ...row(a), seq: changes.length + 1 });
          } else assert.match(sql, /^INSERT INTO blob_uploads/);
          return { meta: { changes: Number(applied) } };
        },
      };
    },
  },
  BLOBS: {
    async put(key, value, { metadata }) { blobs.set(key, { value, metadata }); },
    async getWithMetadata(key) { return blobs.get(key) ?? null; },
  },
};

function request(path, method = "GET", body, auth = token, bindings = env) {
  const headers = { Authorization: "Bearer " + auth, "Content-Type": "application/json" };
  return worker.fetch(new Request("https://local.invalid" + path, { method, body, headers }), bindings);
}
const push = rows => request("/v2/changes", "POST", JSON.stringify({ changes: rows }));
const event = (id, fields = {}, baseHash = null) => ({
  collection: "events", id, payload: JSON.stringify({ id, ...fields }), deleted: false, baseHash, blobHash: null,
});
async function expectJson(response, code, error) {
  const res = await response;
  const data = await res.json();
  assert.equal(res.status, code, JSON.stringify(data));
  if (error) assert.equal(data.error, error);
  return data;
}

// All old endpoints fail *before* any data access, including a malformed push.
let reads = 0;
const blocked = { SYNC_TOKEN: token, get DB() { reads++; }, get BLOBS() { reads++; } };
const digest = hash("local-only");
for (const [path, method, body] of [
  ["/v1", "GET"], ["/v1/status", "GET"], ["/v1/changes?since=0", "GET"], ["/v1/changes", "POST", "{"],
  ["/v1/blob/" + digest, "GET"], ["/v1/blob/" + digest, "PUT", "local-only"], ["/v1/other", "PATCH"],
]) {
  await expectJson(request(path, method, body, "wrong", blocked), 401, "unauthorized");
  const reply = await expectJson(request(path, method, body, token, blocked), 426);
  assert.deepEqual(reply, { error: "upgrade_required", message: "请升级应用后再同步。" });
  const preflight = await request(path, "OPTIONS", undefined, "wrong", blocked);
  assert.equal(preflight.status, 204);
  assert.equal(await preflight.text(), "");
}
assert.equal(reads, 0);
await expectJson(request("/v2/status", "GET", undefined, "wrong"), 401);
const status = await expectJson(request("/v2/status"), 200);
assert.equal(status.protocolVersion, 2);
assert.deepEqual(status.capabilities, { eventPolicy: 1, legacyBlocked: true });
assert.deepEqual([status.cursor, status.records, status.blobs], [0, 0, 0]);
assert.ok(Number.isFinite(Date.parse(status.serverTime)));

const legacy = event("a", { title: "legacy" });
const policy = { agendaPreference: "exclude", archivePolicy: "hidden", occurrenceStatus: "pending" };
const modern = event("a", policy, hash(legacy.payload));
assert.deepEqual(await expectJson(push([legacy]), 200), { accepted: 1, cursor: 1 });
assert.deepEqual(await expectJson(push([modern]), 200), { accepted: 1, cursor: 2 });
assert.deepEqual(await expectJson(push([modern]), 200), { accepted: 0, cursor: 2 });
const base = hash(modern.payload);
for (const key of Object.keys(policy)) {
  const partial = { ...policy };
  delete partial[key];
  await expectJson(push([event("valid-before"), event("a", partial, base)]), 400, "event_policy_required");
  for (const value of [null, false, 1, ["pending"], {}, "UNKNOWN", ""]) {
    await expectJson(push([event("valid-before"), event("bad", { [key]: value })]), 400, "invalid_changes");
  }
}
for (const payload of ["null", "[]", "true", "{}", '{"id":"wrong"}', "{", '{"id":1}', "x".repeat(5_000_001)]) {
  await expectJson(push([event("valid-before"), { ...event("bad"), payload }]), 400, "invalid_changes");
}
const deletion = { collection: "events", id: "a", payload: null, baseHash: base, deleted: true };
for (const bad of [null, [], {}, { ...legacy, deleted: 1 }, { ...legacy, id: " " },
  { ...legacy, blobHash: [digest] }, { ...deletion, payload: "{}" }, { ...deletion, baseHash: null }]) {
  await expectJson(push([event("valid-before"), bad]), 400, "invalid_changes");
}
await expectJson(push([legacy, modern]), 400, "invalid_changes");
await expectJson(push(Array.from({ length: 201 }, (_, i) => event(String(i)))), 400);
await expectJson(request("/v2/changes", "POST", "{}"), 400, "invalid_changes");
await expectJson(request("/v2/changes", "POST", "{"), 400, "invalid_json");
await expectJson(push([event("valid-before"), { ...deletion, baseHash: digest }]), 409, "conflict");
assert.equal(records.size, 1);
assert.equal(changes.length, 2);
assert.equal(records.get("events:a").payload, modern.payload);

// A supplied digest cannot turn changed bytes into an echo or override the server hash.
const changed = { ...event("a", { ...policy, archivePolicy: "ordinary", occurrenceStatus: "occurred" }, base),
  contentHash: base };
await expectJson(push([{ ...changed, baseHash: digest }]), 409, "conflict");
assert.deepEqual(await expectJson(push([changed]), 200), { accepted: 1, cursor: 3 });
const serverHash = hash(changed.payload);
assert.equal(records.get("events:a").content_hash, serverHash);
const page = await expectJson(request("/v2/changes?since=2"), 200);
assert.equal(page.changes[0].contentHash, serverHash);
assert.equal(page.changes[0].payload, changed.payload);
assert.deepEqual(await expectJson(push([{ ...deletion, baseHash: serverHash }]), 200), { accepted: 1, cursor: 4 });
assert.equal(records.get("events:a").payload, null);
assert.equal(changes.at(-1).deleted, 1);

// The winner adds a policy between preflight and the existing conditional update.
const original = event("race"), winner = event("race", policy);
await expectJson(push([original]), 200);
beforeUpdate = key => {
  records.set(key, { ...records.get(key), payload: winner.payload, content_hash: hash(winner.payload) });
};
const race = await expectJson(push([event("race", { title: "stale" }, hash(original.payload))]), 409, "conflict");
beforeUpdate = undefined;
assert.equal(race.conflicts[0].current.contentHash, hash(winner.payload));
assert.equal(records.get("events:race").payload, winner.payload);
assert.equal(changes.length, 5);
await expectJson(push([event("race", {}, hash(winner.payload))]), 400, "event_policy_required");

const blobPath = "/v2/blob/" + digest;
await expectJson(request(blobPath), 404);
await expectJson(request(blobPath, "PUT", "local-only"), 200);
assert.equal(await (await request(blobPath)).text(), "local-only");
await expectJson(request(blobPath, "GET", undefined, "wrong"), 401);
assert.equal((await expectJson(request("/v2/status"), 200)).blobs, 1);
console.log("EVENT_POLICY_WORKER_PASSED: v1 gate, v2 capability, batch validation, legacy, downgrade, hash, CAS, tombstone, blobs");
