# ==========================================================
# Card Arena Frontend — Multi-stage Production Dockerfile
# Next.js standalone build + non-root runtime (no devDeps)
# ==========================================================

# ----- Stage 1: Dependencies -----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# ----- Stage 2: Build -----
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_APP_URL=https://cardarena.example.com
ARG NEXT_PUBLIC_API_URL=https://api.example.com
ARG NEXT_PUBLIC_WS_URL=wss://api.example.com/ws
ARG NEXT_PUBLIC_AUTH_ENABLED=false

ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_WS_URL=${NEXT_PUBLIC_WS_URL} \
    NEXT_PUBLIC_AUTH_ENABLED=${NEXT_PUBLIC_AUTH_ENABLED} \
    NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# ----- Stage 3: Minimal Non-Root Runtime -----
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -qO- "http://127.0.0.1:3000/" > /dev/null || exit 1

CMD ["node", "server.js"]
