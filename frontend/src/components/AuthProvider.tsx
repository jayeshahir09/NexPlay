"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { apiFetch, getStoredToken, setStoredToken } from "@/lib/api";
import { publicEnv } from "@/lib/env";
import type { AuthResponse, UserProfile } from "@/lib/types";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  register: (payload: {
    username: string;
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const token = getStoredToken();
      if (!token) {
        // Attempt silent cookie refresh
        const res = await apiFetch<AuthResponse>(
          "/api/v1/auth/refresh",
          { method: "POST" },
          false
        );
        setStoredToken(res.accessToken);
        setUser(res.user);
        return;
      }
      const profile = await apiFetch<UserProfile>("/api/v1/auth/me");
      setUser(profile);
    } catch {
      if (!publicEnv.authEnabled) {
        try {
          const guest = await apiFetch<AuthResponse>(
            "/api/v1/auth/guest",
            { method: "POST", body: JSON.stringify({}) },
            false
          );
          setStoredToken(guest.accessToken);
          setUser(guest.user);
          return;
        } catch {
          // ignore if backend is offline
        }
      }
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = getStoredToken();
        if (!token) {
          try {
            const res = await apiFetch<AuthResponse>(
              "/api/v1/auth/refresh",
              { method: "POST" },
              false
            );
            if (!active) return;
            setStoredToken(res.accessToken);
            setUser(res.user);
            return;
          } catch {
            if (!publicEnv.authEnabled) {
              const guest = await apiFetch<AuthResponse>(
                "/api/v1/auth/guest",
                { method: "POST", body: JSON.stringify({}) },
                false
              );
              if (!active) return;
              setStoredToken(guest.accessToken);
              setUser(guest.user);
              return;
            }
            throw new Error("Unauthenticated");
          }
        }
        const profile = await apiFetch<UserProfile>("/api/v1/auth/me");
        if (!active) return;
        setUser(profile);
      } catch {
        if (!active) return;
        if (!publicEnv.authEnabled) {
          try {
            const guest = await apiFetch<AuthResponse>(
              "/api/v1/auth/guest",
              { method: "POST", body: JSON.stringify({}) },
              false
            );
            if (!active) return;
            setStoredToken(guest.accessToken);
            setUser(guest.user);
            return;
          } catch {
            // backend offline
          }
        }
        setStoredToken(null);
        setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await apiFetch<AuthResponse>(
      "/api/v1/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ identifier, password }),
      },
      false
    );
    setStoredToken(res.accessToken);
    setUser(res.user);
  }, []);

  const register = useCallback(
    async (payload: {
      username: string;
      email: string;
      password: string;
      displayName?: string;
    }) => {
      const res = await apiFetch<AuthResponse>(
        "/api/v1/auth/register",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
        false
      );
      setStoredToken(res.accessToken);
      setUser(res.user);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" }, false);
    } catch {
      // ignore network error on logout
    }
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
