"use client";

import type { CSSProperties } from "react";
import {
  Headphones,
  HeadphoneOff,
  Mic,
  MicOff,
  PhoneOff,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
} from "lucide-react";
import { parseCardCode, SUIT_META, type SuitCode } from "@/lib/cards";
import type { BlackThreeMeta, SeatView } from "@/lib/types";

/* -------------------------------------------------------------------------- */
/* High-Contrast Voice Controls (Direct Mic & Speaker Buttons)                */
/* -------------------------------------------------------------------------- */
export function VoiceControls({
  micEnabled,
  speakerEnabled,
  micLevel,
  peerCount,
  audioBlocked,
  onToggleMic,
  onToggleSpeaker,
  onLeave,
  onUnlockAudio,
}: {
  micEnabled: boolean;
  speakerEnabled: boolean;
  micLevel: number;
  peerCount: number;
  audioBlocked: boolean;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onLeave: () => void;
  onUnlockAudio: () => void;
}) {
  const active = micEnabled || speakerEnabled;

  return (
    <div className="flex items-center gap-0.5 rounded-xl border border-emerald-500/45 bg-slate-950/85 p-0.5 sm:gap-1 sm:p-1">
      {/* Microphone toggle — records & sends voice when enabled */}
      <button
        type="button"
        onClick={onToggleMic}
        title={micEnabled ? "Microphone ON (recording) — Click to mute" : "Turn Microphone ON to speak"}
        className={`touch-manipulation flex h-7 w-7 cursor-pointer items-center justify-center gap-1 rounded-lg text-[11px] font-bold transition sm:h-auto sm:w-auto sm:px-2.5 sm:py-1 land-icon-btn ${
          micEnabled
            ? "bg-emerald-500 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.55)] hover:bg-emerald-400"
            : "bg-slate-800 text-slate-200 hover:bg-slate-700"
        }`}
      >
        {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5 text-rose-400" />}
        <span className="land-hide hidden sm:inline">{micEnabled ? "Mic ON" : "Mic"}</span>
        {micEnabled && (
          <span className="land-hide hidden h-3 w-5 items-end gap-[2px] sm:flex" aria-hidden>
            {[0.3, 0.65, 1].map((threshold, idx) => (
              <span
                key={idx}
                className={`w-1 rounded-full transition-all ${
                  micLevel >= threshold * 25 ? "bg-slate-950" : "bg-slate-950/25"
                }`}
                style={{ height: `${Math.max(25, Math.min(100, micLevel * (idx === 1 ? 1.3 : 1)))}%` }}
              />
            ))}
          </span>
        )}
      </button>

      {/* Speaker toggle — plays incoming voice audio when enabled (listen-only works too!) */}
      <button
        type="button"
        onClick={audioBlocked ? onUnlockAudio : onToggleSpeaker}
        title={
          audioBlocked
            ? "Click to enable voice playback"
            : speakerEnabled
            ? "Speaker ON (hearing players) — Click to mute"
            : "Open Speaker to hear players"
        }
        className={`touch-manipulation flex h-7 w-7 cursor-pointer items-center justify-center gap-1 rounded-lg text-[11px] font-bold transition sm:h-auto sm:w-auto sm:px-2.5 sm:py-1 land-icon-btn ${
          audioBlocked
            ? "bg-amber-400 text-slate-950 animate-pulse"
            : speakerEnabled
            ? "bg-sky-500 text-slate-950 shadow-[0_0_12px_rgba(14,165,233,0.45)] hover:bg-sky-400"
            : "bg-slate-800 text-slate-200 hover:bg-slate-700"
        }`}
      >
        {speakerEnabled ? (
          <Headphones className="h-3.5 w-3.5" />
        ) : (
          <HeadphoneOff className="h-3.5 w-3.5 text-amber-300" />
        )}
        <span className="land-hide hidden sm:inline">
          {audioBlocked ? "Tap Audio" : speakerEnabled ? "Spk ON" : "Speaker"}
        </span>
      </button>

      {active && (
        <>
          <span
            className="land-hide hidden items-center gap-1 px-1 text-[10px] font-semibold text-emerald-300 md:inline-flex"
            title={`${peerCount + 1} player(s) in voice`}
          >
            <Volume2 className="h-3 w-3" />
            {peerCount + 1}
          </span>
          <button
            type="button"
            onClick={onLeave}
            title="Disconnect voice"
            className="land-hide hidden cursor-pointer rounded-lg p-1 text-rose-300 hover:bg-rose-950/80 sm:inline-flex"
          >
            <PhoneOff className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Prominent Hukum (Trump / Main Color) Banner                                */
/* -------------------------------------------------------------------------- */
export function HukumBanner({
  trumpSuit,
  trumpRevealed,
  gameType,
  revealPulse = false,
  compact = false,
}: {
  trumpSuit: string | null;
  trumpRevealed: boolean;
  gameType: "MINDI" | "BLACK_THREE";
  revealPulse?: boolean;
  compact?: boolean;
}) {
  const meta = trumpSuit ? SUIT_META[trumpSuit as SuitCode] : null;
  const isSecretSelf = gameType === "MINDI" && Boolean(meta) && !trumpRevealed;

  if (!meta) {
    return (
      <div
        className={`flex items-center gap-2 rounded-2xl border border-dashed border-amber-300/45 bg-slate-950/80 px-3 py-1.5 backdrop-blur ${
          compact ? "text-xs" : "text-sm"
        }`}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-300/40 bg-emerald-950 text-xs font-black text-amber-300">
          ?
        </span>
        <div className="leading-tight">
          <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300/90">
            Hukum / Trump
          </p>
          <p className="font-bold text-white">
            {gameType === "MINDI" ? "Hidden — Not Cut Yet" : "Waiting for Bid"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-2.5 rounded-2xl border-2 px-3.5 py-1.5 backdrop-blur transition-all ${
        meta.hukumBanner
      } ${revealPulse ? "animate-hukum-reveal" : ""}`}
    >
      {/* Crisp Mini Card Visual */}
      <div
        className={`flex h-9 w-7 shrink-0 flex-col items-center justify-center rounded-lg border-2 bg-white shadow-md ${
          meta.isRed ? "border-rose-400 text-rose-600" : "border-slate-500 text-slate-950"
        }`}
      >
        <span className="text-xl leading-none font-black">{meta.symbol}</span>
      </div>
      <div className="leading-tight">
        <p className="flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-[0.16em] text-amber-300">
          <Sparkles className="h-2.5 w-2.5" />
          Hukum · Main Color
          {isSecretSelf && (
            <span className="ml-1 rounded bg-amber-400 px-1 py-0.5 text-[8px] font-black text-slate-950">
              ONLY YOU
            </span>
          )}
        </p>
        <p className={compact ? "text-sm font-extrabold" : "text-base font-extrabold"}>
          {meta.name.toUpperCase()} {meta.symbol}{" "}
          <span
            className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
              meta.isRed
                ? "bg-rose-500 text-white"
                : "bg-slate-200 text-slate-950"
            }`}
          >
            {meta.colorLabel}
          </span>
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Crisp Ivory Mindi Mini-Card Chip (Unmistakable on dark felt!)              */
/* -------------------------------------------------------------------------- */
export function MindiChip({
  code,
  variant = "captured",
  size = "sm",
}: {
  code: string;
  variant?: "captured" | "opponent" | "left";
  size?: "xs" | "sm" | "md";
}) {
  const parsed = parseCardCode(code);
  const suitColor = parsed.isRed ? "text-rose-600" : "text-slate-950";

  const frame =
    variant === "left"
      ? "border-dashed border-slate-500/70 bg-slate-900/70 text-slate-400"
      : variant === "opponent"
      ? `border-2 border-rose-400 bg-white ${suitColor} shadow-[0_2px_8px_rgba(244,63,94,0.35)]`
      : `border-2 border-amber-300 bg-gradient-to-b from-amber-50 to-white ${suitColor} shadow-[0_2px_10px_rgba(16,185,129,0.45)]`;

  const dims =
    size === "xs"
      ? "h-6 min-w-[26px] px-1 text-[10px] rounded-md"
      : size === "md"
      ? "h-10 min-w-[34px] px-1.5 text-sm rounded-lg"
      : "h-8 min-w-[30px] px-1 text-xs rounded-lg";

  return (
    <span
      title={`Mindi ${parsed.rank}${parsed.symbol}`}
      className={`inline-flex flex-col items-center justify-center font-black leading-none select-none ${frame} ${dims}`}
    >
      <span>10</span>
      <span className={size === "xs" ? "text-[10px]" : "text-xs"}>{parsed.symbol}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* High-Visibility Mindi Tracker (Supports 4/6/8P Team & 5/7P Solo!)          */
/* -------------------------------------------------------------------------- */
export function MindiScoreboard({
  teamMode,
  ourTeamIndex,
  totalMindis,
  playerCount,
  teamMindis,
  teamTricks,
  teamCapturedMindis,
  mindisBySeat,
  tricksBySeat,
  capturedMindisBySeat,
  seatsByIndex,
  viewerSeat,
}: {
  teamMode: boolean;
  ourTeamIndex: number;
  totalMindis: number;
  playerCount: number;
  teamMindis: number[];
  teamTricks: number[];
  teamCapturedMindis: string[][];
  mindisBySeat: number[];
  tricksBySeat: number[];
  capturedMindisBySeat: string[][];
  seatsByIndex: Map<number, SeatView>;
  viewerSeat: number;
}) {
  // Build multiset of all expected Mindis (1 per suit for 1 deck, 2 per suit for 2 decks)
  const decks = totalMindis > 4 ? 2 : 1;
  const fullPool: string[] = [];
  for (let d = 0; d < decks; d++) {
    fullPool.push("S10", "H10", "C10", "D10");
  }
  const capturedAll = [...(teamCapturedMindis?.[0] ?? []), ...(teamCapturedMindis?.[1] ?? [])];
  const remainingPool = [...fullPool];
  for (const code of capturedAll) {
    const idx = remainingPool.indexOf(code);
    if (idx >= 0) remainingPool.splice(idx, 1);
  }

  if (!teamMode) {
    // 5 or 7 player Solo Free-For-All Mindi Scoreboard
    const rows = Array.from({ length: playerCount }, (_, i) => ({
      seatIndex: i,
      name:
        i === viewerSeat
          ? "You"
          : seatsByIndex.get(i)?.displayName?.split(" ")[0] ?? `S${i + 1}`,
      mindis: mindisBySeat[i] ?? 0,
      tricks: tricksBySeat[i] ?? 0,
      cards: capturedMindisBySeat?.[i] ?? [],
    })).sort((a, b) => b.mindis - a.mindis || b.tricks - a.tricks);

    return (
      <div className="rounded-2xl border border-emerald-500/50 bg-slate-950/88 px-3 py-2.5 shadow-xl backdrop-blur">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
            <Trophy className="h-4 w-4" />
            Mindi Board ({capturedAll.length}/{totalMindis} Captured)
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Left:
            </span>
            {remainingPool.length === 0 ? (
              <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                All Captured
              </span>
            ) : (
              remainingPool.map((c, idx) => (
                <MindiChip key={`${c}-${idx}`} code={c} variant="left" size="xs" />
              ))
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {rows.map((r) => (
            <div
              key={r.seatIndex}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${
                r.seatIndex === viewerSeat
                  ? "border-amber-400 bg-amber-400/15"
                  : "border-slate-700 bg-slate-900/80"
              }`}
            >
              <span className="font-bold text-white">{r.name}</span>
              <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-xs font-black text-white">
                {r.mindis} M
              </span>
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-amber-200">
                {r.tricks} Shar
              </span>
              {r.cards.length > 0 && (
                <div className="flex items-center gap-0.5">
                  {r.cards.map((mc, idx) => (
                    <MindiChip key={`${mc}-${idx}`} code={mc} variant="captured" size="xs" />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const ours = teamCapturedMindis?.[ourTeamIndex] ?? [];
  const opps = teamCapturedMindis?.[1 - ourTeamIndex] ?? [];

  return (
    <div className="rounded-xl border-2 border-emerald-500/50 bg-slate-950/90 p-1.5 shadow-xl backdrop-blur sm:rounded-2xl sm:p-3">
      {/* Ultra-compact 1-row mobile scoreboard (zero vertical scroll, safe horizontal overflow!) */}
      <div className="flex items-center justify-between gap-1 overflow-x-auto text-[10px] font-black md:hidden">
        <div className="flex shrink-0 items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-950/70 px-1.5 py-0.5">
          <span className="text-emerald-300">US</span>
          <span className="text-white">{teamMindis[ourTeamIndex]}M</span>
          <span className="text-amber-200">{teamTricks[ourTeamIndex]}S</span>
          {ours.map((mc, idx) => (
            <MindiChip key={`m-o-${mc}-${idx}`} code={mc} variant="captured" size="xs" />
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-0.5 text-slate-400">
          <span>L:</span>
          {remainingPool.length === 0 ? (
            <span className="text-amber-300">0</span>
          ) : (
            remainingPool.map((mc, idx) => (
              <MindiChip key={`m-l-${mc}-${idx}`} code={mc} variant="left" size="xs" />
            ))
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-950/60 px-1.5 py-0.5">
          {opps.map((mc, idx) => (
            <MindiChip key={`m-p-${mc}-${idx}`} code={mc} variant="opponent" size="xs" />
          ))}
          <span className="text-amber-200">{teamTricks[1 - ourTeamIndex]}S</span>
          <span className="text-white">{teamMindis[1 - ourTeamIndex]}M</span>
          <span className="text-rose-300">OP</span>
        </div>
      </div>

      {/* Rich desktop scoreboard */}
      <div className="hidden grid-cols-1 gap-2 md:grid md:grid-cols-[1fr_auto_1fr]">
      {/* Our Team */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/50 px-3 py-2 md:justify-start">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-emerald-500 px-2.5 py-1 text-lg font-black leading-none text-slate-950 shadow">
            {teamMindis[ourTeamIndex]}
          </span>
          <div className="leading-tight">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              Our Team Mindis
            </p>
            <p className="text-xs font-bold text-amber-200">
              {teamTricks[ourTeamIndex]} Shar (Tricks)
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {ours.length === 0 ? (
            <span className="text-[11px] text-emerald-200/55">None yet</span>
          ) : (
            ours.map((mc, idx) => (
              <MindiChip key={`${mc}-${idx}`} code={mc} variant="captured" size="sm" />
            ))
          )}
        </div>
      </div>

      {/* Center Remaining Mindis */}
      <div className="flex flex-col items-center justify-center gap-1 border-y border-slate-800 py-1.5 md:border-x md:border-y-0 md:px-4 md:py-0">
        <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
          {remainingPool.length} Left / {totalMindis}
        </span>
        <div className="flex flex-wrap justify-center gap-1">
          {remainingPool.length === 0 ? (
            <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              All {totalMindis} Out!
            </span>
          ) : (
            remainingPool.map((mc, idx) => (
              <MindiChip key={`${mc}-${idx}`} code={mc} variant="left" size="xs" />
            ))
          )}
        </div>
      </div>

      {/* Opponent Team */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/45 bg-rose-950/40 px-3 py-2 md:justify-end">
        <div className="flex flex-wrap items-center gap-1">
          {opps.length === 0 ? (
            <span className="text-[11px] text-rose-200/55">None yet</span>
          ) : (
            opps.map((mc, idx) => (
              <MindiChip key={`${mc}-${idx}`} code={mc} variant="opponent" size="sm" />
            ))
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right leading-tight">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
              Opponents Mindis
            </p>
            <p className="text-xs font-bold text-amber-200">
              {teamTricks[1 - ourTeamIndex]} Shar (Tricks)
            </p>
          </div>
          <span className="rounded-lg bg-rose-500 px-2.5 py-1 text-lg font-black leading-none text-white shadow">
            {teamMindis[1 - ourTeamIndex]}
          </span>
        </div>
      </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* High-Visibility Kali Tiddi Points Scoreboard                               */
/* Shows strictly INDIVIDUAL player points until Bheru (partner) is revealed, */
/* then combines into Bidders vs Defenders team totals!                       */
/* -------------------------------------------------------------------------- */
export function BlackThreeScoreboard({
  meta,
  seatsByIndex,
  viewerSeat,
}: {
  meta: BlackThreeMeta;
  seatsByIndex: Map<number, SeatView>;
  viewerSeat: number;
}) {
  const maxPts = meta.maxPoints || 250;
  const bid = meta.currentHighestBid || 0;
  const capturedArr = meta.capturedPoints ?? [];
  const totalCaptured = capturedArr.reduce((a, b) => a + b, 0);
  const remainingPts = Math.max(0, maxPts - totalCaptured);
  const bidderPct = bid > 0 ? Math.min(100, Math.round((meta.bidderTeamPoints / bid) * 100)) : 0;
  const defenderPct = maxPts > 0 ? Math.min(100, Math.round((meta.defenderTeamPoints / maxPts) * 100)) : 0;
  const partnerCodes =
    meta.calledPartnerCards && meta.calledPartnerCards.length > 0
      ? meta.calledPartnerCards
      : meta.calledPartnerCard
      ? [meta.calledPartnerCard]
      : [];

  // BEFORE Bheru reveals: show every player's OWN individual points only (zero team combining!)
  if (!meta.teamsCombined) {
    return (
      <div className="rounded-xl border border-amber-500/50 bg-slate-950/92 px-2.5 py-1.5 shadow-lg backdrop-blur sm:rounded-2xl sm:p-2.5">
        <div className="flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex shrink-0 items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300 sm:text-xs">
            <span>Solo Points</span>
            <span className="hidden rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-300 sm:inline">
              Combines when Bheru reveals
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {capturedArr.map((pts, sIdx) => {
              const name =
                sIdx === viewerSeat
                  ? "You"
                  : seatsByIndex.get(sIdx)?.displayName?.split(" ")[0] ?? `S${sIdx + 1}`;
              const isBidder = meta.highestBidderSeat === sIdx;
              return (
                <span
                  key={sIdx}
                  className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10px] font-bold sm:px-2 sm:py-1 sm:text-xs ${
                    isBidder
                      ? "border-amber-400 bg-amber-400/20 text-amber-200"
                      : sIdx === viewerSeat
                      ? "border-emerald-400/70 bg-emerald-950/70 text-emerald-100"
                      : "border-slate-700 bg-slate-900 text-slate-200"
                  }`}
                >
                  <span className="max-w-[54px] truncate">{name}</span>
                  <span className="font-mono font-black text-white">{pts}</span>
                </span>
              );
            })}
            <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {remainingPts}L
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border-2 border-amber-500/50 bg-slate-950/90 p-1.5 shadow-xl backdrop-blur sm:rounded-2xl sm:p-3">
      {/* Compact 1-row mobile view */}
      <div className="flex items-center justify-between gap-1.5 overflow-x-auto text-[10px] font-black md:hidden">
        <span className="shrink-0 rounded-lg border border-amber-400/60 bg-amber-950/60 px-2 py-0.5 text-amber-200">
          BID {meta.bidderTeamPoints}/{bid || "—"}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {partnerCodes.map((pc, idx) => {
            const p = parseCardCode(pc);
            return (
              <span
                key={`${pc}-${idx}`}
                className={`rounded border bg-white px-1 py-0.5 font-mono text-[10px] font-black leading-none ${
                  p.isRed ? "border-rose-400 text-rose-600" : "border-slate-500 text-slate-950"
                }`}
              >
                {p.rank}{p.symbol}
              </span>
            );
          })}
          <span className="text-[9px] text-emerald-300">{remainingPts}L</span>
        </div>
        <span className="shrink-0 rounded-lg border border-sky-400/60 bg-sky-950/60 px-2 py-0.5 text-sky-200">
          DEF {meta.defenderTeamPoints}
        </span>
      </div>

      {/* Rich desktop view */}
      <div className="hidden gap-2.5 md:grid md:grid-cols-[1.2fr_auto_1fr]">
      {/* Bidders Progress */}
      <div className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            <Trophy className="h-3.5 w-3.5" />
            Bidders Points (Combined)
          </span>
          <span className="font-mono text-base font-black text-white">
            {meta.bidderTeamPoints}{" "}
            <span className="text-xs font-bold text-amber-300">
              / {bid || "—"} Bid
            </span>
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              bid > 0 && meta.bidderTeamPoints >= bid ? "bg-emerald-400" : "bg-amber-400"
            }`}
            style={{ width: `${bidderPct}%` }}
          />
        </div>
        {meta.highestBidderSeat !== null && (
          <p className="text-[11px] text-amber-200/80">
            Bidder:{" "}
            <strong className="text-white">
              {seatsByIndex.get(meta.highestBidderSeat)?.displayName ?? `Seat ${meta.highestBidderSeat + 1}`}
            </strong>
          </p>
        )}
      </div>

      {/* Center Target / Partner Cards */}
      <div className="flex flex-col items-center justify-center gap-1 border-x border-slate-800 px-4 py-0">
        <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-black text-emerald-300">
          {remainingPts} pts left
        </span>
        {partnerCodes.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Bheru:
            </span>
            {partnerCodes.map((pc, idx) => {
              const p = parseCardCode(pc);
              return (
                <span
                  key={`${pc}-${idx}`}
                  className={`inline-flex items-center gap-0.5 rounded-md border-2 bg-white px-1.5 py-0.5 font-mono text-xs font-black shadow ${
                    p.isRed ? "border-rose-400 text-rose-600" : "border-slate-500 text-slate-950"
                  }`}
                >
                  {p.rank}
                  {p.symbol}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Defenders Points */}
      <div className="space-y-1 rounded-xl border border-sky-500/40 bg-sky-950/35 px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
            <Shield className="h-3.5 w-3.5" />
            Defenders (Combined)
          </span>
          <span className="font-mono text-base font-black text-white">
            {meta.defenderTeamPoints}{" "}
            <span className="text-xs font-bold text-slate-400">/ {maxPts}</span>
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className="h-full rounded-full bg-sky-400 transition-all duration-300"
            style={{ width: `${defenderPct}%` }}
          />
        </div>
        <p className="text-[11px] text-sky-200/80">
          Bheru revealed:{" "}
          {meta.revealedPartnerSeats
            .map((s) => seatsByIndex.get(s)?.displayName?.split(" ")[0] ?? `S${s + 1}`)
            .join(", ")}
        </p>
      </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Compact 15-Second Turn Countdown Bar                                       */
/* -------------------------------------------------------------------------- */
export function TurnTimerBar({
  secondsLeft,
  totalSeconds = 15,
  isYourTurn,
  activeName,
}: {
  secondsLeft: number;
  totalSeconds?: number;
  isYourTurn: boolean;
  activeName: string;
}) {
  const pct = Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100));
  const urgent = secondsLeft <= 4;
  const warn = secondsLeft <= 7 && secondsLeft > 4;
  const barColor = urgent
    ? "bg-rose-500"
    : warn
    ? "bg-amber-400"
    : isYourTurn
    ? "bg-emerald-400"
    : "bg-sky-400/80";

  return (
    <div
      className={`flex items-center gap-2 rounded-xl border px-2.5 py-1 text-[11px] font-bold backdrop-blur ${
        isYourTurn
          ? urgent
            ? "border-rose-400 bg-rose-950/75 text-rose-200 animate-pulse"
            : "border-amber-400/80 bg-amber-400/15 text-amber-200"
          : "border-emerald-300/20 bg-slate-950/65 text-emerald-100"
      }`}
    >
      <span className="max-w-[160px] shrink-0 truncate sm:max-w-none">
        {isYourTurn ? "YOUR TURN" : `${activeName}`}
      </span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-900">
        <div
          className={`h-full rounded-full transition-all duration-200 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        className={`w-7 shrink-0 text-right font-mono text-xs font-black ${
          urgent ? "text-rose-300" : warn ? "text-amber-300" : "text-white"
        }`}
      >
        {Math.max(0, Math.ceil(secondsLeft))}s
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Start-of-Game Card Giving (Dealing) Animation Overlay                      */
/* -------------------------------------------------------------------------- */
export function DealingAnimationOverlay({
  playerCount,
  cardsPerPlayer,
  onSkip,
}: {
  playerCount: number;
  cardsPerPlayer: number;
  onSkip: () => void;
}) {
  // Deal 2 visual rounds of cards fanning out radially toward every player's seat
  const rounds = 2;
  const totalFlying = playerCount * rounds;

  return (
    <div
      onClick={onSkip}
      title="Click to skip dealing animation"
      className="pointer-events-auto absolute inset-0 z-30 flex cursor-pointer items-center justify-center overflow-hidden rounded-[2rem] bg-emerald-950/55 backdrop-blur-[2px] sm:rounded-[2.5rem]"
    >
      {/* Animated Deck Stack in center */}
      <div className="relative h-24 w-16">
        {[0, 1, 2].map((stackIdx) => (
          <div
            key={stackIdx}
            className="card-back animate-deck-shuffle absolute left-1/2 top-1/2 h-24 w-16 rounded-xl border-2 border-amber-300/85 shadow-2xl"
            style={{
              marginLeft: `${stackIdx * 2 - 2}px`,
              marginTop: `${-stackIdx * 2}px`,
            }}
          >
            <div className="absolute inset-1.5 rounded-lg border border-amber-300/40" />
          </div>
        ))}

        {/* Flying Cards heading to every seat around the table */}
        {Array.from({ length: totalFlying }, (_, i) => {
          const seatIdx = i % playerCount;
          // Seat 0 = bottom (viewer, +90deg), going clockwise around the table
          const angleDeg = 90 + (seatIdx * 360) / playerCount;
          const rad = (angleDeg * Math.PI) / 180;
          const distX = Math.cos(rad) * 195;
          const distY = Math.sin(rad) * 140;
          const rot = ((seatIdx % 2 === 0 ? 1 : -1) * 18) + (i * 5) % 15;
          const delayMs = i * 75;

          const style = {
            "--deal-x": `${distX.toFixed(0)}px`,
            "--deal-y": `${distY.toFixed(0)}px`,
            "--deal-rot": `${rot}deg`,
            animationDelay: `${delayMs}ms`,
          } as CSSProperties;

          return (
            <div
              key={i}
              style={style}
              className="card-back animate-deal-fly absolute left-1/2 top-1/2 h-14 w-10 rounded-lg border border-amber-200/90 opacity-0 shadow-xl"
            />
          );
        })}
      </div>

      {/* Caption pill */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full border border-amber-400/70 bg-slate-950/90 px-4 py-1.5 text-xs font-extrabold tracking-wide text-amber-200 shadow-2xl">
        Dealing {cardsPerPlayer} cards to {playerCount} players...
        <span className="ml-2 font-normal text-slate-400">(tap to skip)</span>
      </div>
    </div>
  );
}
