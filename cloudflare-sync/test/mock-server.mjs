import http from "node:http";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const workerUrl = pathToFileURL(resolve(fileURLToPath(new URL("../src/index.js", import.meta.url)))).href;
const worker = (await import(workerUrl)).default;
const records = new Map();
const changes = [];
const blobs = new Map();
let sequence = 0;
let etag = 0;

const normalize = (sql) => sql.trim().replace(/\s+/g, " ");

class Statement {
  constructor(sql, args = []) { this.sql = normalize(sql); this.args = args; }
  bind(...args) { return new Statement(this.sql, args); }
  async first() {
    const sql = this.sql;
    if (sql.includes("COALESCE(MAX(seq)")) return { seq: sequence };
    if (sql.includes("COUNT(*) AS count FROM records")) return { count: records.size };
    if (sql.includes("COUNT(*) AS count FROM blob_uploads")) return { count: [...blobs.keys()].filter((key) => key.startsWith("r2:")).length };
    if (sql.startsWith("SELECT payload, content_hash, deleted, updated_at, blob_hash FROM records WHERE")) return records.get(`${this.args[0]}|${this.args[1]}`) ?? null;
    throw new Error(`Unhandled first query: ${sql}`);
  }
  async all() {
    const match = this.sql.match(/^SELECT seq, collection, id, payload, content_hash, deleted, updated_at, blob_hash FROM changes WHERE seq > \? ORDER BY seq ASC LIMIT \?$/);
    if (match) return { results: changes.filter((item) => item.seq > this.args[0]).slice(0, this.args[1]) };
    throw new Error(`Unhandled all query: ${this.sql}`);
  }
  async run() {
    const sql = this.sql;
    const args = this.args;
    if (sql.startsWith("INSERT OR IGNORE INTO records")) {
      const key = `${args[0]}|${args[1]}`;
      if (records.has(key)) return { meta: { changes: 0 } };
      records.set(key, { collection: args[0], id: args[1], payload: args[2], content_hash: args[3], deleted: args[4], updated_at: args[5], blob_hash: args[6] });
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith("UPDATE records SET")) {
      const key = `${args[5]}|${args[6]}`;
      const current = records.get(key);
      if (!current || current.content_hash !== args[7]) return { meta: { changes: 0 } };
      records.set(key, { collection: args[5], id: args[6], payload: args[0], content_hash: args[1], deleted: args[2], updated_at: args[3], blob_hash: args[4] });
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith("INSERT INTO changes")) {
      sequence += 1;
      changes.push({ seq: sequence, collection: args[0], id: args[1], payload: args[2], content_hash: args[3], deleted: args[4], updated_at: args[5], blob_hash: args[6] });
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith("INSERT INTO blob_uploads")) return { meta: { changes: 1 } };
    throw new Error(`Unhandled run query: ${sql}`);
  }
}

const DB = { prepare: (sql) => new Statement(sql) };
const R2 = {
  async put(key, value, options) {
    const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
    const contentType = options?.metadata?.contentType ?? options?.httpMetadata?.contentType ?? "application/octet-stream";
    blobs.set(`r2:${key}`, { bytes: new Uint8Array(bytes), httpMetadata: { contentType }, etag: String(++etag) });
  },
  async get(key) {
    return this.getWithMetadata(key);
  },
  async getWithMetadata(key) {
    const object = blobs.get(`r2:${key}`);
    if (!object) return null;
    return { value: object.bytes.buffer.slice(object.bytes.byteOffset, object.bytes.byteOffset + object.bytes.byteLength), metadata: { contentType: object.httpMetadata?.contentType } };
  },
};

const env = { DB, BLOBS: R2, SYNC_TOKEN: process.env.SYNC_TOKEN || "test-secret" };
const port = Number(process.env.PORT || 8787);
http.createServer(async (request, response) => {
  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = ["GET", "HEAD"].includes(request.method) ? undefined : Buffer.concat(chunks);
    const workerResponse = await worker.fetch(new Request(`http://127.0.0.1:${port}${request.url}`, { method: request.method, headers: request.headers, body }), env);
    response.writeHead(workerResponse.status, Object.fromEntries(workerResponse.headers));
    response.end(Buffer.from(await workerResponse.arrayBuffer()));
  } catch (error) {
    response.writeHead(500, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: String(error) }));
  }
}).listen(port, "127.0.0.1", () => console.log("MOCK_WORKER_READY"));
