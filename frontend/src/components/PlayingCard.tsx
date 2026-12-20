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
  xs: "h-10 w-[28px] rounded-md text-[10px]",
  sm: "h-[58px] w-[41px] rounded-lg text-[11px] sm:h-[70px] sm:w-[49px] sm:text-xs",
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
  const ink = card.isRed ? "text-rose-600" : "text-slate-950";
  const interactive = Boolean(onClick && playable);
  const b3Points = gameType === "BLACK_THREE" ? blackThreeCardPoints(code) : 0;
  const showMindiBadge = card.isMindi && gameType !== "BLACK_THREE";
  const showBlackThreeBadge = card.isBlackThree && gameType !== "MINDI";

  const borderStyle = showBlackThreeBadge
    ? "border-2 border-amber-500 ring-2 ring-amber-400/90"
    : showMindiBadge
    ? "border-2 border-emerald-500 ring-2 ring-amber-300/85 bg-gradient-to-b from-amber-50 via-white to-emerald-50"
    : isTrump
    ? "border-2 border-sky-400"
    : "border border-slate-300";

  return (
    <button
      type="button"
      style={style}
      onClick={interactive ? onClick : undefined}
      disabled={Boolean(onClick && !playable)}
      aria-label={`${card.rank} of ${card.suit}${card.isBlackThree ? " (Black Three, 30 points)" : card.isMindi ? " (Mindi)" : ""}`}
      className={[
        "card-ivory touch-manipulation relative flex shrink-0 select-none flex-col justify-between p-1 text-left transition-transform duration-150 sm:p-1.5",
        sizeClass,
        ink,
        borderStyle,
        selected ? "-translate-y-3 ring-2 ring-amber-400" : "",
        highlight ? "ring-2 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.55)]" : "",
        interactive
          ? "cursor-pointer active:scale-95 active:-translate-y-1 sm:hover:-translate-y-3 sm:hover:shadow-[0_12px_24px_rgba(0,0,0,0.55)]"
          : onClick
          ? "cursor-not-allowed"
          : "cursor-default",
        dimmed ? "brightness-[0.62] saturate-[0.55]" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Top-left rank + suit (extra crisp & legible on mobile phones) */}
      <div className="flex flex-col items-start leading-[0.92]">
        <span className={`font-black tracking-tighter ${size === "md" ? "text-[12px] sm:text-[15px]" : ""}`}>
          {card.rank}
        </span>
        <span className={size === "xs" ? "text-[10px]" : size === "md" ? "text-[11px] sm:text-sm" : "text-[12px] sm:text-sm"}>
          {card.symbol}
        </span>
      </div>

      {/* Hukum (Trump) corner dot */}
      {isTrump && size !== "xs" && (
        <span
          title="Hukum (Trump) card"
          className="absolute bottom-0.5 left-0.5 rounded bg-slate-900/90 px-1 py-0.5 text-[7px] font-black leading-none text-amber-300 sm:bottom-1 sm:left-1"
        >
          H
        </span>
      )}

      {/* Special point badges */}
      {showBlackThreeBadge && size !== "xs" && (
        <span className="absolute top-0.5 right-0.5 rounded bg-slate-950 px-1 py-0.5 text-[8px] font-black leading-none text-amber-300 ring-1 ring-amber-400/70 sm:top-1 sm:right-1">
          30
        </span>
      )}
      {gameType === "BLACK_THREE" && !card.isBlackThree && b3Points > 0 && size !== "xs" && (
        <span
          className={`absolute top-0.5 right-0.5 rounded px-1 py-0.5 text-[7px] font-extrabold leading-none text-white sm:top-1 sm:right-1 sm:text-[8px] ${
            b3Points === 10 ? "bg-indigo-700" : "bg-emerald-700"
          }`}
        >
          {b3Points}
        </span>
      )}
      {showMindiBadge && (
        <span
          className={`absolute top-0.5 right-0.5 rounded bg-gradient-to-r from-emerald-600 to-teal-600 font-black leading-none text-white shadow ring-1 ring-amber-300/80 sm:top-1 sm:right-1 ${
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
            ? "text-xs"
            : size === "sm"
            ? "text-lg sm:text-xl"
            : size === "md"
            ? "text-xl sm:text-4xl"
            : "text-4xl"
        }`}
      >
        {card.symbol}
      </div>

      {/* Bottom-right rotated rank (hidden on very small md mobile cards to reduce clutter) */}
      <div className={`rotate-180 flex-col items-start leading-none ${size === "md" ? "hidden sm:flex" : "flex"}`}>
        <span className="font-bold tracking-tighter">{card.rank}</span>
        <span className={size === "xs" ? "text-[10px]" : "text-xs sm:text-sm"}>
          {card.symbol}
        </span>
      </div>
    </button>
  );
}
