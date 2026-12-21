"use client";

import Link from "next/link";
import { Crown, RefreshCw, Server, Spade } from "lucide-react";
import { useAuth } from "./AuthProvider";

interface ServerWakeLoaderProps {
  title?: string;
  compact?: boolean;
  onRetry?: () => void;
}

function getStageMessage(elapsed: number, waking: boolean): { heading: string; detail: string } {
  if (!waking && elapsed < 3) {
    return {
      heading: "Connecting to Game Server…",
      detail: "Loading your player profile and live tables.",
    };
  }
  if (elapsed < 22) {
    return {
      heading: "Waking Up Free Server…",
      detail: "Render's free server sleeps after 15 min idle — it usually starts in 30–60 seconds.",
    };
  }
  if (elapsed < 55) {
    return {
      heading: "Almost Ready…",
      detail: "Booting Spring Boot & syncing live multiplayer tables. Stay right here!",
    };
  }
  return {
    heading: "Still Starting Up…",
    detail: "Cold start is taking a little longer than usual. We're retrying automatically.",
  };
}

export function ServerWakeLoader({
  title,
  compact = false,
  onRetry,
}: ServerWakeLoaderProps) {
  const { serverStatus, wakeElapsedSeconds, wakeAttempts, retryConnection } = useAuth();
  const isWaking = serverStatus === "waking" || wakeElapsedSeconds >= 3;
  const stage = getStageMessage(wakeElapsedSeconds, isWaking);
  // Smooth ease toward 92% over ~55s so the bar always feels alive until server responds
  const progressPct = isWaking
    ? Math.min(92, Math.round(12 + (1 - Math.exp(-wakeElapsedSeconds / 24)) * 82))
    : 18;

  const handleRetry = () => {
    if (onRetry) onRetry();
    else retryConnection();
  };

  if (compact) {
    return (
      <div className="glass-panel rounded-2xl border border-emerald-700/60 p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-400/12">
          <Server className="h-6 w-6 text-amber-300 animate-pulse" />
        </div>
        <h2 className="mt-3 text-base font-extrabold text-white">
          {title ?? stage.heading}
        </h2>
        <p className="mx-auto mt-1 max-w-sm text-xs text-slate-300">
          {stage.detail}
        </p>
        <div className="mx-auto mt-4 h-2 max-w-xs overflow-hidden rounded-full bg-slate-900">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-400 transition-all duration-700"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <p className="mt-2 font-mono text-[11px] tabular-nums text-emerald-300/90">
          {wakeElapsedSeconds}s elapsed{wakeAttempts > 0 ? ` · Attempt #${wakeAttempts}` : ""}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleRetry}
            className="touch-manipulation inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/60 bg-emerald-950/70 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Now
          </button>
          <Link
            href="/chess"
            className="touch-manipulation inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
          >
            <Crown className="h-3.5 w-3.5" />
            Play Chess Meanwhile
          </Link>
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-lg items-center justify-center px-4 py-8">
      <div className="glass-panel relative w-full overflow-hidden rounded-3xl border border-emerald-700/65 p-6 text-center shadow-2xl sm:p-8">
        {/* Top shimmer bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden bg-slate-900">
          <div className="animate-thinking-shimmer h-full w-1/2 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
        </div>

        {/* Animated Beacon & Mini Card Emblem */}
        <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping"
          />
          <span
            aria-hidden
            className="absolute inset-1.5 rounded-full border border-amber-400/45 bg-emerald-950/90"
          />
          <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-lg">
            <Spade className="h-6 w-6 fill-current" />
          </span>
        </div>

        <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-300">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
          {isWaking ? "Render Free Cold Start" : "Connecting"}
        </p>

        <h1 className="mt-3 text-xl font-extrabold text-white sm:text-2xl">
          {title ?? stage.heading}
        </h1>
        <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-slate-300 sm:text-sm">
          {stage.detail}
        </p>

        {/* Smooth Progress Bar */}
        <div className="mx-auto mt-5 max-w-xs">
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 transition-all duration-700"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-[11px] tabular-nums text-emerald-300/90">
            <span>{wakeElapsedSeconds}s elapsed</span>
            <span>
              {wakeAttempts > 0 ? `Auto-retry #${wakeAttempts}` : "Checking health…"}
            </span>
          </div>
        </div>

        {/* Helpful Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleRetry}
            className="touch-manipulation inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/60 bg-emerald-950/75 px-4 py-2.5 text-xs font-bold text-emerald-100 transition active:scale-95 hover:bg-emerald-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Now
          </button>
          <Link
            href="/chess"
            className="touch-manipulation inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition active:scale-95 hover:bg-amber-300"
          >
            <Crown className="h-3.5 w-3.5" />
            Play Chess While Waiting
          </Link>
        </div>

        <p className="mt-4 text-[10px] text-slate-500">
          This page opens automatically the second the server wakes up.
        </p>
      </div>
    </main>
  );
}
