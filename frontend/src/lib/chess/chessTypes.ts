import type { PieceSymbol, Color, Chess } from "chess.js";

export type BotDifficulty =
  | "beginner"
  | "casual"
  | "hard"
  | "master"
  | "unbeatable";

export type BoardThemeId = "emerald" | "wood" | "slate";

export interface DifficultyConfig {
  id: BotDifficulty;
  label: string;
  elo: string;
  description: string;
  skillLevel: number;
  depth: number;
  movetimeMs: number;
  badgeClass: string;
  fallbackDepth: number;
}

export const CHESS_DIFFICULTIES: DifficultyConfig[] = [
  {
    id: "beginner",
    label: "Easy",
    elo: "~650",
    description: "Relaxed & forgiving",
    skillLevel: 1,
    depth: 2,
    movetimeMs: 120,
    badgeClass: "border-emerald-500/40 bg-emerald-950/60 text-emerald-300",
    fallbackDepth: 1,
  },
  {
    id: "casual",
    label: "Medium",
    elo: "~1250",
    description: "Solid club play",
    skillLevel: 6,
    depth: 6,
    movetimeMs: 260,
    badgeClass: "border-sky-500/40 bg-sky-950/60 text-sky-300",
    fallbackDepth: 2,
  },
  {
    id: "hard",
    label: "Hard",
    elo: "~2000",
    description: "Sharp tactician",
    skillLevel: 14,
    depth: 11,
    movetimeMs: 500,
    badgeClass: "border-amber-500/40 bg-amber-950/60 text-amber-300",
    fallbackDepth: 3,
  },
  {
    id: "master",
    label: "Master",
    elo: "~2650",
    description: "Grandmaster traps",
    skillLevel: 18,
    depth: 15,
    movetimeMs: 950,
    badgeClass: "border-orange-500/50 bg-orange-950/60 text-orange-300",
    fallbackDepth: 3,
  },
  {
    id: "unbeatable",
    label: "Unbeatable",
    elo: "3300+",
    description: "Stockfish 19 · Full Power",
    skillLevel: 20,
    depth: 18,
    movetimeMs: 1800,
    badgeClass: "border-rose-500/70 bg-rose-950/75 text-rose-200 ring-1 ring-rose-400/50",
    fallbackDepth: 4,
  },
];

export const BOARD_THEMES: Record<
  BoardThemeId,
  { label: string; light: string; dark: string; lightLabel: string; darkLabel: string; frame: string }
> = {
  emerald: {
    label: "Arena",
    light: "#eaf0e6",
    dark: "#2d7057",
    lightLabel: "#2d7057",
    darkLabel: "#eaf0e6",
    frame: "border-amber-700/80 shadow-[0_18px_50px_rgba(0,0,0,0.65),0_0_0_4px_rgba(24,18,10,0.95)]",
  },
  wood: {
    label: "Walnut",
    light: "#f0d9b5",
    dark: "#b58863",
    lightLabel: "#8b6240",
    darkLabel: "#f0d9b5",
    frame: "border-amber-800/90 shadow-[0_18px_50px_rgba(0,0,0,0.65),0_0_0_4px_rgba(32,20,10,0.95)]",
  },
  slate: {
    label: "Slate",
    light: "#dce3eb",
    dark: "#4b647d",
    lightLabel: "#4b647d",
    darkLabel: "#dce3eb",
    frame: "border-slate-600/90 shadow-[0_18px_50px_rgba(0,0,0,0.65),0_0_0_4px_rgba(12,18,28,0.95)]",
  },
};

export interface EvalScore {
  /** Centipawns from White's perspective (positive = White better) */
  cp: number | null;
  /** Forced mate in N moves from White's perspective (positive = White mates) */
  mate: number | null;
}

export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const START_COUNTS: Record<Exclude<PieceSymbol, "k">, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

export interface CapturedSummary {
  whiteCaptured: PieceSymbol[]; // Black pieces captured by White
  blackCaptured: PieceSymbol[]; // White pieces captured by Black
  materialDiff: number; // Positive = White ahead
}

export function computeCapturedSummary(game: Chess): CapturedSummary {
  const counts: Record<Color, Record<Exclude<PieceSymbol, "k">, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  for (const row of game.board()) {
    for (const sq of row) {
      if (sq && sq.type !== "k") {
        counts[sq.color][sq.type]++;
      }
    }
  }

  const order: Exclude<PieceSymbol, "k">[] = ["q", "r", "b", "n", "p"];
  const whiteCaptured: PieceSymbol[] = [];
  const blackCaptured: PieceSymbol[] = [];
  let whiteMat = 0;
  let blackMat = 0;

  for (const p of order) {
    whiteMat += counts.w[p] * PIECE_VALUES[p];
    blackMat += counts.b[p] * PIECE_VALUES[p];
    const lostBlack = Math.max(0, START_COUNTS[p] - counts.b[p]);
    const lostWhite = Math.max(0, START_COUNTS[p] - counts.w[p]);
    for (let i = 0; i < lostBlack; i++) whiteCaptured.push(p);
    for (let i = 0; i < lostWhite; i++) blackCaptured.push(p);
  }

  return {
    whiteCaptured,
    blackCaptured,
    materialDiff: whiteMat - blackMat,
  };
}
