# Migrating Aegis to PostgreSQL, Upstash Redis & RBAC

Aegis ships in **local-first mode** (cases persist in browser `localStorage`) so it deploys with zero database setup. Use the ready-made foundations in this repo to move to multi-analyst, court-admissible production storage.

## 1. Distributed Rate Limiting (Upstash Redis — already wired)

`apps/web/lib/rateLimit.ts` automatically upgrades from in-memory to Upstash Redis REST API when these Vercel environment variables are present:

```env
UPSTASH_REDIS_REST_URL=https://YOUR_DB.upstash.io
UPSTASH_REDIS_REST_TOKEN=YOUR_TOKEN
```

No extra npm dependency or code change is required.

## 2. PostgreSQL Schema (`apps/web/db/schema.sql`)

1. Provision PostgreSQL 15+ (e.g., Neon or Supabase).
2. Set `DATABASE_URL` in Vercel environment variables.
3. Apply `apps/web/db/schema.sql`:
   ```bash
   psql "$DATABASE_URL" -f apps/web/db/schema.sql
   ```
4. For **court-admissible immutability**, connect your runtime app with a restricted role that has `INSERT, SELECT` only on `custody_events` and `api_audit_logs` (no `UPDATE` or `DELETE`).
5. Store raw uploaded binary files in S3 / Cloudflare R2 / GCS and write their object key into `evidence_artifacts.storage_key`.

## 3. Clerk RBAC (`apps/web/lib/rbac.ts`)

Set each user's role in Clerk Dashboard → **Users → Metadata → Public metadata**:

```json
{ "role": "admin" }
```

Supported roles: `admin`, `investigator`, `analyst` (default), `viewer`. Use `resolveAegisRole(sessionClaims?.metadata)` and `hasPermission(role, 'cases:delete')` inside server API routes once backed by PostgreSQL.

## 4. Scrubbing the Old Key from Git History (Optional)

Commit `82eafba` contained a previously hardcoded `nvapi-` key that was removed in `c44ae59`.

1. **First, revoke that old key** in `build.nvidia.com/settings/api-keys`.
2. If you also want to erase it from git history (rewrites commit hashes — coordinate with collaborators):
   ```bash
   pip install git-filter-repo
   # replace OLD_KEY_VALUE in a local secrets.txt file, then:
   git filter-repo --replace-text secrets.txt --force
   git push origin --force --all
   ```
