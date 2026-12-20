# WebSocket Production Deployment (STOMP / WSS)

## Endpoint & Protocol
- **Endpoint:** `/ws` (native WebSocket with STOMP subprotocol — no SockJS fallback bloat).
- **Local:** `ws://localhost:8080/ws`
- **Production:** `wss://api.example.com/ws` (or `wss://<render-service>.onrender.com/ws`).

## Production Safeguards Configured
| Setting | Value | Purpose |
| :--- | :--- | :--- |
| Heartbeats | `10s / 10s` | Detects stale mobile/browser drops quickly |
| Max incoming message size | `64 KB` | Blocks oversized frame abuse |
| Send buffer / timeout | `512 KB` / `20s` | Prevents slow consumers from exhausting 512 MB RAM |
| Allowed origins | Exact `FRONTEND_ORIGIN` | Blocks cross-site WebSocket hijacking |
| Client reconnect delay | `2500 ms` | Automatically recovers from transient drops |
| Post-reconnect sync | REST `GET /api/v1/rooms/{code}` | Replays latest trick/turn state missed while offline |
| Action rate limit | `15 actions/sec/user` | Stops spam/replay bursts |

## Reverse Proxy (Nginx — when moving to AWS Lightsail / VM)
```nginx
location /ws {
    proxy_pass http://127.0.0.1:8080/ws;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}
```

## Free-Tier Note (Render Free)
Render natively supports long-lived WSS connections with **no fixed connection count cap or idle timeout while awake**. However, Render Free **sleeps after 15 minutes with no inbound traffic**, disconnecting idle lobbies until woken (~50–60s cold start). For uninterrupted 24/7 multiplayer rooms, upgrade to Railway Hobby (`~$7–10/mo`) or AWS Lightsail (`$12/mo`).
