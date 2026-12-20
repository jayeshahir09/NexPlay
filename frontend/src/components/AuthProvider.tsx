"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { apiFetch, getStoredToken, setStoredToken } from "@/lib/api";
import {
  getOrCreateDeviceId,
  getSavedDisplayName,
  hasUserSetNameLocally,
  saveDisplayNameLocally,
} from "@/lib/deviceId";
import type { AuthResponse, UserProfile } from "@/lib/types";
import { NameSetupModal } from "./NameSetupModal";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
  openNameModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function syncLocalNameFromProfile(profile: UserProfile) {
  if (profile.displayName && !profile.displayName.startsWith("Player ")) {
    saveDisplayNameLocally(profile.displayName, true);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [nameRequired, setNameRequired] = useState(false);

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
        return;
      }
      const profile = await apiFetch<UserProfile>("/api/v1/auth/me");
      setUser(profile);
      syncLocalNameFromProfile(profile);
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
        if (token) {
          try {
            const profile = await apiFetch<UserProfile>("/api/v1/auth/me");
            if (!active) return;
            setUser(profile);
            syncLocalNameFromProfile(profile);
            // Seamlessly attach persistent ca_device_id to legacy token sessions
            await bindDeviceToCurrentUser();
            if (!active) return;
            if (!hasUserSetNameLocally() && profile.displayName.startsWith("Player ")) {
              setNameRequired(true);
              setNameModalOpen(true);
            }
            return;
          } catch {
            // Token expired or invalid -> fall through to persistent device key session
          }
        }

        const profile = await ensurePlayerSession();
        if (!active) return;
        if (!hasUserSetNameLocally() && profile.displayName.startsWith("Player ")) {
          setNameRequired(true);
          setNameModalOpen(true);
        }
      } catch {
        if (!active) return;
        setStoredToken(null);
        setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [ensurePlayerSession, bindDeviceToCurrentUser]);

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
