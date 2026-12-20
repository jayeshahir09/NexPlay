# Environment Variables Reference

> **Security rules:**
> - Never commit `.env` or `.env.local` files containing real values.
> - Never put database credentials, JWT secrets, or refresh-token keys in `NEXT_PUBLIC_*` variables.
> - Production secrets live exclusively in the hosting provider's secret manager (Vercel & Render dashboards).

## Frontend Variables (`frontend/`)

| Variable | Example (Local) | Example (Prod Placeholder) | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | `https://cardarena.example.com` | Canonical public frontend URL |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8080` | `https://api.example.com` | Backend REST base URL (HTTPS in prod) |
| `NEXT_PUBLIC_WS_URL` | `ws://localhost:8080/ws` | `wss://api.example.com/ws` | Backend WebSocket URL (WSS in prod) |

## Backend Variables (`backend/`)

| Variable | Required In | Default (Dev) | Purpose |
| :--- | :--- | :--- | :--- |
| `SERVER_PORT` | All | `8080` | HTTP/WebSocket bind port (Render injects `PORT`; map in Dockerfile/config) |
| `SPRING_PROFILES_ACTIVE` | All | `dev` | Active profile: `dev`, `test`, `staging`, `prod` |
| `DATABASE_URL` | `dev`, `staging`, `prod` | `jdbc:postgresql://localhost:5432/cardarena` | PostgreSQL JDBC URL (include `?sslmode=require` for Neon/Supabase) |
| `DATABASE_USERNAME` | `dev`, `staging`, `prod` | `cardarena` | PostgreSQL username |
| `DATABASE_PASSWORD` | `dev`, `staging`, `prod` | *(placeholder)* | PostgreSQL password |
| `DB_POOL_MAX` | Optional | `5` | HikariCP max pool size (keep low on free tiers) |
| `DB_POOL_MIN` | Optional | `1` | HikariCP minimum idle connections |
| `FRONTEND_ORIGIN` | All | `http://localhost:3000` | Comma-separated exact allowed CORS/WS origins (never `*` with credentials) |
| `JWT_SECRET` | Phase 2+ | *(placeholder)* | ≥ 64 random chars for HMAC JWT signing |
| `JWT_ACCESS_TOKEN_EXPIRATION` | Phase 2+ | `900000` | Access token TTL in ms (15 min) |
| `JWT_REFRESH_TOKEN_EXPIRATION` | Phase 2+ | `604800000` | Refresh token TTL in ms (7 days) |
| `REDIS_URL` | Future optional | *(unset)* | Redis URL for multi-instance room coordination |
| `JAVA_TOOL_OPTIONS` | Render Free | `-Xmx280m -Xms128m -XX:+UseSerialGC` | Keeps JVM safely inside Render Free 512 MB RAM |
