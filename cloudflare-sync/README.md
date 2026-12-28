# Life Workshop Cloudflare Sync

This Worker provides authenticated incremental JSON records in D1 and content-addressed media in Workers KV.

## Event policy and protocol v2

Use the Worker origin as the client address. Do not append a version to it. All data endpoints require the existing bearer token.

| Route | Result |
| --- | --- |
| GET `/v2/status` | Existing counts, cursor and server time, plus `protocolVersion: 2` and `capabilities: {eventPolicy: 1, legacyBlocked: true}` |
| GET or POST `/v2/changes` | Existing change feed, payload hashes and conditional writes |
| GET or PUT `/v2/blob/<sha256>` | Existing KV objects with authenticated access |
| Any authenticated `/v1` route | HTTP 426 with a generic upgrade message. No records, media or conflict details |

CORS preflight returns 204 without accessing storage. Existing D1 tables, sequence numbers, tombstones and KV keys remain in place. The Worker never infers occurrence from a date. For live events, the JSON payload must be an object with the same string ID as its envelope. Older events can omit policy fields. Once a field is present on a live event, a replacement must retain it and supply a valid value.

| Field | Allowed values |
| --- | --- |
| `agendaPreference` | `auto`, `include`, `exclude` |
| `archivePolicy` | `memory`, `ordinary`, `hidden` |
| `occurrenceStatus` | `pending`, `occurred`, `notOccurred`, `cancelled` |

Malformed changes, duplicate keys and missing protected fields fail validation before any write in the request. A deliberate deletion uses `deleted: true`, a matching `baseHash` and no payload or media. The Worker computes the hash of the exact payload bytes itself. Replaying unchanged content is a no-op. A stale version returns 409. The existing per-row compare-and-set still applies during writes. A concurrent conflict after preflight can leave earlier rows committed, so pull fresh changes before retrying.

A successful status check is valid only for that request. A service rollback can still produce an HTTP 200 banner during upload. The client requires a JSON receipt for every original (ok equal to true, matching sha256 and byte size) and record batch (safe integer accepted between zero and the submitted count, safe integer cursor at least the previous cursor plus accepted). Zero inserts are valid on retry. A missing or invalid receipt stops subsequent writes and leaves the local baseline unchanged. Reconcile against the last pulled cursor on retry, since a write receipt may include concurrent edits that have not yet been read.

For an existing installation, coordinate the Worker and client upgrade. Pause synchronization, preserve backups and verify the new status response before resuming. Old clients must upgrade. Do not point them to an old Worker sharing the same storage. The protocol gate does not erase previously downloaded or cached copies. Keep sync paused if a rollback would restore old writers.

From the project root, run `node cloudflare-sync/test/event-policy-worker.mjs` for an isolated check with synthetic bindings. It does not contact Cloudflare.

## Initial provisioning

```powershell
cd cloudflare-sync
npx wrangler login
npx wrangler d1 create life-workshop-sync
npx wrangler kv namespace create life-workshop-sync-blobs
```

Put the D1 `database_id` and KV namespace `id` returned by Cloudflare into `wrangler.toml`, then run:

```powershell
npx wrangler d1 execute life-workshop-sync --remote --file schema.sql
npx wrangler secret put SYNC_TOKEN
npx wrangler deploy
```

Use the deployed `https://<worker>.<subdomain>.workers.dev` address and the same `SYNC_TOKEN` in Life Workshop's Cloud Sync page on every device.
