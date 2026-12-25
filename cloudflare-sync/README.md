# Life Workshop Cloudflare Sync

This Worker provides authenticated incremental JSON records in D1 and content-addressed media in Workers KV.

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
