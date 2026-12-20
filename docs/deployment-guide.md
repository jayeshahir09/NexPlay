# Deployment Guide (Free-Tier Initial Stack)

> **Status:** Ready to deploy — **not yet deployed to live cloud accounts**. No paid resources or domains have been purchased.

## Target `$0/month` Stack

| Layer | Provider | Region | Cost |
| :--- | :--- | :--- | :--- |
| **PostgreSQL** | **Neon Free** | AWS Singapore (`aws-ap-southeast-1`) | `$0/mo` (no 30-day expiry; 1 GB storage; 100 CU-hrs/mo) |
| **Backend (temporary)** | **Render Free** (Docker, Java 21) | Singapore | `$0/mo` (sleeps after 15 min idle, ~50–60s cold start) |
| **Frontend** | **Vercel Hobby** | Global Edge CDN | `$0/mo` (non-commercial student use) |

> **Why NOT Render Postgres Free?** Render's free PostgreSQL database expires and is deleted after **30 days**. Use **Neon Free** (or Supabase Free) so your data persists.

---

## Step 1: Create PostgreSQL Database (Neon Free)

1. Sign up at Neon and create a new project in **AWS Singapore (`aws-ap-southeast-1`)**.
2. Copy the connection host, database name (`neondb`), username, and password.
3. Build your JDBC URL:
   ```text
   jdbc:postgresql://<your-neon-host>/neondb?sslmode=require
   ```
4. Never commit this URL or password to Git.

---

## Step 2: Deploy Backend to Render Free

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** (reads `render.yaml`) **or** **New → Web Service** (Docker runtime, `rootDir: backend`, `plan: free`, `region: singapore`).
3. Set these **secret environment variables** in Render Dashboard:
   - `SPRING_PROFILES_ACTIVE=prod`
   - `DATABASE_URL=jdbc:postgresql://<neon-host>/neondb?sslmode=require`
   - `DATABASE_USERNAME=<neon-user>`
   - `DATABASE_PASSWORD=<neon-password>`
   - `JWT_SECRET=<generate-64-char-random-string>`
   - `FRONTEND_ORIGIN=https://<your-project>.vercel.app` (exact origin, no trailing slash, no `*`)
   - `COOKIE_SECURE=true`
   - `COOKIE_SAME_SITE=None`
   - `DB_POOL_MAX=5`
   - `DB_POOL_MIN=1`
   - `JAVA_TOOL_OPTIONS=-Xmx280m -Xms128m -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom`
4. Verify health endpoint:
   ```text
   https://<your-render-service>.onrender.com/actuator/health
   ```
   Expected response: `{"status":"UP"}` (first request after sleep may take ~50–60s).

---

## Step 3: Deploy Frontend to Vercel Hobby

1. Import the GitHub repository in Vercel.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variables:
   - `NEXT_PUBLIC_APP_URL=https://<your-project>.vercel.app`
   - `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com`
   - `NEXT_PUBLIC_WS_URL=wss://<your-render-service>.onrender.com/ws`
4. Deploy.
5. Copy the final Vercel URL back into Render's `FRONTEND_ORIGIN` and redeploy Render if changed.

---

## Step 4: Custom Domain & HTTPS (Optional Later)

Once you approve purchasing a domain (placeholders until then):
- **Frontend:** `cardarena.example.com` → CNAME to `cname.vercel-dns.com`
- **Backend:** `api.example.com` → CNAME to `<your-service>.onrender.com`
- Update `NEXT_PUBLIC_*` on Vercel and `FRONTEND_ORIGIN` on Render, then redeploy.
- Both Vercel and Render issue and renew Let's Encrypt TLS certificates automatically and enforce HTTP → HTTPS redirects.

---

## Step 5: Mandatory Post-Deployment Tests

Before marking deployment complete, verify on real devices:
1. Open public frontend URL over HTTPS.
2. Register two+ accounts and sign in.
3. Verify room creation (Mindi & Black Three), 4-player join, and 5th-player rejection (`ROOM_FULL`).
4. Verify private hands (no player sees another's cards), auto-sorting, turn sync, and WSS active in DevTools → Network → WS.
5. Refresh mid-game and confirm seamless reconnection.
6. Complete a match and confirm results appear in `/history` and PostgreSQL.
7. Test mobile browser layout (360–430px width).
