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

export function ChessBoard({
  cells,
  flipped,
  selectedSquare,
  legalTargets,
  captureTargets,
  lastMove,
  checkSquare,
  themeId,
  disabled = false,
  onSquareClick,
  promotionPrompt,
}: ChessBoardProps) {
  const theme = BOARD_THEMES[themeId];
  const displayCells = flipped ? [...cells].reverse() : cells;

  return (
    <div
      className={`relative aspect-square w-full select-none overflow-hidden rounded-xl border-[3px] sm:rounded-2xl sm:border-4 ${theme.frame}`}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayCells.map((cell, idx) => {
          const row = Math.floor(idx / 8);
          const col = idx % 8;
          const fileIdx = FILES.indexOf(cell.square[0]);
          const rankIdx = RANKS.indexOf(cell.square[1]);
          const isLight = (fileIdx + rankIdx) % 2 === 0;
          const isSelected = selectedSquare === cell.square;
          const isLastFrom = lastMove?.from === cell.square;
          const isLastTo = lastMove?.to === cell.square;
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
              className="touch-manipulation relative flex h-full w-full items-center justify-center focus:outline-none"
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
                    backgroundColor: isLastTo
                      ? "rgba(251, 191, 36, 0.38)"
                      : "rgba(251, 191, 36, 0.24)",
                  }}
                />
              )}

              {/* Selected Square Glow */}
              {isSelected && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-amber-400/45 ring-2 ring-inset ring-amber-300"
                />
              )}

              {/* Check King Crimson Spotlight */}
              {isCheck && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(239,68,68,0.92) 0%, rgba(185,28,28,0.55) 62%, rgba(185,28,28,0) 100%)",
                  }}
                />
              )}

              {/* Rank coordinate (left edge) */}
              {col === 0 && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-[2px] left-[3px] text-[9px] font-bold leading-none sm:text-[10px]"
                  style={{ color: coordColor, opacity: 0.9 }}
                >
                  {cell.square[1]}
                </span>
              )}

              {/* File coordinate (bottom edge) */}
              {row === 7 && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute right-[3px] bottom-[2px] text-[9px] font-bold leading-none sm:text-[10px]"
                  style={{ color: coordColor, opacity: 0.9 }}
                >
                  {cell.square[0]}
                </span>
              )}

              {/* Piece SVG */}
              {cell.piece && (
                <span
                  className={`pointer-events-none relative z-10 flex h-full w-full items-center justify-center transition-transform duration-150 ${
                    isSelected ? "scale-[1.08] -translate-y-[2px]" : ""
                  }`}
                >
                  <ChessPieceSvg
                    type={cell.piece.type}
                    color={cell.piece.color}
                    className="h-[88%] w-[88%] drop-shadow-[0_2px_3px_rgba(0,0,0,0.38)]"
                  />
                </span>
              )}

              {/* Legal empty-square dot */}
              {isLegal && !isCapture && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute z-20 h-[28%] w-[28%] rounded-full bg-slate-950/32 ring-1 ring-white/25"
                />
              )}

              {/* Legal capture outer ring */}
              {isCapture && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-[6%] z-20 rounded-full border-[3.5px] border-slate-950/38 ring-1 ring-amber-300/60 sm:border-[5px]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Pawn Promotion Picker Modal */}
      {promotionPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-[2px] sm:absolute sm:inset-0"
          onClick={promotionPrompt.onCancel}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-3 rounded-2xl border-2 border-amber-400/80 bg-slate-950/95 p-4 shadow-2xl"
          >
            <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
              Promote Pawn
            </p>
            <div className="flex gap-2">
              {(["q", "r", "b", "n"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => promotionPrompt.onPick(p)}
                  className="touch-manipulation flex h-16 w-16 cursor-pointer items-center justify-center rounded-xl border border-emerald-600/60 bg-slate-900 p-1.5 transition active:scale-95 hover:border-amber-400 hover:bg-slate-800"
                >
                  <ChessPieceSvg type={p} color={promotionPrompt.color} className="h-full w-full" />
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
 * Live Stockfish evaluation bar (White advantage bottom/up, Black advantage top/down).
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
    // Smooth logistic curve mapping centipawns to bar height
    const clamped = Math.max(-1000, Math.min(1000, evalScore.cp));
    whitePct = 50 + 50 * Math.tanh(clamped / 400);
    const pawns = evalScore.cp / 100;
    label = `${pawns > 0 ? "+" : ""}${pawns.toFixed(1)}`;
  }

  const whiteOnBottom = !flipped;
  const whiteAhead = (evalScore.mate !== null && evalScore.mate > 0) || (evalScore.cp ?? 0) >= 0;

  return (
    <div
      className="relative flex h-full w-4 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950 shadow-inner sm:w-5"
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
      <span
        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 font-mono text-[7px] font-black leading-none sm:text-[8px] ${
          (whiteOnBottom ? whiteAhead : !whiteAhead)
            ? "bottom-1 text-slate-950"
            : "top-1 text-white"
        }`}
      >
        {thinking ? "…" : label}
      </span>
    </div>
  );
}
