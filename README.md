# Card Arena

Online four-player real-time multiplayer card game platform featuring **Mindi (Dehla Pakad)** and **Black Three (Kali Teeli)**.

> **Status:** Complete full-stack codebase — **locally built and tested**. Not yet deployed to live cloud accounts (awaiting Neon / Render / Vercel account setup). No paid services or domains have been created.

## Key Features
- **Secure Authentication:** Registration, login, BCrypt hashing, HS256 JWT access tokens, rotating SHA-256-hashed `HttpOnly` refresh cookies, reuse-detection revocation, and per-IP auth rate limiting.
- **Mindi (Dehla Pakad):** 2v2 partnerships, **Cut Trump (*Katte*)** & **Hide Trump** variants, KOT (4–0) sweep detection, automatic follow-suit enforcement.
- **Black Three (Kali Teeli):** Classic **250-point** deck (`3♠=30`, `A/K/Q/J/10=10`, `5=5`), bidding (`150–250`), trump declaration, secret partner call with automatic reveal on play.
- **Multiplayer & Bots:** 6-char room codes, strict 4-player cap (`409 ROOM_FULL`), host controls, optional AI bot fill, instant solo matches vs bots, reconnect recovery.
- **Real-Time WebSockets (STOMP/WSS):** Heartbeats (`10s/10s`), JWT auth on `CONNECT`, room membership check on `SUBSCRIBE`, zero card leaks via private per-user queues (`/user/{username}/queue/rooms/{code}`).
- **Polished Casino-Emerald UI:** Crisp ivory playing cards, automatic suit-alternating & trump-first hand sorting, playable-card highlights, bidding/partner modals, last-trick viewer, match log, Web Audio sound effects (with mute), mobile-first responsive table.
- **History, Stats & Leaderboard:** Completed matches and cumulative player stats persisted in PostgreSQL via Flyway migrations.
- **Production DevOps:** Multi-stage non-root Dockerfiles, `docker-compose.yml` (Postgres 16 + optional Redis), `render.yaml` Blueprint (Render Free Singapore), GitHub Actions CI/CD.

## Technology Stack
- **Frontend:** Next.js 16 (App Router, standalone output), React 19, TypeScript, Tailwind CSS 4, `@stomp/stompjs`, `lucide-react`
- **Backend:** Spring Boot 3.4.5 (Java 21, Maven), Spring Security, Spring WebSocket, Spring Data JPA, Flyway, Actuator, JJWT
- **Database:** PostgreSQL 16 (local Docker / **Neon Free** in staging & prod — avoid Render Postgres Free due to 30-day expiry)

## Quick Start

### Option 1 — Run Locally (Dev Mode)
```powershell
Copy-Item .env.example .env

# Backend tests (H2 PostgreSQL-compatibility mode)
cd backend
mvn test

# Frontend dev server
cd ../frontend
npm install
npm run dev
```

### Option 2 — Full Stack with Docker Compose
```powershell
docker compose up --build
# Optional Redis:
docker compose --profile redis up --build
```
- Frontend: `http://localhost:3000`
- Backend Health: `http://localhost:8080/actuator/health`

## Documentation
- [Architecture](docs/architecture.md)
- [Local Development](docs/local-development.md)
- [Environment Variables](docs/environment-variables.md)
- [Deployment Guide (Free Tiers)](docs/deployment-guide.md)
- [Production Security](docs/production-security.md)
- [Database Backup & Restore](docs/database-backup-and-restore.md)
- [WebSocket Deployment](docs/websocket-deployment.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Rollback Guide](docs/rollback-guide.md)

## Live Application URLs
- **Staging:** Not deployed yet
- **Production:** Not deployed yet
