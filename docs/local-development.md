# Local Development Guide

## Prerequisites

- **Java 21 LTS** (verified: JDK 21)
- **Apache Maven 3.9+**
- **Node.js 20+ / 22+** and **npm**
- **Docker Desktop** (for local PostgreSQL in Phase 2+ and full Docker Compose in Phase 13)
- **Git**

## 1. Environment Setup

Copy the example environment file (never commit `.env`):

```powershell
Copy-Item .env.example .env
```

Review the placeholders in `.env`. Local defaults match the Docker Compose PostgreSQL setup that will be added in Phase 13.

## 2. Running the Backend (Spring Boot)

Run automated tests (uses H2 in PostgreSQL compatibility mode under the `test` profile — no running Postgres required):

```powershell
cd backend
mvn test
```

Run the backend locally against PostgreSQL (requires Postgres running on `localhost:5432` with `cardarena` DB — Phase 2+):

```powershell
cd backend
mvn spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Public health endpoints:
- `GET http://localhost:8080/api/v1/health`
- `GET http://localhost:8080/actuator/health`

## 3. Running the Frontend (Next.js)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

Quality checks:

```powershell
cd frontend
npm run lint
npx tsc --noEmit
npm run build
```

## 4. Database Note

Card Arena uses **PostgreSQL** (`org.postgresql:postgresql` + `flyway-database-postgresql`). In staging/production free tiers, use **Neon Free PostgreSQL** (Singapore) rather than Render Postgres Free (which expires after 30 days).
