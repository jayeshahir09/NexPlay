const DEVICE_ID_STORAGE_KEY = "ca_device_id";
const DISPLAY_NAME_KEY = "ca_display_name";
const NAME_SET_KEY = "ca_name_set";

function generateStrongDeviceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${crypto.randomUUID()}-${crypto.randomUUID()}`.replaceAll("-", "");
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Returns a persistent, cryptographically random device key stored in localStorage.
 * Only its SHA-256 hash is stored on the server so a player keeps their name,
 * match history, wins, streak, and leaderboard stats permanently without login.
 */
export function getOrCreateDeviceId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY)?.trim();
    if (existing && existing.length >= 16) {
      return existing;
    }
    const created = generateStrongDeviceId();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return null;
  }
}

export function getSavedDisplayName(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const val = window.localStorage.getItem(DISPLAY_NAME_KEY)?.trim();
    return val && val.length >= 2 ? val : undefined;
  } catch {
    return undefined;
  }
}

export function saveDisplayNameLocally(displayName: string, markSet = true): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DISPLAY_NAME_KEY, displayName);
    if (markSet) {
      window.localStorage.setItem(NAME_SET_KEY, "1");
    }
  } catch {
    // ignore storage quota errors
  }
}

export function hasUserSetNameLocally(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(NAME_SET_KEY) === "1";
  } catch {
    return true;
  }
}
