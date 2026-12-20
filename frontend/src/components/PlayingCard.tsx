"use client";

import type { CSSProperties } from "react";
import { blackThreeCardPoints, parseCardCode } from "@/lib/cards";

interface PlayingCardProps {
  code?: string;
  faceDown?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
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
  xs: "h-11 w-[30px] rounded-md text-[10px]",
  sm: "h-[58px] w-[42px] rounded-lg text-[11px] sm:h-16 sm:w-11 sm:text-xs",
  md: "h-[82px] w-[56px] rounded-xl text-xs sm:h-28 sm:w-[76px] sm:text-sm",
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
  const ink = card.isRed ? "text-rose-600" : "text-slate-900";
  const interactive = Boolean(onClick && playable);
  const b3Points = gameType === "BLACK_THREE" ? blackThreeCardPoints(code) : 0;
  const showMindiBadge = card.isMindi && gameType !== "BLACK_THREE";
  const showBlackThreeBadge = card.isBlackThree && gameType !== "MINDI";

  const borderStyle = showBlackThreeBadge
    ? "border-amber-500 ring-2 ring-amber-400/90"
    : showMindiBadge
    ? "border-emerald-500 ring-2 ring-amber-300/85 bg-gradient-to-b from-amber-50 via-white to-emerald-50"
    : isTrump
    ? "border-sky-400 ring-1 ring-sky-300/80"
    : "border-slate-300";

  return (
    <button
      type="button"
      style={style}
      onClick={interactive ? onClick : undefined}
      disabled={Boolean(onClick && !playable)}
      aria-label={`${card.rank} of ${card.suit}${card.isBlackThree ? " (Black Three, 30 points)" : card.isMindi ? " (Mindi)" : ""}`}
      className={[
        "card-ivory relative flex shrink-0 select-none flex-col justify-between border p-1.5 text-left transition-all duration-150",
        sizeClass,
        ink,
        borderStyle,
        selected ? "-translate-y-4 ring-2 ring-amber-400" : "",
        highlight ? "ring-2 ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.55)]" : "",
        interactive
          ? "cursor-pointer hover:-translate-y-3 hover:shadow-[0_12px_24px_rgba(0,0,0,0.55)] active:-translate-y-1"
          : onClick
          ? "cursor-not-allowed"
          : "cursor-default",
        dimmed ? "brightness-[0.65] saturate-[0.6]" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Top-left rank + suit */}
      <div className="flex flex-col items-start leading-none">
        <span className="font-bold tracking-tighter">{card.rank}</span>
        <span className={size === "xs" ? "text-[10px]" : "text-xs sm:text-sm"}>
          {card.symbol}
        </span>
      </div>

      {/* Hukum (Trump) corner dot */}
      {isTrump && size !== "xs" && (
        <span
          title="Hukum (Trump) card"
          className="absolute bottom-1 left-1 rounded bg-slate-900/90 px-1 py-0.5 text-[7px] font-extrabold leading-none text-amber-300"
        >
          H
        </span>
      )}

      {/* Special point badges */}
      {showBlackThreeBadge && size !== "xs" && (
        <span className="absolute top-1 right-1 rounded bg-slate-950 px-1 py-0.5 text-[8px] font-extrabold leading-none text-amber-300 ring-1 ring-amber-400/70">
          30
        </span>
      )}
      {gameType === "BLACK_THREE" && !card.isBlackThree && b3Points > 0 && size !== "xs" && (
        <span
          className={`absolute top-1 right-1 rounded px-1 py-0.5 text-[8px] font-extrabold leading-none text-white ${
            b3Points === 10 ? "bg-indigo-700" : "bg-emerald-700"
          }`}
        >
          {b3Points}
        </span>
      )}
      {showMindiBadge && (
        <span
          className={`absolute top-1 right-1 rounded bg-gradient-to-r from-emerald-600 to-teal-600 font-extrabold leading-none text-white shadow ring-1 ring-amber-300/80 ${
            size === "xs" ? "px-0.5 py-0.5 text-[6px]" : "px-1 py-0.5 text-[7px]"
          }`}
        >
          {size === "xs" ? "M" : "★M"}
        </span>
      )}

      {/* Center pip */}
      <div
        className={`pointer-events-none self-center font-serif leading-none ${
          size === "xs"
            ? "text-sm"
            : size === "sm"
            ? "text-xl"
            : size === "md"
            ? "text-3xl sm:text-4xl"
            : "text-4xl"
        }`}
      >
        {card.symbol}
      </div>

      {/* Bottom-right rotated rank */}
      <div className="flex rotate-180 flex-col items-start leading-none">
        <span className="font-bold tracking-tighter">{card.rank}</span>
        <span className={size === "xs" ? "text-[10px]" : "text-xs sm:text-sm"}>
          {card.symbol}
        </span>
      </div>
    </button>
  );
}
