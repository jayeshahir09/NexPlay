export type SuitCode = "S" | "H" | "C" | "D";

export const SUIT_META: Record<
  SuitCode,
  {
    symbol: string;
    name: string;
    colorLabel: string;
    isRed: boolean;
    badge: string;
    hukumBanner: string;
    chipClass: string;
  }
> = {
  S: {
    symbol: "♠",
    name: "Spades",
    colorLabel: "Black",
    isRed: false,
    badge: "bg-slate-900 text-slate-100 border-slate-400",
    hukumBanner:
      "border-slate-300/90 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white shadow-[0_0_24px_rgba(226,232,240,0.28)]",
    chipClass: "border-slate-500 bg-white text-slate-950",
  },
  H: {
    symbol: "♥",
    name: "Hearts",
    colorLabel: "Red",
    isRed: true,
    badge: "bg-rose-950/95 text-rose-300 border-rose-400",
    hukumBanner:
      "border-rose-400 bg-gradient-to-r from-rose-950 via-red-900 to-rose-950 text-rose-50 shadow-[0_0_24px_rgba(244,63,94,0.38)]",
    chipClass: "border-rose-500 bg-white text-rose-600",
  },
  C: {
    symbol: "♣",
    name: "Clubs",
    colorLabel: "Black",
    isRed: false,
    badge: "bg-emerald-950 text-emerald-200 border-emerald-400",
    hukumBanner:
      "border-emerald-300/90 bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-emerald-50 shadow-[0_0_24px_rgba(52,211,153,0.3)]",
    chipClass: "border-emerald-600 bg-white text-slate-950",
  },
  D: {
    symbol: "♦",
    name: "Diamonds",
    colorLabel: "Red",
    isRed: true,
    badge: "bg-amber-950/95 text-amber-300 border-orange-400",
    hukumBanner:
      "border-orange-400 bg-gradient-to-r from-amber-950 via-red-950 to-amber-950 text-amber-50 shadow-[0_0_24px_rgba(251,146,60,0.35)]",
    chipClass: "border-orange-500 bg-white text-red-600",
  },
};

export const ALL_SUITS: SuitCode[] = ["S", "H", "C", "D"];
export const ALL_RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];

export function getDeckRuleSummary(gameType: "MINDI" | "BLACK_THREE", playerCount: number): {
  decks: number;
  cardsPerPlayer: number;
  totalCards: number;
  removedCount: number;
  note: string;
} {
  const decks = playerCount <= 4 ? 1 : 2;
  const raw = decks * 52;
  const cardsPerPlayer = Math.min(16, Math.floor(raw / playerCount));
  const totalCards = cardsPerPlayer * playerCount;
  const removedCount = raw - totalCards;

  if (removedCount === 0) {
    return {
      decks,
      cardsPerPlayer,
      totalCards,
      removedCount,
      note: `${decks} deck${decks > 1 ? "s" : ""} (${totalCards} cards) · ${cardsPerPlayer} cards/player`,
    };
  }
  const extra =
    gameType === "BLACK_THREE"
      ? `${removedCount} small cards removed (3♠ kept, 500 pts)`
      : `${removedCount} small cards removed (all 8 Mindis kept)`;
  return {
    decks,
    cardsPerPlayer,
    totalCards,
    removedCount,
    note: `${decks} decks → ${totalCards} cards (${cardsPerPlayer}/player) · ${extra}`,
  };
}

export function blackThreeCardPoints(code: string): number {
  const c = parseCardCode(code);
  if (c.isBlackThree) return 30;
  if (["A", "K", "Q", "J", "10"].includes(c.rank)) return 10;
  if (c.rank === "5") return 5;
  return 0;
}

export function parseCardCode(code: string): {
  suit: SuitCode;
  rank: string;
  symbol: string;
  isRed: boolean;
  isBlackThree: boolean;
  isMindi: boolean;
} {
  const clean = code.trim().toUpperCase();
  const suit = (clean.charAt(0) as SuitCode) || "S";
  const rank = clean.slice(1);
  const meta = SUIT_META[suit] ?? SUIT_META.S;
  return {
    suit,
    rank,
    symbol: meta.symbol,
    isRed: meta.isRed,
    isBlackThree: suit === "S" && rank === "3",
    isMindi: rank === "10",
  };
}

export function formatGameType(type: string): string {
  return type === "BLACK_THREE" ? "Black Three" : "Mindi";
}

export function formatVariant(variant: string): string {
  switch (variant) {
    case "CUT_TRUMP":
      return "Cut Trump";
    case "HIDE_TRUMP":
      return "Hide Trump";
    case "STANDARD_250":
      return "Classic 250";
    default:
      return variant;
  }
}
