"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch, ApiError } from "@/lib/api";
import { formatGameType, formatVariant, getDeckRuleSummary } from "@/lib/cards";
import { publicEnv } from "@/lib/env";
import type {
  GameType,
  GameVariant,
  RoomStateResponse,
  RoomSummary,
  StatsView,
} from "@/lib/types";

export default function LobbyPage() {
  const router = useRouter();
  const { user, loading: authLoading, openNameModal } = useAuth();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [stats, setStats] = useState<StatsView | null>(null);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [gameType, setGameType] = useState<GameType>("MINDI");
  const [variant, setVariant] = useState<GameVariant>("CUT_TRUMP");
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [isPublic, setIsPublic] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLobby = useCallback(async () => {
    if (!user) return;
    setLoadingRooms(true);
    try {
      const [roomList, myStats] = await Promise.all([
        apiFetch<RoomSummary[]>("/api/v1/rooms"),
        apiFetch<StatsView>("/api/v1/stats/me"),
      ]);
      setRooms(roomList);
      setStats(myStats);
    } catch {
      // ignore transient error
    } finally {
      setLoadingRooms(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    (async () => {
      try {
        const [roomList, myStats] = await Promise.all([
          apiFetch<RoomSummary[]>("/api/v1/rooms"),
          apiFetch<StatsView>("/api/v1/stats/me"),
        ]);
        if (!active) return;
        setRooms(roomList);
        setStats(myStats);
      } catch {
        // ignore transient error
      } finally {
        if (active) setLoadingRooms(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  async function handleCreateRoom(quickBotMatch: boolean, overrideType?: GameType) {
    setError(null);
    setBusy(true);
    try {
      const chosenType = overrideType ?? gameType;
      const chosenMax =
        chosenType === "MINDI" && maxPlayers % 2 !== 0 ? 4 : maxPlayers;
      const chosenVariant =
        chosenType === "BLACK_THREE"
          ? "STANDARD_250"
          : overrideType
          ? "CUT_TRUMP"
          : variant;
      const res = await apiFetch<RoomStateResponse>("/api/v1/rooms", {
        method: "POST",
        body: JSON.stringify({
          gameType: chosenType,
          variant: chosenVariant,
          isPublic: quickBotMatch ? false : isPublic,
          quickBotMatch,
          maxPlayers: chosenMax,
        }),
      });
      router.push(`/rooms/${res.code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create room.");
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    await joinRoom(code);
  }

  async function joinRoom(code: string) {
    setError(null);
    setBusy(true);
    try {
      await apiFetch<RoomStateResponse>(`/api/v1/rooms/${code}/join`, {
        method: "POST",
      });
      router.push(`/rooms/${code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not join room.");
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-slate-300">
        Loading Card Arena...
      </main>
    );
  }

  if (!user) {
    if (!publicEnv.authEnabled) {
      return (
        <main className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-lg items-center px-4 py-12">
          <div className="w-full rounded-2xl border border-amber-700/60 bg-slate-950/80 p-8 text-center shadow-2xl">
            <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
            <h1 className="mt-3 text-xl font-bold text-white">
              Backend Server Offline
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Start Spring Boot on{" "}
              <code className="font-mono text-emerald-300">{publicEnv.apiUrl}</code>{" "}
              to enter automatically as a guest player (no login required).
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 cursor-pointer rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
            >
              Retry Connection
            </button>
          </div>
        </main>
      );
    }
    return (
      <main className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-lg items-center px-4 py-12">
        <div className="w-full rounded-2xl border border-emerald-800/70 bg-slate-950/80 p-8 text-center shadow-2xl">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="mt-3 text-2xl font-bold text-white">
            Sign in to enter the Lobby
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Create rooms, invite three friends, or jump straight into a live
            match against smart bots.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-xl border border-emerald-600/60 bg-emerald-950/60 px-5 py-2.5 text-sm font-semibold text-emerald-100 hover:bg-emerald-900/60"
            >
              Create Account
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      {/* Header + Stats Strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-800/60 bg-slate-950/70 p-5 backdrop-blur">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold text-white sm:text-2xl">
            <span>
              Welcome, <span className="text-amber-300">{user.displayName}</span>
            </span>
            <button
              type="button"
              onClick={openNameModal}
              className="cursor-pointer rounded-full border border-emerald-600/60 bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200 hover:border-amber-400"
            >
              Change Name
            </button>
          </h1>
          <p className="text-xs text-slate-400 sm:text-sm">
            Mindi: 4, 6, or 8 players (teams) · Black Three: 4–8 players.
          </p>
        </div>

        {stats && (
          <div className="flex flex-wrap gap-3 text-center">
            {[
              { label: "Wins", value: stats.gamesWon, color: "text-emerald-300" },
              { label: "Played", value: stats.gamesPlayed, color: "text-white" },
              { label: "Win %", value: `${stats.winRate}%`, color: "text-amber-300" },
              { label: "KOTs", value: stats.mindiKots, color: "text-rose-300" },
            ].map((item) => (
              <div
                key={item.label}
                className="min-w-[68px] rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2"
              >
                <p className={`text-lg font-bold ${item.color}`}>{item.value}</p>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-rose-700/70 bg-rose-950/70 px-4 py-2.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Quick Solo Bot Launch */}
      <section className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleCreateRoom(true, "MINDI")}
          className="flex cursor-pointer items-center justify-between rounded-2xl border border-emerald-600/60 bg-gradient-to-r from-emerald-900/80 to-emerald-950/90 p-5 text-left transition hover:border-emerald-400 disabled:opacity-60"
        >
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-300">
              <Bot className="h-4 w-4" />
              Instant Solo Match
            </p>
            <p className="mt-1 text-lg font-bold text-white">
              Play Mindi ({maxPlayers % 2 === 0 ? maxPlayers : 4}P) vs Bots
            </p>
            <p className="text-xs text-emerald-200/70">
              {getDeckRuleSummary("MINDI", maxPlayers % 2 === 0 ? maxPlayers : 4).note}
            </p>
          </div>
          <Sparkles className="h-6 w-6 text-amber-300" />
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => handleCreateRoom(true, "BLACK_THREE")}
          className="flex cursor-pointer items-center justify-between rounded-2xl border border-amber-600/50 bg-gradient-to-r from-amber-950/70 to-slate-950/90 p-5 text-left transition hover:border-amber-400 disabled:opacity-60"
        >
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-300">
              <Bot className="h-4 w-4" />
              Instant Solo Match
            </p>
            <p className="mt-1 text-lg font-bold text-white">
              Play Black Three ({maxPlayers}P) vs Bots
            </p>
            <p className="text-xs text-amber-200/70">
              {getDeckRuleSummary("BLACK_THREE", maxPlayers).note}
            </p>
          </div>
          <Sparkles className="h-6 w-6 text-emerald-300" />
        </button>
      </section>

      {/* Main Grid: Create Room + Join + Open Rooms */}
      <section className="grid gap-6 lg:grid-cols-5">
        {/* Create Room */}
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/75 p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Plus className="h-5 w-5 text-amber-400" />
            Create Multiplayer Room
          </h2>

          <div className="grid grid-cols-2 gap-2">
            {(["MINDI", "BLACK_THREE"] as GameType[]).map((gt) => (
              <button
                key={gt}
                type="button"
                onClick={() => {
                  setGameType(gt);
                  setVariant(gt === "MINDI" ? "CUT_TRUMP" : "STANDARD_250");
                  if (gt === "MINDI" && maxPlayers % 2 !== 0) {
                    setMaxPlayers(maxPlayers === 5 ? 6 : 8);
                  }
                }}
                className={`cursor-pointer rounded-xl border px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  gameType === gt
                    ? "border-amber-400 bg-amber-400/15 text-amber-200"
                    : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {formatGameType(gt)}
              </button>
            ))}
          </div>

          {gameType === "MINDI" && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-400">Trump Variant</p>
              <div className="grid grid-cols-2 gap-2">
                {(["CUT_TRUMP", "HIDE_TRUMP"] as GameVariant[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVariant(v)}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      variant === v
                        ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {formatVariant(v)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-400">
                Number of Players{" "}
                {gameType === "MINDI" && (
                  <span className="text-emerald-300">(Even only)</span>
                )}
              </p>
              <span className="text-[11px] font-bold text-amber-300">
                {maxPlayers} Players
              </span>
            </div>
            <div
              className={`grid gap-1.5 ${
                gameType === "MINDI" ? "grid-cols-3" : "grid-cols-5"
              }`}
            >
              {(gameType === "MINDI" ? [4, 6, 8] : [4, 5, 6, 7, 8]).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setMaxPlayers(count)}
                  className={`cursor-pointer rounded-lg border py-2 text-xs font-bold transition ${
                    maxPlayers === count
                      ? "border-amber-400 bg-amber-400/20 text-amber-200"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {count}P
                </button>
              ))}
            </div>
            <p className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-[11px] text-emerald-200/85">
              {getDeckRuleSummary(gameType, maxPlayers).note}
            </p>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 text-emerald-500"
            />
            List room publicly in the lobby
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleCreateRoom(false)}
            className="w-full cursor-pointer rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
          >
            {busy ? "Creating..." : `Create ${maxPlayers}-Player Room`}
          </button>

          <div className="border-t border-slate-800 pt-4">
            <p className="mb-2 text-xs font-medium text-slate-400">
              Join by Invite Code
            </p>
            <form onSubmit={handleJoinByCode} className="flex gap-2">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ARENA7"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm tracking-widest text-white uppercase outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                disabled={busy || !joinCode.trim()}
                className="cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                Join
              </button>
            </form>
          </div>
        </div>

        {/* Public Rooms List */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Users className="h-5 w-5 text-emerald-400" />
              Open Public Rooms
            </h2>
            <button
              type="button"
              onClick={loadLobby}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          {loadingRooms ? (
            <p className="py-12 text-center text-sm text-slate-400">
              Loading rooms...
            </p>
          ) : rooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-12 text-center text-sm text-slate-400">
              No public waiting rooms right now. Create one or start an instant
              bot match!
            </div>
          ) : (
            <div className="space-y-2.5">
              {rooms.map((r) => (
                <div
                  key={r.code}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold tracking-wider text-amber-300">
                        {r.code}
                      </span>
                      <span className="rounded-full bg-emerald-900/80 px-2 py-0.5 text-[11px] font-medium text-emerald-200">
                        {formatGameType(r.gameType)} · {formatVariant(r.variant)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Host: {r.hostDisplayName} · {r.playerCount}/{r.maxPlayers || 4} seated
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || r.playerCount >= (r.maxPlayers || 4)}
                    onClick={() => joinRoom(r.code)}
                    className="cursor-pointer rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {r.playerCount >= (r.maxPlayers || 4) ? "Full" : "Join Seat"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
