const COLLECTIONS = new Set([
  "workspaces",
  "collections",
  "events",
  "assets",
  "assetRefs",
  "presentations",
  "contentRelations",
  "eventCategories",
  "contentBlocks",
  "eventTemplates",
  "templateVersions",
  "templateNodes",
  "contentLibraryItems",
  "eventContentNodes",
  "importantEvents",
  "timelineViews",
  "settings",
]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS, ...extraHeaders },
  });
}

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, "0")).join("");
}

async function sha256(value) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  return bytesToHex(await crypto.subtle.digest("SHA-256", bytes));
}

function secureEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}

function authorized(request, env) {
  if (!env.SYNC_TOKEN) return false;
  const header = request.headers.get("Authorization") || "";
  return secureEqual(header, `Bearer ${env.SYNC_TOKEN}`);
}

async function latestCursor(env) {
  const row = await env.DB.prepare("SELECT COALESCE(MAX(seq), 0) AS seq FROM changes").first();
  return Number(row?.seq ?? 0);
}

function validChange(change) {
  if (!change || typeof change !== "object") return false;
  if (!COLLECTIONS.has(change.collection)) return false;
  if (typeof change.id !== "string" || !change.id || change.id.length > 512) return false;
  if (typeof change.deleted !== "boolean") return false;
  if (!change.deleted) {
    if (typeof change.payload !== "string" || change.payload.length > 5_000_000) return false;
    try { JSON.parse(change.payload); } catch { return false; }
  }
  if (change.baseHash !== null && (typeof change.baseHash !== "string" || change.baseHash.length > 128)) return false;
  if (change.blobHash !== undefined && change.blobHash !== null && !/^[a-f0-9]{64}$/.test(change.blobHash)) return false;
  return true;
}

async function handleStatus(env) {
  const [cursor, records, blobs] = await Promise.all([
    latestCursor(env),
    env.DB.prepare("SELECT COUNT(*) AS count FROM records").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM blob_uploads").first(),
  ]);
  return json({ ok: true, cursor, records: Number(records?.count ?? 0), blobs: Number(blobs?.count ?? 0), serverTime: new Date().toISOString() });
}

async function handlePull(url, env) {
  const since = Math.max(0, Number.parseInt(url.searchParams.get("since") || "0", 10) || 0);
  const limit = Math.min(200, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "100", 10) || 100));
  const result = await env.DB.prepare("SELECT seq, collection, id, payload, content_hash, deleted, updated_at, blob_hash FROM changes WHERE seq > ? ORDER BY seq ASC LIMIT ?").bind(since, limit + 1).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return json({
    changes: page.map((row) => ({
      seq: Number(row.seq),
      collection: row.collection,
      id: row.id,
      payload: row.payload,
      contentHash: row.content_hash,
      deleted: Boolean(row.deleted),
      updatedAt: row.updated_at,
      blobHash: row.blob_hash || null,
    })),
    cursor: page.length ? Number(page[page.length - 1].seq) : since,
    hasMore,
  });
}

async function handlePush(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const changes = Array.isArray(body?.changes) ? body.changes : [];
  if (!changes.length) return json({ accepted: 0, cursor: await latestCursor(env) });
  if (changes.length > 200 || changes.some((change) => !validChange(change))) return json({ error: "invalid_changes" }, 400);

  const prepared = [];
  for (const change of changes) {
    const contentHash = change.deleted ? "deleted" : await sha256(change.payload);
    const current = await env.DB.prepare("SELECT payload, content_hash, deleted, updated_at, blob_hash FROM records WHERE collection = ? AND id = ?").bind(change.collection, change.id).first();
    const same = current && current.content_hash === contentHash && Boolean(current.deleted) === change.deleted && (change.blobHash ?? null) === (current.blob_hash ?? null);
    if (same) { prepared.push({ ...change, contentHash, noop: true }); continue; }
    const currentHash = current?.content_hash ?? null;
    if (currentHash !== change.baseHash) {
      return json({
        error: "conflict",
        conflicts: [{
          collection: change.collection,
          id: change.id,
          current: current ? { payload: current.payload, contentHash: current.content_hash, deleted: Boolean(current.deleted), updatedAt: current.updated_at, blobHash: current.blob_hash || null } : null,
        }],
      }, 409);
    }
    prepared.push({ ...change, contentHash, noop: false });
  }

  const now = new Date().toISOString();
  let accepted = 0;
  for (const change of prepared) {
    if (change.noop) continue;
    const blobHash = change.collection === "assets" && change.blobHash ? change.blobHash : null;
    let changed = 0;
    if (change.baseHash === null) {
      const insert = await env.DB.prepare("INSERT OR IGNORE INTO records (collection, id, payload, content_hash, deleted, updated_at, blob_hash) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(change.collection, change.id, change.deleted ? null : change.payload, change.contentHash, change.deleted ? 1 : 0, now, blobHash).run();
      changed = Number(insert.meta?.changes ?? 0);
    } else {
      const update = await env.DB.prepare("UPDATE records SET payload = ?, content_hash = ?, deleted = ?, updated_at = ?, blob_hash = ? WHERE collection = ? AND id = ? AND content_hash = ?").bind(change.deleted ? null : change.payload, change.contentHash, change.deleted ? 1 : 0, now, blobHash, change.collection, change.id, change.baseHash).run();
      changed = Number(update.meta?.changes ?? 0);
    }
    if (!changed) {
      const latest = await env.DB.prepare("SELECT payload, content_hash, deleted, updated_at, blob_hash FROM records WHERE collection = ? AND id = ?").bind(change.collection, change.id).first();
      return json({ error: "conflict", conflicts: [{ collection: change.collection, id: change.id, current: latest }] }, 409);
    }
    await env.DB.prepare("INSERT INTO changes (collection, id, payload, content_hash, deleted, updated_at, blob_hash) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(change.collection, change.id, change.deleted ? null : change.payload, change.contentHash, change.deleted ? 1 : 0, now, blobHash).run();
    accepted += 1;
  }
  return json({ accepted, cursor: await latestCursor(env) });
}

async function handleBlobPut(request, env, hash) {
  if (!/^[a-f0-9]{64}$/.test(hash)) return json({ error: "invalid_hash" }, 400);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > 25 * 1024 * 1024) return json({ error: "blob_too_large" }, 413);
  const key = `blobs/${hash}`;
  const contentType = request.headers.get("Content-Type") || "application/octet-stream";
  await env.BLOBS.put(key, bytes, { httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" } });
  await env.DB.prepare("INSERT INTO blob_uploads (sha256, size, content_type, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(sha256) DO UPDATE SET size = excluded.size, content_type = excluded.content_type, updated_at = excluded.updated_at").bind(hash, bytes.byteLength, contentType, new Date().toISOString()).run();
  return json({ ok: true, sha256: hash, size: bytes.byteLength });
}

async function handleBlobGet(env, hash) {
  if (!/^[a-f0-9]{64}$/.test(hash)) return json({ error: "invalid_hash" }, 400);
  const object = await env.BLOBS.get(`blobs/${hash}`);
  if (!object) return json({ error: "not_found" }, 404);
  const headers = new Headers(CORS);
  headers.set("Content-Type", object.httpMetadata?.contentType || "application/octet-stream");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("ETag", object.httpEtag);
  return new Response(object.body, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/v1/")) return json({ ok: true, service: "life-workshop-cloudflare-sync" });
    if (!env.SYNC_TOKEN) return json({ error: "sync_token_not_configured" }, 503);
    if (!authorized(request, env)) return json({ error: "unauthorized" }, 401);
    try {
      if (request.method === "GET" && url.pathname === "/v1/status") return handleStatus(env);
      if (request.method === "GET" && url.pathname === "/v1/changes") return handlePull(url, env);
      if (request.method === "POST" && url.pathname === "/v1/changes") return handlePush(request, env);
      const blobMatch = url.pathname.match(/^\/v1\/blob\/([a-f0-9]{64})$/);
      if (blobMatch && request.method === "PUT") return handleBlobPut(request, env, blobMatch[1]);
      if (blobMatch && request.method === "GET") return handleBlobGet(env, blobMatch[1]);
      return json({ error: "not_found" }, 404);
    } catch (error) {
      return json({ error: "internal_error", message: error instanceof Error ? error.message : String(error) }, 500);
    }
  },
};
