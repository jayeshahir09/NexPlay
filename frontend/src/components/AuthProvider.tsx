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
import { NameSetupModal } from "./NameSetupModal";

const NAME_SET_KEY = "ca_name_set";
const DISPLAY_NAME_KEY = "ca_display_name";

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
  updateDisplayName: (displayName: string) => Promise<void>;
  openNameModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readSavedName(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const val = window.localStorage.getItem(DISPLAY_NAME_KEY)?.trim();
  return val && val.length >= 2 ? val : undefined;
}

function hasUserSetName(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(NAME_SET_KEY) === "1";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [nameRequired, setNameRequired] = useState(false);

  const ensureGuestSession = useCallback(async () => {
    const savedName = readSavedName();
    const guest = await apiFetch<AuthResponse>(
      "/api/v1/auth/guest",
      {
        method: "POST",
        body: JSON.stringify(savedName ? { displayName: savedName } : {}),
      },
      false
    );
    setStoredToken(guest.accessToken);
    setUser(guest.user);
    return guest.user;
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const token = getStoredToken();
      if (!token) {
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
          await ensureGuestSession();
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
  }, [ensureGuestSession]);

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
            if (!publicEnv.authEnabled && !hasUserSetName()) {
              setNameRequired(true);
              setNameModalOpen(true);
            }
            return;
          } catch {
            if (!publicEnv.authEnabled) {
              await ensureGuestSession();
              if (!active) return;
              if (!hasUserSetName()) {
                setNameRequired(true);
                setNameModalOpen(true);
              }
              return;
            }
            throw new Error("Unauthenticated");
          }
        }
        const profile = await apiFetch<UserProfile>("/api/v1/auth/me");
        if (!active) return;
        setUser(profile);
        if (!publicEnv.authEnabled && !hasUserSetName()) {
          setNameRequired(true);
          setNameModalOpen(true);
        }
      } catch {
        if (!active) return;
        if (!publicEnv.authEnabled) {
          try {
            await ensureGuestSession();
            if (!active) return;
            if (!hasUserSetName()) {
              setNameRequired(true);
              setNameModalOpen(true);
            }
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
  }, [ensureGuestSession]);

  const updateDisplayName = useCallback(
    async (rawName: string) => {
      const cleaned = rawName.trim();
      if (cleaned.length < 2) {
        throw new Error("Name must be at least 2 characters.");
      }
      if (user) {
        const updated = await apiFetch<UserProfile>("/api/v1/auth/me", {
          method: "PATCH",
          body: JSON.stringify({ displayName: cleaned }),
        });
        setUser(updated);
      } else if (!publicEnv.authEnabled) {
        const guest = await apiFetch<AuthResponse>(
          "/api/v1/auth/guest",
          { method: "POST", body: JSON.stringify({ displayName: cleaned }) },
          false
        );
        setStoredToken(guest.accessToken);
        setUser(guest.user);
      }
      if (typeof window !== "undefined") {
        window.localStorage.setItem(DISPLAY_NAME_KEY, cleaned);
        window.localStorage.setItem(NAME_SET_KEY, "1");
      }
      setNameRequired(false);
    },
    [user]
  );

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

  const openNameModal = useCallback(() => {
    setNameRequired(false);
    setNameModalOpen(true);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refreshUser,
        updateDisplayName,
        openNameModal,
      }}
    >
      {children}
      <NameSetupModal
        open={nameModalOpen}
        initialName={user?.displayName?.startsWith("Player ") && nameRequired ? "" : user?.displayName ?? ""}
        required={nameRequired}
        onSave={updateDisplayName}
        onClose={() => setNameModalOpen(false)}
      />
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
