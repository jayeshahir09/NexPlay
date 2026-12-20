# Card Arena — Complete Architecture & Phase Status

## 1. Overview

Card Arena is a real-time, four-player online multiplayer card game platform built with **Next.js 16 (App Router, TypeScript, Tailwind CSS 4)**, **Spring Boot 3.4 (Java 21, Maven)**, **PostgreSQL + Flyway**, and **WebSockets (STOMP/WSS)**.

It supports two complete, server-authoritative Indian trick-taking card games:
- **Mindi (Dehla Pakad)** — 2v2 partnerships, `CUT_TRUMP` (*Katte*) & `HIDE_TRUMP`, KOT sweep detection, smart bot AI.
- **Black Three (Kali Teeli / 3 of Spades)** — Classic 250-point bidding (`150–250`), trump declaration, secret partner call & auto-reveal, smart bot AI.

---

## 2. Target `$0/month` Free-Tier Stack

```mermaid
flowchart LR
    U["Players (Desktop & Mobile)"] -->|"HTTPS (*.vercel.app / cardarena.example.com)"| FE["Next.js Frontend (Vercel Hobby - $0)"]
    U -->|"HTTPS REST + WSS (*.onrender.com / api.example.com)"| BE["Spring Boot 3 / Java 21 (Render Free - $0)"]
    BE -->|"JDBC + TLS (HikariCP max 5)"| DB[("Neon Free PostgreSQL (Singapore)")]
    BE -.->|"Optional multi-instance scaling"| R[("Upstash Redis Free")]
    GHA["GitHub Actions CI/CD"] -->|"Lint, Test, Build, Docker"| FE
    GHA -->|"Test, Build, Docker"| BE
```

- **Why Neon Free instead of Render Postgres Free?** Render's free PostgreSQL database **expires after 30 days**. Neon Free (`aws-ap-southeast-1`) has no 30-day deletion limit (`1 GB` storage, `100 CU-hrs/mo`).
- **Render Free note:** Sleeps after 15 minutes of inactivity (~50–60s cold start). JVM tuned to `-Xmx280m -Xms128m -XX:+UseSerialGC`.

---

## 3. Monorepo Structure

```text
backend/
  Dockerfile                    Multi-stage Java 21 JRE Alpine (non-root)
  src/main/java/com/cardarena/
    auth/                       BCrypt, HS256 JWT, refresh rotation, rate limiter
    cards/                      Suit, Rank, Card, Deck, HandSorter, TrickEvaluator
    games/common/               Polymorphic GameEngine & sanitized PlayerGameView
    games/mindi/                Mindi (Dehla Pakad) engine + bot AI
    games/blackthree/           Black Three (Kali Teeli) 250-pt engine + bot AI
    rooms/                      4-player room registry, per-room locks, bot scheduler
    ws/                         STOMP config, JWT interceptor, presence, action router
    history/                    PostgreSQL match history, stats, leaderboard
    config/                     SecurityConfig, CorsConfig
    common/                     ApiException, GlobalExceptionHandler, HealthController
  src/main/resources/
    application*.yml            dev, test, staging, prod
    db/migration/               V1__init_auth.sql, V2__init_games.sql
frontend/
  Dockerfile                    Multi-stage Node 22 Alpine standalone (non-root)
  src/app/
    page.tsx                    Casino-emerald hero landing page
    login/, register/           Authentication pages
    lobby/                      Stats strip, instant bot matches, create/join rooms
    rooms/[code]/               Live waiting room & mobile-first felt game table
    history/                    Match history, filters, stats, leaderboard
    rules/                      Visual rules reference for both games
  src/components/               AuthProvider, Navbar, PlayingCard, BackendStatus
  src/lib/                      api.ts (auto-refresh), cards.ts, sound.ts, types.ts, env.ts
.github/workflows/              ci.yml, deploy.yml
docker-compose.yml              Postgres 16 + optional Redis + backend + frontend
render.yaml                     Render Free Blueprint (Singapore)
docs/                           All 9 architecture, security, ops & deployment guides
```

---

## 4. Phase Verification Status

| Phase | Scope | Status |
| :--- | :--- | :--- |
| 1–12 | Architecture, Auth/JWT, Card Engine, Mindi, Black Three, Rooms, Bots, WebSockets, Next.js UI, Auto-Sorting, History/Stats, Automated Tests | **Complete (Locally Tested)** |
| 13 | Dockerfiles, `.dockerignore`, `docker-compose.yml`, `render.yaml`, GitHub Actions CI/CD | **Complete (Compose validated locally)** |
| 14–15 | Live cloud deployment (Neon + Render + Vercel) & custom domain HTTPS/WSS testing | **Pending User Cloud Setup** (no paid resources created) |
| 16 | All 9 runbooks & documentation | **Complete** |
