/**
 * Public runtime environment configuration.
 * - Local dev reads directly from frontend/.env.local.
 * - Production reads strictly from platform environment variables (Vercel / Docker build args).
 * NEVER place secrets, database credentials, or JWT keys in NEXT_PUBLIC_* variables.
 */
const isProd = process.env.NODE_ENV === "production";

function resolvePublicVar(name: string, value: string | undefined, devFallback: string): string {
  if (value && value.trim().length > 0) {
    return value.trim();
  }
  if (!isProd) {
    return devFallback;
  }
  // Warn visibly if a production build omitted a required public URL
  console.warn(
    `[Card Arena] Missing production environment variable ${name}. Set it in Vercel / Docker build args.`
  );
  return devFallback;
}

export const publicEnv = {
  appUrl: resolvePublicVar("NEXT_PUBLIC_APP_URL", process.env.NEXT_PUBLIC_APP_URL, "http://localhost:3000"),
  apiUrl: resolvePublicVar("NEXT_PUBLIC_API_URL", process.env.NEXT_PUBLIC_API_URL, "http://localhost:8080"),
  wsUrl: resolvePublicVar("NEXT_PUBLIC_WS_URL", process.env.NEXT_PUBLIC_WS_URL, "ws://localhost:8080/ws"),
  // Temporary toggle: false = automatic Guest Mode (no login/signup screen).
  // Set NEXT_PUBLIC_AUTH_ENABLED=true to restore Sign In & Register.
  authEnabled: process.env.NEXT_PUBLIC_AUTH_ENABLED === "true",
} as const;
