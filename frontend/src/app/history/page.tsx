"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Flame, History, Trophy } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ServerWakeLoader } from "@/components/ServerWakeLoader";
import { apiFetch } from "@/lib/api";
import { formatGameType, formatVariant } from "@/lib/cards";
import type {
  LeaderboardEntry,
  MatchHistoryItem,
  StatsView,
} from "@/lib/types";

export default function HistoryPage() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<"history" | "leaderboard">("history");
  const [filter, setFilter] = useState<"ALL" | "MINDI" | "BLACK_THREE">("ALL");
  const [history, setHistory] = useState<MatchHistoryItem[]>([]);
  const [stats, setStats] = useState<StatsView | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const lbPromise = apiFetch<LeaderboardEntry[]>(
          "/api/v1/leaderboard?limit=20",
          {},
          false
        );
        if (user) {
          const [h, s, lb] = await Promise.all([
            apiFetch<MatchHistoryItem[]>(
              `/api/v1/history/me?gameType=${filter}`
            ),
            apiFetch<StatsView>("/api/v1/stats/me"),
            lbPromise,
          ]);
          if (!active) return;
          setHistory(h);
          setStats(s);
          setLeaderboard(lb);
        } else {
          const lb = await lbPromise;
          if (!active) return;
          setLeaderboard(lb);
        }
      } catch {
        // leave empty on error
      } finally {
        if (active) setLoading(false);
      }
    }
    if (!authLoading) load();
    return () => {
      active = false;
    };
  }, [user, authLoading, filter]);

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-4 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            History &amp; Leaderboard
          </h1>
          <p className="text-sm text-slate-400">
            Completed matches and live standings persisted in PostgreSQL.
          </p>
        </div>

        <div className="flex rounded-xl border border-white/[0.08] bg-[#12181b] p-1">
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "history"
                ? "bg-[#d9a441] text-[#0b0f10]"
                : "text-stone-400 hover:text-stone-100"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            My Matches
          </button>
          <button
            type="button"
            onClick={() => setTab("leaderboard")}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "leaderboard"
                ? "bg-[#d9a441] text-[#0b0f10]"
                : "text-stone-400 hover:text-stone-100"
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Leaderboard
          </button>
        </div>
      </div>

      {/* Personal Stats Banner */}
      {user && stats && (
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <div className="rounded-xl border border-emerald-800/60 bg-slate-950/75 p-3 sm:p-4">
            <p className="text-xs text-slate-400">Games Played</p>
            <p className="mt-1 text-2xl font-bold text-white">
              {stats.gamesPlayed}
            </p>
            <p className="text-[11px] text-emerald-300">
              {stats.gamesWon}W – {stats.gamesLost}L
            </p>
          </div>
          <div className="rounded-xl border border-emerald-800/60 bg-slate-950/75 p-3 sm:p-4">
            <p className="text-xs text-slate-400">Win Rate</p>
            <p className="mt-1 text-2xl font-bold text-emerald-300">
              {stats.winRate}%
            </p>
            <p className="text-[11px] text-slate-400">
              Total Score: {stats.totalPoints}
            </p>
          </div>
          <div className="rounded-xl border border-amber-800/50 bg-slate-950/75 p-3 sm:p-4">
            <p className="flex items-center gap-1 text-xs text-slate-400">
              <Award className="h-3.5 w-3.5 text-amber-400" />
              Mindi KOTs
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-300">
              {stats.mindiKots}
            </p>
            <p className="text-[11px] text-slate-400">
              Mindi Wins: {stats.mindiWon}/{stats.mindiPlayed}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3 sm:p-4">
            <p className="flex items-center gap-1 text-xs text-slate-400">
              <Flame className="h-3.5 w-3.5 text-rose-400" />
              Streak
            </p>
            <p className="mt-1 text-2xl font-bold text-white">
              {stats.currentStreak}
            </p>
            <p className="text-[11px] text-slate-400">
              Best: {stats.bestStreak} · Kali Tiddi Wins: {stats.blackThreeWon}
            </p>
          </div>
        </section>
      )}

      {tab === "history" ? (
        !user ? (
          <ServerWakeLoader compact />
        ) : (
          <section className="space-y-4">
            <div className="flex gap-2">
              {(["ALL", "MINDI", "BLACK_THREE"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    filter === f
                      ? "bg-[#d9a441] text-[#0b0f10]"
                      : "border border-white/[0.08] bg-[#12181b] text-stone-300 hover:border-[#d9a441]/50"
                  }`}
                >
                  {f === "ALL" ? "All Games" : formatGameType(f)}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-24 animate-pulse rounded-xl border border-slate-800/80 bg-slate-900/60"
                  />
                ))}
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-10 text-center text-sm text-slate-400">
                No completed matches yet. Finish a game from the{" "}
                <Link href="/lobby" className="text-amber-400 hover:underline">
                  Lobby
                </Link>{" "}
                to see it here!
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((m) => (
                  <div
                    key={m.matchId}
                    className="rounded-xl border border-slate-800 bg-slate-950/75 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            m.youWon
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {m.youWon ? (m.yourKot ? "KOT WIN" : "WIN") : "LOSS"}
                        </span>
                        <span className="font-semibold text-white">
                          {formatGameType(m.gameType)} ·{" "}
                          {formatVariant(m.variant)}
                        </span>
                        <span className="font-mono text-xs text-slate-500">
                          #{m.roomCode}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {new Date(m.endedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300">{m.summary}</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      {m.participants.map((p) => (
                        <span
                          key={p.seatIndex}
                          className={`rounded-md border px-2 py-0.5 ${
                            p.won
                              ? "border-emerald-700/60 bg-emerald-950/60 text-emerald-200"
                              : "border-slate-700 bg-slate-900 text-slate-300"
                          }`}
                        >
                          {p.displayName} ({p.score >= 0 ? "+" : ""}
                          {p.score})
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )
      ) : (
        <section className="space-y-4">
          {/* Top 3 Leaderboard Podium */}
          {leaderboard.length >= 3 && (
            <div className="grid grid-cols-3 items-end gap-2 sm:gap-4">
              {[leaderboard[1], leaderboard[0], leaderboard[2]].map((row) => {
                const isFirst = row.rank === 1;
                const isSecond = row.rank === 2;
                const medal = isFirst ? "🥇" : isSecond ? "🥈" : "🥉";
                return (
                  <div
                    key={`pod-${row.username}`}
                    className={`glass-panel flex flex-col items-center rounded-2xl border p-3 text-center transition hover:-translate-y-0.5 sm:p-4 ${
                      isFirst
                        ? "border-amber-400/75 bg-gradient-to-b from-amber-950/55 to-slate-950/90 shadow-[0_0_28px_rgba(251,191,36,0.18)] sm:py-6"
                        : isSecond
                        ? "border-slate-400/45"
                        : "border-amber-700/45"
                    }`}
                  >
                    <span className={isFirst ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"}>
                      {medal}
                    </span>
                    <span
                      className={`mt-2 flex items-center justify-center rounded-full font-black text-slate-950 shadow-lg ${
                        isFirst
                          ? "h-12 w-12 text-lg ring-2 ring-amber-300"
                          : "h-10 w-10 text-sm ring-2 ring-white/20"
                      }`}
                      style={{ backgroundColor: row.avatarColor }}
                    >
                      {row.displayName.charAt(0).toUpperCase()}
                    </span>
                    <p className="mt-2 max-w-full truncate text-xs font-extrabold text-white sm:text-sm">
                      {row.displayName}
                    </p>
                    <p className="font-mono text-[11px] font-bold text-emerald-300 sm:text-xs">
                      {row.gamesWon}W · {row.totalPoints}p
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="glass-panel overflow-hidden rounded-2xl border border-slate-800/90">
          {leaderboard.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-400">
              No ranked players yet — play a match to claim #1!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 bg-slate-900/80 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3 text-right">Wins</th>
                    <th className="px-4 py-3 text-right">Played</th>
                    <th className="px-4 py-3 text-right">KOTs</th>
                    <th className="px-4 py-3 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {leaderboard.map((row) => {
                    const isSelf = Boolean(user && row.username === user.username);
                    const medal =
                      row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : row.rank === 3 ? "🥉" : null;
                    return (
                    <tr
                      key={row.username}
                      className={
                        isSelf
                          ? "bg-emerald-950/55 ring-1 ring-inset ring-emerald-500/40"
                          : "hover:bg-slate-900/40"
                      }
                    >
                      <td className="px-4 py-3 font-bold text-amber-300">
                        {medal ? `${medal} ` : ""}#{row.rank}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                            style={{ backgroundColor: row.avatarColor }}
                          >
                            {row.displayName.charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <p className="flex items-center gap-1.5 font-medium text-white">
                              {row.displayName}
                              {isSelf && (
                                <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-black text-emerald-300">
                                  YOU
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500">
                              @{row.username}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-300">
                        {row.gamesWon}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        {row.gamesPlayed}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-300">
                        {row.mindiKots}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-white">
                        {row.totalPoints}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </section>
      )}
    </main>
  );
}
