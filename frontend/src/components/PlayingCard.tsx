"use client";

import type { CSSProperties } from "react";
import { blackThreeCardPoints, parseCardCode } from "@/lib/cards";

interface PlayingCardProps {
  code?: string;
  faceDown?: boolean;
  size?: "xs" | "sm" | "table" | "md" | "lg";
  gameType?: "MINDI" | "BLACK_THREE";
  isTrump?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  highlight?: boolean;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
}

const SIZE_CLASSES: Record<NonNullable<PlayingCardProps["size"]>, string> = {
  xs: "h-11 w-[32px] rounded-md text-[10px]",
  sm: "h-[60px] w-[42px] rounded-lg text-[11px] sm:h-[72px] sm:w-[50px] sm:text-xs",
  table: "h-[80px] w-[56px] rounded-xl text-xs sm:h-[98px] sm:w-[70px] sm:text-sm",
  md: "h-[64px] w-[44px] rounded-lg text-[11px] min-[390px]:h-[70px] min-[390px]:w-[48px] min-[430px]:h-[74px] min-[430px]:w-[51px] sm:h-[108px] sm:w-[74px] sm:rounded-xl sm:text-sm",
  lg: "h-28 w-[74px] rounded-xl text-base sm:h-32 sm:w-[88px]",
};

export function PlayingCard({
  code,
  faceDown = false,
  size = "md",
  gameType,
  isTrump = false,
  playable = false,
  dimmed = false,
  highlight = false,
  selected = false,
  onClick,
  className = "",
  style,
}: PlayingCardProps) {
  const sizeClass = SIZE_CLASSES[size];

  if (faceDown || !code) {
    return (
      <div
        style={style}
        className={`card-back relative shrink-0 border-2 border-emerald-200/80 ${sizeClass} ${className}`}
        aria-label="Face-down card"
      >
        <div className="absolute inset-1 rounded border border-amber-300/35" />
      </div>
    );
  }

  const card = parseCardCode(code);
  const ink = card.isRed ? "text-red-600" : "text-slate-950";
  const interactive = Boolean(onClick && playable);
  const b3Points = gameType === "BLACK_THREE" ? blackThreeCardPoints(code) : 0;
  const showMindiBadge = card.isMindi && gameType !== "BLACK_THREE";
  const showBlackThreeBadge = card.isBlackThree && gameType !== "MINDI";
  const showB3PointBadge =
    gameType === "BLACK_THREE" && !card.isBlackThree && b3Points > 0 && size !== "xs";
  const showAnyPointBadge = showBlackThreeBadge || showMindiBadge || showB3PointBadge;
  const showTrumpBadge = isTrump && size !== "xs";

  // Clear border color-coding so red vs black, Hukum, and high-value cards pop immediately
  const borderStyle = showBlackThreeBadge
    ? "border-2 border-amber-500 ring-2 ring-amber-400/90"
    : showMindiBadge
    ? "border-2 border-emerald-500 ring-2 ring-amber-300/85 bg-gradient-to-b from-amber-50 via-white to-emerald-50"
    : isTrump
    ? "border-2 border-sky-400"
    : card.isRed
    ? "border-[1.5px] border-rose-300"
    : "border-[1.5px] border-slate-400/90";

  const pointBadgeNode = showBlackThreeBadge ? (
    <span className="rounded bg-slate-950 px-1 py-0.5 text-[8px] font-black leading-none text-amber-300 ring-1 ring-amber-400/80">
      30
    </span>
  ) : showB3PointBadge ? (
    <span
      className={`rounded px-1 py-0.5 text-[8px] font-extrabold leading-none text-white ${
        b3Points === 10 ? "bg-indigo-700" : "bg-emerald-700"
      }`}
    >
      {b3Points}
    </span>
  ) : showMindiBadge ? (
    <span
      className={`rounded bg-gradient-to-r from-emerald-600 to-teal-600 font-black leading-none text-white shadow ring-1 ring-amber-300/80 ${
        size === "xs" ? "px-0.5 py-[1px] text-[6px]" : "px-1 py-0.5 text-[7px]"
      }`}
    >
      {size === "xs" ? "M" : "★M"}
    </span>
  ) : null;

  // Compact zero-overlap layout used for table cards, sm, xs, and mobile md hand cards
  const useCompactFlow = size === "xs" || size === "sm" || size === "table";

  const commonClasses = [
    "card-ivory touch-manipulation relative flex shrink-0 select-none flex-col overflow-hidden text-left transition-transform duration-150",
    sizeClass,
    ink,
    borderStyle,
    selected ? "-translate-y-3 ring-2 ring-amber-400" : "",
    highlight ? "ring-2 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.58)]" : "",
    playable ? "card-playable" : "",
    interactive
      ? "cursor-pointer active:scale-95 active:-translate-y-1 sm:hover:-translate-y-3 sm:hover:shadow-[0_14px_26px_rgba(0,0,0,0.58)]"
      : onClick
      ? "cursor-not-allowed"
      : "cursor-default",
    dimmed ? "brightness-[0.72] saturate-[0.68]" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      style={style}
      onClick={interactive ? onClick : undefined}
      disabled={Boolean(onClick && !playable)}
      aria-label={`${card.rank} of ${card.suit}${card.isBlackThree ? " (Kali Tiddi, 30 points)" : card.isMindi ? " (Mindi)" : ""}`}
      className={commonClasses}
    >
      {useCompactFlow ? (
        /* Zero-overlap structured flow: Header (Rank+Suit) -> Big Center Color Pip -> Optional Bottom Badges */
        <div
          className={`flex h-full w-full flex-col justify-between ${
            size === "xs" ? "p-[3px]" : size === "table" ? "p-1 sm:p-1.5" : "p-1"
          }`}
        >
          {/* Top row: crisp bold Rank + Suit side-by-side (never collides with badges or center pip) */}
          <div className="flex w-full items-center justify-between gap-0.5 leading-none">
            <span
              className={`font-black tracking-tighter ${
                size === "xs"
                  ? "text-[11px]"
                  : size === "table"
                  ? "text-[14px] sm:text-[17px]"
                  : "text-[12px] sm:text-[14px]"
              }`}
            >
              {card.rank}
            </span>
            <span
              className={
                size === "xs"
                  ? "text-[10px]"
                  : size === "table"
                  ? "text-[13px] sm:text-[16px]"
                  : "text-[11px] sm:text-[13px]"
              }
            >
              {card.symbol}
            </span>
          </div>

          {/* Middle row: unmistakable large colored suit emblem */}
          <div className="flex flex-1 items-center justify-center leading-none">
            <span
              className={`pointer-events-none font-serif leading-none ${
                size === "xs"
                  ? "text-sm"
                  : size === "table"
                  ? "text-[28px] sm:text-4xl"
                  : "text-xl sm:text-2xl"
              }`}
            >
              {card.symbol}
            </span>
          </div>

          {/* Bottom row: dedicated non-overlapping strip for Hukum (H) and point/Mindi badges */}
          {(showTrumpBadge || showAnyPointBadge) && (
            <div className="flex w-full items-center justify-between gap-0.5 leading-none">
              {showTrumpBadge ? (
                <span
                  title="Hukum (Trump) card"
                  className="rounded bg-slate-900 px-1 py-[1px] text-[7px] font-black leading-none text-amber-300"
                >
                  H
                </span>
              ) : (
                <span />
              )}
              {pointBadgeNode}
            </div>
          )}
        </div>
      ) : (
        /* Hand Cards: zero-overlap compact flow on mobile (<640px), classic casino card on desktop (sm+) */
        <>
          {/* Mobile (<640px) AND Landscape phone md card — zero-overlap structured flow */}
          <div
            className={`card-compact-view flex h-full w-full flex-col justify-between p-[3px] ${
              size === "lg" ? "hidden" : "sm:hidden"
            }`}
          >
            <div className="flex w-full items-center justify-between gap-0.5 leading-none">
              <span className="text-[12px] font-black tracking-tighter">
                {card.rank}
              </span>
              <span className="text-[11px]">{card.symbol}</span>
            </div>
            <div className="flex flex-1 items-center justify-center leading-none">
              <span className="pointer-events-none font-serif text-[22px] leading-none">
                {card.symbol}
              </span>
            </div>
            {(showTrumpBadge || showAnyPointBadge) && (
              <div className="flex w-full items-center justify-between gap-0.5 leading-none">
                {showTrumpBadge ? (
                  <span
                    title="Hukum (Trump) card"
                    className="rounded bg-slate-900 px-1 py-[1px] text-[7px] font-black leading-none text-amber-300"
                  >
                    H
                  </span>
                ) : (
                  <span />
                )}
                {pointBadgeNode}
              </div>
            )}
          </div>

          {/* Desktop (sm+) / lg classic casino card */}
          <div
            className={`card-classic-view relative h-full w-full flex-col justify-between p-1.5 ${
              size === "lg" ? "flex" : "hidden sm:flex"
            }`}
          >
            {/* Top row: stacked rank+suit on left, optional point/Mindi badge on right */}
            <div className="flex w-full items-start justify-between">
              <div className="flex flex-col items-center leading-[0.95]">
                <span className="text-[15px] font-black tracking-tighter">
                  {card.rank}
                </span>
                <span className="text-sm">{card.symbol}</span>
              </div>
              {pointBadgeNode}
            </div>

            {/* Center pip */}
            <div className="pointer-events-none flex flex-1 items-center justify-center font-serif text-4xl leading-none">
              {card.symbol}
            </div>

            {/* Bottom row: optional H badge on left, rotated rank+suit on right */}
            <div className="flex w-full items-end justify-between">
              {showTrumpBadge ? (
                <span
                  title="Hukum (Trump) card"
                  className="rounded bg-slate-900 px-1 py-0.5 text-[8px] font-black leading-none text-amber-300"
                >
                  H
                </span>
              ) : (
                <span />
              )}
              <div className="flex rotate-180 flex-col items-center leading-[0.95]">
                <span className="text-[13px] font-bold tracking-tighter">
                  {card.rank}
                </span>
                <span className="text-xs">{card.symbol}</span>
              </div>
            </div>
          </div>
        </>
      )}
    </button>
  );
}
