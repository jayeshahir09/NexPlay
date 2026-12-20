import { getOrCreateDeviceId, getSavedDisplayName } from "./deviceId";
import { publicEnv } from "./env";
import type { AuthResponse } from "./types";

const TOKEN_STORAGE_KEY = "ca_access_token";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function restoreSessionByDeviceKey(): Promise<string | null> {
  const deviceId = getOrCreateDeviceId();
  if (!deviceId) return null;
  const savedName = getSavedDisplayName();
  const payload: Record<string, string> = { deviceId };
  if (savedName) {
    payload.displayName = savedName;
  }
  const res = await fetch(`${publicEnv.apiUrl}/api/v1/auth/guest`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    return null;
  }
  const data = (await res.json()) as AuthResponse;
  setStoredToken(data.accessToken);
  return data.accessToken;
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      // First try cookie refresh; if third-party cookies are blocked (iOS Safari, etc.),
      // seamlessly resume the exact same player using the persistent ca_device_id key.
      const res = await fetch(`${publicEnv.apiUrl}/api/v1/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        const data = (await res.json()) as AuthResponse;
        setStoredToken(data.accessToken);
        return data.accessToken;
      }
      const resumed = await restoreSessionByDeviceKey();
      if (resumed) return resumed;
      setStoredToken(null);
      return null;
    } catch {
      try {
        const resumed = await restoreSessionByDeviceKey();
        if (resumed) return resumed;
      } catch {
        // ignore network failure
      }
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${publicEnv.apiUrl}${path}`, {
    ...options,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401 && retryOn401 && !path.startsWith("/api/v1/auth/")) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
  }

  if (!res.ok) {
    let code = "REQUEST_FAILED";
    let message = `Request failed (HTTP ${res.status})`;
    try {
      const body = (await res.json()) as {
        error?: string;
        message?: string;
        fieldErrors?: Record<string, string>;
      };
      if (body.error) code = body.error;
      if (body.message) message = body.message;
      if (body.fieldErrors && Object.keys(body.fieldErrors).length > 0) {
        message = Object.values(body.fieldErrors)[0];
      }
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(res.status, code, message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}
