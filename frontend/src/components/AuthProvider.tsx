"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { apiFetch, getStoredToken, setStoredToken } from "@/lib/api";
import type { AuthResponse, UserProfile } from "@/lib/types";
import { NameSetupModal } from "./NameSetupModal";

const NAME_SET_KEY = "ca_name_set";
const DISPLAY_NAME_KEY = "ca_display_name";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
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

  const ensurePlayerSession = useCallback(async () => {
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
      try {
        await ensurePlayerSession();
        return;
      } catch {
        // ignore if backend is offline
      }
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [ensurePlayerSession]);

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
          } catch {
            await ensurePlayerSession();
            if (!active) return;
          }
        } else {
          const profile = await apiFetch<UserProfile>("/api/v1/auth/me");
          if (!active) return;
          setUser(profile);
        }
        if (!hasUserSetName()) {
          setNameRequired(true);
          setNameModalOpen(true);
        }
      } catch {
        if (!active) return;
        try {
          await ensurePlayerSession();
          if (!active) return;
          if (!hasUserSetName()) {
            setNameRequired(true);
            setNameModalOpen(true);
          }
          return;
        } catch {
          // backend offline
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
  }, [ensurePlayerSession]);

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
      } else {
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

  const openNameModal = useCallback(() => {
    setNameRequired(false);
    setNameModalOpen(true);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        refreshUser,
        updateDisplayName,
        openNameModal,
      }}
    >
      {children}
      <NameSetupModal
        open={nameModalOpen}
        initialName={
          user?.displayName?.startsWith("Player ") && nameRequired
            ? ""
            : user?.displayName ?? ""
        }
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
