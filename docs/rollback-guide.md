# Rollback Guide

## Frontend Rollback (Vercel)
1. Open the Vercel project → **Deployments**.
2. Locate the last known-good production deployment.
3. Click **`⋯` → Instant Rollback** (completes in seconds with zero rebuild).

## Backend Rollback (Render)
1. Open the Render service → **Events / Deploys**.
2. Locate the last known-good build.
3. Click **Rollback to this deploy** (or revert the bad commit on `main` and push).
4. Wait ~60s and verify:
   ```bash
   curl -fsSL https://<api-host>/actuator/health
   ```

## Database Rollback (PostgreSQL)
- **Never run `flyway clean` in production** (`clean-disabled: true` is enforced).
- For buggy code that did **not** break the schema: roll back app containers only.
- For a bad forward migration:
  1. Write a new compensating forward migration (e.g., `V3__revert_bad_change.sql`), test locally/on Neon branch, and deploy.
  2. For severe data corruption, restore from the latest Neon point-in-time branch or `pg_dump` backup using [database-backup-and-restore.md](database-backup-and-restore.md).

## Git Revert Pattern
```bash
git revert <bad-commit-sha>
git push origin main
```
