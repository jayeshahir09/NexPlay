# Production Troubleshooting Guide

## 1. Backend Takes 50–60 Seconds to Respond (Render Free)
- **Cause:** Render Free spins down inactive services after 15 minutes.
- **Fix:** Wait ~60s for the cold start on the first hit to `/actuator/health`. For always-on production, upgrade to a non-sleeping tier (with approval).

## 2. Backend Crashes on Startup with `JWT_SECRET must be set...`
- **Cause:** Safety validator rejected a missing, short (`<32` bytes), or placeholder `JWT_SECRET` in `staging`/`prod`.
- **Fix:** Set a strong random secret (64+ chars) in Render Environment Variables and redeploy.

## 3. CORS or WebSocket Upgrade Rejected (`403` / `Origin not allowed`)
- **Cause:** `FRONTEND_ORIGIN` does not exactly match the browser URL (scheme, domain, port, or trailing slash).
- **Fix:** Set `FRONTEND_ORIGIN=https://<exact-domain>` (no trailing `/`, no `*`). Comma-separate if allowing multiple origins.

## 4. `401 Unauthorized` on Silent Refresh Across Vercel & Render
- **Cause:** Cross-origin cookies require HTTPS + `SameSite=None` + `Secure=true`.
- **Fix:** Verify `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=None` on Render, and confirm the frontend uses `credentials: "include"`.

## 5. OutOfMemoryError on Render Free (512 MB RAM)
- **Cause:** Default JVM ergonomics may over-allocate heap.
- **Fix:** Ensure `JAVA_TOOL_OPTIONS=-Xmx280m -Xms128m -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom` and `DB_POOL_MAX=5` are set.

## 6. Database Connection Timeout (Neon Free)
- **Cause:** Neon scales to zero after 5 min idle and requires TLS.
- **Fix:** Verify `?sslmode=require` is present in `DATABASE_URL`; retry once after Neon wakes (~1–2s).

## 7. Quick Diagnostic Commands
```bash
# Backend health
curl -i https://<api-host>/actuator/health
curl -i https://<api-host>/api/v1/health

# Local logs via Docker Compose
docker compose logs -f backend
docker compose logs -f postgres
```
