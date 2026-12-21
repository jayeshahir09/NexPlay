"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { apiFetch, getStoredToken, setStoredToken } from "@/lib/api";
import {
  getOrCreateDeviceId,
  getSavedDisplayName,
  hasUserSetNameLocally,
  saveDisplayNameLocally,
} from "@/lib/deviceId";
import { publicEnv } from "@/lib/env";
import type { AuthResponse, UserProfile } from "@/lib/types";
import { NameSetupModal } from "./NameSetupModal";

export type ServerStatus = "connecting" | "waking" | "online";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  serverStatus: ServerStatus;
  wakeElapsedSeconds: number;
  wakeAttempts: number;
  refreshUser: () => Promise<void>;
  retryConnection: () => void;
  updateDisplayName: (displayName: string) => Promise<void>;
  openNameModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function syncLocalNameFromProfile(profile: UserProfile) {
  if (profile.displayName && !profile.displayName.startsWith("Player ")) {
    saveDisplayNameLocally(profile.displayName, true);
  }
}

async function pingBackendLiveness(): Promise<boolean> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${publicEnv.apiUrl}/actuator/health/liveness`, {
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverStatus, setServerStatus] = useState<ServerStatus>("connecting");
  const [wakeElapsedSeconds, setWakeElapsedSeconds] = useState(0);
  const [wakeAttempts, setWakeAttempts] = useState(0);
  const [retryTrigger, setRetryTrigger] = useState(0);
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [nameRequired, setNameRequired] = useState(false);

  const wakeStartRef = useRef<number>(0);

  const ensurePlayerSession = useCallback(async () => {
    const deviceId = getOrCreateDeviceId();
    const savedName = getSavedDisplayName();
    const payload: Record<string, string> = {};
    if (deviceId) payload.deviceId = deviceId;
    if (savedName) payload.displayName = savedName;

    const session = await apiFetch<AuthResponse>(
      "/api/v1/auth/guest",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      false
    );
    setStoredToken(session.accessToken);
    setUser(session.user);
    syncLocalNameFromProfile(session.user);
    return session.user;
  }, []);

  const bindDeviceToCurrentUser = useCallback(async () => {
    const deviceId = getOrCreateDeviceId();
    if (!deviceId) return;
    try {
      await apiFetch(
        "/api/v1/auth/device",
        {
          method: "POST",
          body: JSON.stringify({ deviceId }),
        },
        false
      );
    } catch {
      // ignore if already bound or transient error
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const token = getStoredToken();
      if (!token) {
        await ensurePlayerSession();
        setServerStatus("online");
        return;
      }
      const profile = await apiFetch<UserProfile>("/api/v1/auth/me");
      setUser(profile);
      syncLocalNameFromProfile(profile);
      setServerStatus("online");
    } catch {
      try {
        await ensurePlayerSession();
        setServerStatus("online");
        return;
      } catch {
        setServerStatus("waking");
      }
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [ensurePlayerSession]);

  const retryConnection = useCallback(() => {
    setWakeAttempts((n) => n + 1);
    setRetryTrigger((n) => n + 1);
  }, []);

  // Initial connect with automatic cold-start detection
  useEffect(() => {
    let active = true;
    wakeStartRef.current = Date.now();

    // If first backend request takes >2.5s, show friendly Render wake-up loader immediately
    const slowTimer = window.setTimeout(() => {
      if (active) setServerStatus((prev) => (prev === "online" ? prev : "waking"));
    }, 2500);

    (async () => {
      try {
        const token = getStoredToken();
        if (token) {
          try {
            const profile = await apiFetch<UserProfile>("/api/v1/auth/me");
            if (!active) return;
            setUser(profile);
            syncLocalNameFromProfile(profile);
            setServerStatus("online");
            setWakeElapsedSeconds(0);
            setWakeAttempts(0);
            await bindDeviceToCurrentUser();
            if (!active) return;
            if (!hasUserSetNameLocally() && profile.displayName.startsWith("Player ")) {
              setNameRequired(true);
              setNameModalOpen(true);
            }
            return;
          } catch {
            // Token expired or backend waking -> fall through to persistent device key session
          }
        }

        const profile = await ensurePlayerSession();
        if (!active) return;
        setServerStatus("online");
        setWakeElapsedSeconds(0);
        setWakeAttempts(0);
        if (!hasUserSetNameLocally() && profile.displayName.startsWith("Player ")) {
          setNameRequired(true);
          setNameModalOpen(true);
        }
      } catch {
        if (!active) return;
        setStoredToken(null);
        setUser(null);
        setServerStatus("waking");
        setWakeAttempts((n) => Math.max(1, n));
      } finally {
        window.clearTimeout(slowTimer);
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(slowTimer);
    };
  }, [ensurePlayerSession, bindDeviceToCurrentUser, retryTrigger]);

  // Elapsed-seconds ticker + lightweight auto-retry polling while Render Free server wakes up
  useEffect(() => {
    if (serverStatus !== "waking") return;

    let active = true;
    let polling = false;
    if (!wakeStartRef.current) wakeStartRef.current = Date.now();

    const tickTimer = window.setInterval(() => {
      if (!active) return;
      const secs = Math.max(1, Math.floor((Date.now() - wakeStartRef.current) / 1000));
      setWakeElapsedSeconds(secs);
    }, 1000);

    const pollTimer = window.setInterval(async () => {
      if (!active || polling) return;
      polling = true;
      setWakeAttempts((n) => n + 1);
      const awake = await pingBackendLiveness();
      if (!active) {
        polling = false;
        return;
      }
      if (awake) {
        try {
          const profile = await ensurePlayerSession();
          if (!active) return;
          setServerStatus("online");
          setWakeElapsedSeconds(0);
          setWakeAttempts(0);
          setLoading(false);
          if (!hasUserSetNameLocally() && profile.displayName.startsWith("Player ")) {
            setNameRequired(true);
            setNameModalOpen(true);
          }
        } catch {
          // Server still finishing Spring Boot/DB init — try again next tick
        }
      }
      polling = false;
    }, 3500);

    return () => {
      active = false;
      window.clearInterval(tickTimer);
      window.clearInterval(pollTimer);
    };
  }, [serverStatus, ensurePlayerSession]);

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
        const deviceId = getOrCreateDeviceId();
        const payload: Record<string, string> = { displayName: cleaned };
        if (deviceId) payload.deviceId = deviceId;
        const session = await apiFetch<AuthResponse>(
          "/api/v1/auth/guest",
          { method: "POST", body: JSON.stringify(payload) },
          false
        );
        setStoredToken(session.accessToken);
        setUser(session.user);
        setServerStatus("online");
      }
      saveDisplayNameLocally(cleaned, true);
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
        serverStatus,
        wakeElapsedSeconds,
        wakeAttempts,
        refreshUser,
        retryConnection,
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
