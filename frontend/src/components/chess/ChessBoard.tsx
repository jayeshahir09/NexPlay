"use client";

import type { Color, PieceSymbol, Square } from "chess.js";
import { BOARD_THEMES, type BoardThemeId, type EvalScore } from "@/lib/chess/chessTypes";
import { ChessPieceSvg } from "./ChessPieces";

export interface BoardCell {
  square: Square;
  piece: { type: PieceSymbol; color: Color } | null;
}

interface ChessBoardProps {
  cells: BoardCell[]; // 64 squares starting from a8 -> h1
  flipped: boolean;
  selectedSquare: Square | null;
  legalTargets: Set<Square>;
  captureTargets: Set<Square>;
  lastMove: { from: Square; to: Square } | null;
  hintMove?: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  themeId: BoardThemeId;
  disabled?: boolean;
  onSquareClick: (sq: Square) => void;
  promotionPrompt: {
    color: Color;
    onPick: (piece: "q" | "r" | "b" | "n") => void;
    onCancel: () => void;
  } | null;
}

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];

const LAST_MOVE_TINT: Record<BoardThemeId, { from: string; to: string }> = {
  emerald: { from: "rgba(250, 204, 21, 0.24)", to: "rgba(250, 204, 21, 0.42)" },
  wood: { from: "rgba(245, 198, 66, 0.30)", to: "rgba(245, 198, 66, 0.48)" },
  slate: { from: "rgba(56, 189, 248, 0.24)", to: "rgba(56, 189, 248, 0.42)" },
};

const PROMO_OPTIONS: { piece: "q" | "r" | "b" | "n"; label: string }[] = [
  { piece: "q", label: "Queen" },
  { piece: "r", label: "Rook" },
  { piece: "b", label: "Bishop" },
  { piece: "n", label: "Knight" },
];

export function ChessBoard({
  cells,
  flipped,
  selectedSquare,
  legalTargets,
  captureTargets,
  lastMove,
  hintMove = null,
  checkSquare,
  themeId,
  disabled = false,
  onSquareClick,
  promotionPrompt,
}: ChessBoardProps) {
  const theme = BOARD_THEMES[themeId];
  const lastTint = LAST_MOVE_TINT[themeId];
  const displayCells = flipped ? [...cells].reverse() : cells;

  return (
    <div
      className={`relative aspect-square w-full select-none overflow-hidden rounded-xl border-[3px] p-[2px] sm:rounded-2xl sm:border-[4px] sm:p-[3px] ${theme.frame}`}
      style={{
        background:
          themeId === "wood"
            ? "linear-gradient(145deg, #5c3a1e, #2d1b0c)"
            : themeId === "slate"
            ? "linear-gradient(145deg, #334155, #0f172a)"
            : "linear-gradient(145deg, #6b461f, #182b23)",
      }}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[8px] shadow-inner sm:rounded-[11px]">
        {displayCells.map((cell, idx) => {
          const row = Math.floor(idx / 8);
          const col = idx % 8;
          const fileIdx = FILES.indexOf(cell.square[0]);
          const rankIdx = RANKS.indexOf(cell.square[1]);
          const isLight = (fileIdx + rankIdx) % 2 === 0;
          const isSelected = selectedSquare === cell.square;
          const isLastFrom = lastMove?.from === cell.square;
          const isLastTo = lastMove?.to === cell.square;
          const isHintFrom = hintMove?.from === cell.square;
          const isHintTo = hintMove?.to === cell.square;
          const isCheck = checkSquare === cell.square;
          const isLegal = legalTargets.has(cell.square);
          const isCapture = captureTargets.has(cell.square);

          const coordColor = isLight ? theme.lightLabel : theme.darkLabel;

          return (
            <button
              key={cell.square}
              type="button"
              disabled={disabled && !isSelected}
              onClick={() => onSquareClick(cell.square)}
              aria-label={`${cell.square}${cell.piece ? ` ${cell.piece.color === "w" ? "white" : "black"} ${cell.piece.type}` : ""}`}
              className="touch-manipulation relative flex h-full w-full items-center justify-center transition-[filter] duration-100 hover:brightness-[1.04] focus:outline-none"
              style={{
                backgroundColor: isLight ? theme.light : theme.dark,
              }}
            >
              {/* Last Move Tint */}
              {(isLastFrom || isLastTo) && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundColor: isLastTo ? lastTint.to : lastTint.from,
                  }}
                />
              )}

              {/* Hint Move Sky-Blue Highlight */}
              {(isHintFrom || isHintTo) && (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-0 ${
                    isHintTo
                      ? "bg-sky-400/45 ring-[3px] ring-inset ring-sky-300"
                      : "bg-sky-400/25 ring-2 ring-inset ring-sky-300/80"
                  }`}
                />
              )}

              {/* Selected Square Glow */}
              {isSelected && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-amber-400/45 ring-[3px] ring-inset ring-amber-300"
                />
              )}

              {/* Check King Crimson Spotlight */}
              {isCheck && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(239,68,68,0.95) 0%, rgba(185,28,28,0.58) 60%, rgba(185,28,28,0) 100%)",
                  }}
                />
              )}

              {/* Subtle rank coordinate (left edge) */}
              {col === 0 && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-[2px] left-[3px] text-[9px] font-extrabold leading-none sm:text-[10px]"
                  style={{ color: coordColor, opacity: 0.88 }}
                >
                  {cell.square[1]}
                </span>
              )}

              {/* Subtle file coordinate (bottom edge) */}
              {row === 7 && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute right-[3px] bottom-[2px] text-[9px] font-extrabold leading-none sm:text-[10px]"
                  style={{ color: coordColor, opacity: 0.88 }}
                >
                  {cell.square[0]}
                </span>
              )}

              {/* Piece SVG with tactile landing pop animation on lastMove.to */}
              {cell.piece && (
                <span
                  className={`pointer-events-none relative z-10 flex h-full w-full items-center justify-center transition-transform duration-150 ${
                    isSelected
                      ? "scale-[1.1] -translate-y-[3px]"
                      : isLastTo
                      ? "animate-chess-pop"
                      : ""
                  }`}
                >
                  <ChessPieceSvg
                    type={cell.piece.type}
                    color={cell.piece.color}
                    className="h-[88%] w-[88%] drop-shadow-[0_2px_3px_rgba(0,0,0,0.42)]"
                  />
                </span>
              )}

              {/* Legal empty-square dot */}
              {isLegal && !isCapture && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute z-20 h-[28%] w-[28%] rounded-full bg-slate-950/32 ring-1 ring-white/30"
                />
              )}

              {/* Legal capture outer ring */}
              {isCapture && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-[5%] z-20 rounded-full border-[3.5px] border-slate-950/40 ring-1 ring-amber-300/75 sm:border-[5px]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Pawn Promotion Picker Modal */}
      {promotionPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-[3px] sm:absolute sm:inset-0"
          onClick={promotionPrompt.onCancel}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex flex-col items-center gap-3 rounded-2xl border-2 border-amber-400/85 p-4 shadow-2xl"
          >
            <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
              Promote Pawn
            </p>
            <div className="grid grid-cols-4 gap-2">
              {PROMO_OPTIONS.map(({ piece, label }) => (
                <button
                  key={piece}
                  type="button"
                  onClick={() => promotionPrompt.onPick(piece)}
                  className="touch-manipulation flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-emerald-600/60 bg-slate-900/95 p-2 transition active:scale-95 hover:border-amber-400 hover:bg-slate-800"
                >
                  <span className="flex h-12 w-12 items-center justify-center sm:h-14 sm:w-14">
                    <ChessPieceSvg type={piece} color={promotionPrompt.color} className="h-full w-full" />
                  </span>
                  <span className="text-[10px] font-bold text-slate-200">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Live Stockfish evaluation bar with center balance notch & thinking shimmer.
 */
export function ChessEvalBar({
  evalScore,
  flipped,
  thinking,
}: {
  evalScore: EvalScore;
  flipped: boolean;
  thinking?: boolean;
}) {
  let whitePct = 50;
  let label = "0.0";

  if (evalScore.mate !== null) {
    whitePct = evalScore.mate > 0 ? 100 : 0;
    label = `M${Math.abs(evalScore.mate)}`;
  } else if (evalScore.cp !== null) {
    const clamped = Math.max(-1000, Math.min(1000, evalScore.cp));
    whitePct = 50 + 50 * Math.tanh(clamped / 400);
    const pawns = evalScore.cp / 100;
    label = `${pawns > 0 ? "+" : ""}${pawns.toFixed(1)}`;
  }

  const whiteOnBottom = !flipped;
  const whiteAhead = (evalScore.mate !== null && evalScore.mate > 0) || (evalScore.cp ?? 0) >= 0;

  return (
    <div
      className="relative flex h-full w-5 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-700/85 bg-slate-950 shadow-inner sm:w-6"
      title={`Engine evaluation: ${label}`}
    >
      <div
        className={`w-full transition-all duration-300 ${
          whiteOnBottom ? "bg-slate-900" : "bg-[#f4f1e8]"
        }`}
        style={{
          height: `${whiteOnBottom ? 100 - whitePct : whitePct}%`,
        }}
      />
      <div
        className={`w-full transition-all duration-300 ${
          whiteOnBottom ? "bg-[#f4f1e8]" : "bg-slate-900"
        }`}
        style={{
          height: `${whiteOnBottom ? whitePct : 100 - whitePct}%`,
        }}
      />
      {/* 0.0 center balance notch */}
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-0 right-0 h-[1px] -translate-y-1/2 bg-amber-400/55"
      />
      {/* Thinking sheen */}
      {thinking && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-amber-400/35 to-transparent animate-pulse"
        />
      )}
      <span
        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 font-mono text-[8px] font-black tabular-nums leading-none sm:text-[9px] ${
          (whiteOnBottom ? whiteAhead : !whiteAhead)
            ? "bottom-1.5 text-slate-950"
            : "top-1.5 text-white"
        }`}
      >
        {thinking ? "…" : label}
      </span>
    </div>
  );
}
