# Database Backup, Migrations & Restore Guide (PostgreSQL)

## Schema Migration Strategy (Flyway)
- Migrations live in `backend/src/main/resources/db/migration/`:
  - `V1__init_auth.sql` — `users`, `refresh_tokens`
  - `V2__init_games.sql` — `matches`, `match_players`, `player_stats`
- Production sets:
  - `spring.jpa.hibernate.ddl-auto=validate` (never `create-drop` or `update` in prod!)
  - `spring.flyway.validate-on-migrate=true`
  - `spring.flyway.clean-disabled=true` (prevents accidental wipes)
- Test every new migration against local Docker Postgres or a Neon staging branch **before** deploying to production.
- Never alter an already-applied `V*.sql` migration; always add a new forward migration (`V3__...sql`).

## Backup Strategy
- **Neon Free:** Built-in point-in-time history window (default free tier retention) plus database branching for safe pre-migration tests.
- **Manual Logical Backups (`pg_dump`):** Run periodically before major schema changes:
  ```bash
  pg_dump "postgresql://<user>:<password>@<host>/<db>?sslmode=require" \
    --format=custom --no-owner --no-privileges \
    -f "cardarena_backup_$(date +%Y%m%d_%H%M).dump"
  ```
- **Local Docker Backup:**
  ```powershell
  docker exec -t card-arena-postgres pg_dump -U cardarena -d cardarena -Fc > cardarena_local.dump
  ```

## Restore Procedure
1. **Verify target database** (never restore over prod blindly — test on a Neon branch or local DB first).
2. Restore with `pg_restore`:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-privileges \
     -d "postgresql://<user>:<password>@<host>/<db>?sslmode=require" \
     cardarena_backup_YYYYMMDD_HHMM.dump
   ```
3. Restart the backend and check `GET /actuator/health` + `GET /api/v1/leaderboard`.
4. Confirm row counts for `users`, `matches`, `match_players`, and `player_stats`.
