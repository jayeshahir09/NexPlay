# Production Security Checklist

## Authentication & Tokens
- **Password hashing:** `BCryptPasswordEncoder(strength=11)`.
- **Access tokens:** Short-lived HS256 JWT (`15 min` default) signed with `JWT_SECRET`.
- **Startup secret validation:** `JwtService` **fails fast** on startup in `staging` and `prod` if `JWT_SECRET` is missing, shorter than 32 bytes, or contains placeholder text (`dev_only` / `replace_with`).
- **Refresh tokens:** 48 random bytes, **SHA-256 hashed** before storage in PostgreSQL, rotated on every refresh, sent via `HttpOnly` cookie (`Secure=true`, `SameSite=None` in cross-origin prod, `Path=/api/v1/auth`).
- **Reuse detection:** Replaying a revoked refresh token immediately revokes all active sessions for that user.

## API & WebSocket Authorization
- **No wildcard CORS with credentials:** `CorsConfig` and `WebSocketConfig` parse exact comma-separated `FRONTEND_ORIGIN` entries and explicitly strip `*`.
- **STOMP authentication:** `StompAuthChannelInterceptor` requires a valid `Authorization: Bearer <jwt>` header on `CONNECT`.
- **Room authorization:** Unseated users are rejected on `SUBSCRIBE /topic/rooms/{code}` and REST `GET /api/v1/rooms/{code}` during active matches.
- **Zero card leaks:** Each player's private hand is sent exclusively to `/user/{username}/queue/rooms/{code}`. Unrevealed Black Three partner identity and hidden Mindi trump suit are stripped from other players' views on the server.
- **Server-authoritative gameplay:** Card ownership, follow-suit legality, turn order, trick winners, bids, and scores are enforced solely in Java.

## Rate Limiting & Hardening
- Sliding-window rate limiter on `/api/v1/auth/login` and `/api/v1/auth/register` (`30 req/min/IP`).
- STOMP action rate limiter (`15 actions/sec/user`) and `64 KB` max incoming frame limit.
- HTTP security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and HSTS (`max-age=31536000; includeSubDomains`).
- Secrets never logged; passwords, JWTs, refresh tokens, and private hands never written to logs.
- Containers run as **non-root** users (`cardarena` on backend, `nextjs` on frontend).
