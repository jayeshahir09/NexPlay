"use client";

import { useRef, useState } from "react";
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
  view3d?: boolean;
  tiltDeg?: number;
  disabled?: boolean;
  onSquareClick: (sq: Square) => void;
  onPieceDrop?: (from: Square, to: Square) => void;
  promotionPrompt: {
    color: Color;
    onPick: (piece: "q" | "r" | "b" | "n") => void;
    onCancel: () => void;
  } | null;
}

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];

const LAST_MOVE_TINT: Record<BoardThemeId, { from: string; to: string }> = {
  emerald: { from: "rgba(217, 164, 65, 0.24)", to: "rgba(217, 164, 65, 0.42)" },
  wood: { from: "rgba(229, 184, 92, 0.28)", to: "rgba(229, 184, 92, 0.48)" },
  slate: { from: "rgba(212, 167, 90, 0.22)", to: "rgba(212, 167, 90, 0.40)" },
};

const CABINET_STYLE: Record<
  BoardThemeId,
  { frameBg: string; skirtBg: string; labelColor: string; brass: string }
> = {
  wood: {
    frameBg: "linear-gradient(155deg, #52361e 0%, #2d1c0f 55%, #1c1008 100%)",
    skirtBg: "linear-gradient(180deg, #3a2413 0%, #1f130a 65%, #0f0904 100%)",
    labelColor: "rgba(240, 217, 181, 0.78)",
    brass: "rgba(212, 167, 90, 0.45)",
  },
  emerald: {
    frameBg: "linear-gradient(155deg, #354a3f 0%, #17241e 55%, #0c1410 100%)",
    skirtBg: "linear-gradient(180deg, #213029 0%, #111915 65%, #080c0a 100%)",
    labelColor: "rgba(226, 232, 224, 0.72)",
    brass: "rgba(217, 164, 65, 0.38)",
  },
  slate: {
    frameBg: "linear-gradient(155deg, #36455a 0%, #1a2332 55%, #0e141d 100%)",
    skirtBg: "linear-gradient(180deg, #243040 0%, #121822 65%, #070a0f 100%)",
    labelColor: "rgba(220, 227, 235, 0.72)",
    brass: "rgba(212, 167, 90, 0.34)",
  },
};

const PROMO_OPTIONS: { piece: "q" | "r" | "b" | "n"; label: string }[] = [
  { piece: "q", label: "Queen" },
  { piece: "r", label: "Rook" },
  { piece: "b", label: "Bishop" },
  { piece: "n", label: "Knight" },
];

function squareToPercentCenter(sq: Square, flipped: boolean): { x: number; y: number } {
  const f = FILES.indexOf(sq[0]);
  const r = RANKS.indexOf(sq[1]);
  const col = flipped ? 7 - f : f;
  const row = flipped ? 7 - r : r;
  return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
}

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
  view3d = true,
  tiltDeg = 34,
  disabled = false,
  onSquareClick,
  onPieceDrop,
  promotionPrompt,
}: ChessBoardProps) {
  const theme = BOARD_THEMES[themeId];
  const lastTint = LAST_MOVE_TINT[themeId];
  const cabinet = CABINET_STYLE[themeId];
  const displayCells = flipped ? [...cells].reverse() : cells;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;
  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;

  const activeTilt = view3d ? tiltDeg : 0;
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<{
    from: Square;
    piece: { type: PieceSymbol; color: Color };
    x: number;
    y: number;
    hoverSq: Square | null;
  } | null>(null);

  // Perspective-exact hit testing works seamlessly at ANY 3D tilt angle!
  const resolveSquareFromPoint = (clientX: number, clientY: number): Square | null => {
    if (typeof document === "undefined") return null;
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const sqAttr = (el as HTMLElement).dataset?.square;
      if (sqAttr && sqAttr.length === 2) {
        return sqAttr as Square;
      }
    }
    return null;
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    cell: BoardCell
  ) => {
    if (disabled || !cell.piece || e.button !== 0 || !onPieceDrop) return;
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!moved && dist > 6) {
        moved = true;
        onSquareClick(cell.square);
      }
      if (moved) {
        setDragging({
          from: cell.square,
          piece: cell.piece!,
          x: ev.clientX,
          y: ev.clientY,
          hoverSq: resolveSquareFromPoint(ev.clientX, ev.clientY),
        });
      }
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (moved) {
        const dropSq = resolveSquareFromPoint(ev.clientX, ev.clientY);
        setDragging(null);
        if (dropSq && dropSq !== cell.square) {
          onPieceDrop(cell.square, dropSq);
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const hintFrom = hintMove ? squareToPercentCenter(hintMove.from, flipped) : null;
  const hintTo = hintMove ? squareToPercentCenter(hintMove.to, flipped) : null;

  return (
    <div
      className="relative w-full select-none"
      style={{
        perspective: "1100px",
        perspectiveOrigin: "50% 42%",
        paddingTop: view3d ? "4px" : "0px",
        paddingBottom: view3d ? "20px" : "0px",
        transition: "padding 450ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      {/* Ground table ambient drop shadow beneath the 3D board slab */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[4%] bottom-[6px] h-10 rounded-[50%] bg-black/75 blur-xl transition-opacity duration-500"
        style={{ opacity: view3d ? 0.9 : 0 }}
      />

      {/* 3D Tilted Physical Wooden Board Slab */}
      <div
        className="relative aspect-square w-full rounded-2xl p-[14px] sm:rounded-[20px] sm:p-[22px]"
        style={{
          background: cabinet.frameBg,
          border: `1.5px solid ${cabinet.brass}`,
          transformStyle: "preserve-3d",
          transform: `rotateX(${activeTilt}deg) scale(${view3d ? 0.985 : 1})`,
          transformOrigin: "50% 52%",
          transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
          boxShadow: view3d
            ? "0 30px 55px rgba(0,0,0,0.72), inset 0 1px 0 rgba(255,255,255,0.18)"
            : "0 20px 50px rgba(0,0,0,0.68), inset 0 1px 0 rgba(255,255,255,0.14)",
        }}
      >
        {/* Physical 3D Front Walnut Pedestal Skirt (gives true solid slab thickness!) */}
        <div
          aria-hidden
          className="pointer-events-none absolute right-[1px] left-[1px] top-full h-[20px] rounded-b-xl sm:h-[24px]"
          style={{
            background: cabinet.skirtBg,
            borderBottom: `1.5px solid ${cabinet.brass}`,
            borderLeft: `1px solid ${cabinet.brass}`,
            borderRight: `1px solid ${cabinet.brass}`,
            transformOrigin: "top center",
            transform: "rotateX(-90deg)",
            opacity: view3d ? 1 : 0,
            transition: "opacity 350ms ease",
            boxShadow: "inset 0 2px 0 rgba(212,167,90,0.32), 0 14px 24px rgba(0,0,0,0.6)",
          }}
        >
          {/* Recessed brass inlay stripe across the front slab */}
          <span className="absolute inset-x-4 top-1/2 h-[1px] -translate-y-1/2 bg-[#d4a75a]/35" />
        </div>

        {/* Corner brass pins */}
        {[
          "top-[5px] left-[5px]",
          "top-[5px] right-[5px]",
          "bottom-[5px] left-[5px]",
          "bottom-[5px] right-[5px]",
        ].map((pos) => (
          <span
            key={pos}
            aria-hidden
            className={`pointer-events-none absolute h-[3px] w-[3px] rounded-full bg-[#d4a75a]/60 sm:h-[4px] sm:w-[4px] ${pos}`}
          />
        ))}

        {/* External Rank Gutter (Left Rail) */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-[14px] bottom-[14px] left-0 flex w-[14px] flex-col items-center justify-around font-mono text-[8px] font-bold sm:top-[22px] sm:bottom-[22px] sm:w-[22px] sm:text-[10px]"
          style={{ color: cabinet.labelColor }}
        >
          {displayRanks.map((r) => (
            <span key={r} className="leading-none">{r}</span>
          ))}
        </div>

        {/* External File Gutter (Bottom Rail) */}
        <div
          aria-hidden
          className="pointer-events-none absolute right-[14px] bottom-0 left-[14px] flex h-[14px] items-center justify-around font-mono text-[8px] font-bold uppercase sm:right-[22px] sm:left-[22px] sm:h-[22px] sm:text-[10px]"
          style={{ color: cabinet.labelColor }}
        >
          {displayFiles.map((f) => (
            <span key={f} className="leading-none">{f}</span>
          ))}
        </div>

        {/* Recessed 64-Square Playing Surface */}
        <div
          ref={gridRef}
          className="relative grid h-full w-full grid-cols-8 grid-rows-8 rounded-[6px] shadow-[inset_0_0_0_1px_rgba(212,167,90,0.45),inset_0_4px_12px_rgba(0,0,0,0.4)]"
          style={{ transformStyle: "preserve-3d" }}
        >
          {displayCells.map((cell) => {
            const fileIdx = FILES.indexOf(cell.square[0]);
            const rankIdx = RANKS.indexOf(cell.square[1]);
            const isLight = (fileIdx + rankIdx) % 2 === 0;
            const isSelected = selectedSquare === cell.square;
            const isLastFrom = lastMove?.from === cell.square;
            const isLastTo = lastMove?.to === cell.square;
            const isCheck = checkSquare === cell.square;
            const isLegal = legalTargets.has(cell.square);
            const isCapture = captureTargets.has(cell.square);
            const isDragOrigin = dragging?.from === cell.square;
            const isDragHover = Boolean(
              dragging && dragging.hoverSq === cell.square && (isLegal || isCapture)
            );

            // Counter-rotate pieces so they stand upright in 3D space!
            const pieceTransform = view3d
              ? isSelected
                ? `rotateX(${-activeTilt}deg) translateY(-22%) scale(1.26)`
                : `rotateX(${-activeTilt}deg) translateY(-10%) scale(1.14)`
              : isSelected
              ? "translateY(-4%) scale(1.1)"
              : "none";

            return (
              <button
                key={cell.square}
                type="button"
                data-square={cell.square}
                disabled={disabled && !isSelected}
                onClick={() => onSquareClick(cell.square)}
                onPointerDown={(e) => handlePointerDown(e, cell)}
                aria-label={`${cell.square}${cell.piece ? ` ${cell.piece.color === "w" ? "white" : "black"} ${cell.piece.type}` : ""}`}
                className="touch-manipulation relative flex h-full w-full items-center justify-center focus:outline-none"
                style={{
                  backgroundColor: isLight ? theme.light : theme.dark,
                  backgroundImage: isLight
                    ? "linear-gradient(135deg, rgba(255,255,255,0.18) 0%, rgba(0,0,0,0.03) 100%)"
                    : "linear-gradient(135deg, rgba(255,255,255,0.04) 0%, rgba(0,0,0,0.14) 100%)",
                  transformStyle: "preserve-3d",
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

                {/* Selected Square Glow */}
                {isSelected && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[#d4a75a]/45 ring-[2.5px] ring-inset ring-[#f3d48c]"
                  />
                )}

                {/* Drag Hover Target Halo */}
                {isDragHover && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[#f3d48c]/38 ring-[3px] ring-inset ring-[#f3d48c]"
                  />
                )}

                {/* Check King Crimson Halo */}
                {isCheck && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 animate-pulse"
                    style={{
                      background:
                        "radial-gradient(circle, rgba(220,38,38,0.95) 0%, rgba(153,27,27,0.58) 62%, rgba(153,27,27,0) 100%)",
                    }}
                  />
                )}

                {/* Realistic Flat Table Shadow cast beneath standing 3D piece */}
                {cell.piece && view3d && !isDragOrigin && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute bottom-[10%] left-1/2 h-[26%] w-[64%] -translate-x-1/2 rounded-full bg-[#090604]/50 blur-[2.5px] transition-all duration-200"
                    style={{
                      transform: isSelected
                        ? "translateX(-50%) scale(0.78)"
                        : "translateX(-50%) scale(1)",
                      opacity: isSelected ? 0.35 : 0.62,
                    }}
                  />
                )}

                {/* Upright Counter-Rotated 3D Staunton Piece */}
                {cell.piece && (
                  <span
                    className={`pointer-events-none relative z-10 flex h-full w-full items-center justify-center transition-transform duration-300 ease-out ${
                      isDragOrigin ? "opacity-25 scale-90" : isLastTo && !view3d ? "animate-chess-pop" : ""
                    }`}
                    style={{
                      transformOrigin: "center bottom",
                      transform: pieceTransform,
                    }}
                  >
                    <ChessPieceSvg
                      type={cell.piece.type}
                      color={cell.piece.color}
                      className={`h-[90%] w-[90%] ${
                        isSelected
                          ? "drop-shadow-[0_10px_8px_rgba(0,0,0,0.55)]"
                          : "drop-shadow-[0_4px_3px_rgba(0,0,0,0.45)]"
                      }`}
                    />
                  </span>
                )}

                {/* Legal empty-square beveled dot */}
                {isLegal && !isCapture && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute z-20 h-[28%] w-[28%] rounded-full shadow-inner"
                    style={{
                      background:
                        "radial-gradient(circle at 35% 35%, rgba(255,255,255,0.28), rgba(16,12,8,0.45))",
                    }}
                  />
                )}

                {/* Legal capture ring */}
                {isCapture && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-[5%] z-20 rounded-full border-[3.5px] border-[#14100b]/45 ring-1 ring-[#f3d48c]/75 sm:border-[4.5px]"
                  />
                )}
              </button>
            );
          })}

          {/* Sleek SVG Hint Arrow lying flush on the 3D surface */}
          {hintFrom && hintTo && (
            <svg
              viewBox="0 0 100 100"
              className="pointer-events-none absolute inset-0 z-30 h-full w-full"
              aria-hidden
            >
              <defs>
                <marker
                  id="chess-hint-arrow"
                  markerWidth="4.5"
                  markerHeight="4.5"
                  refX="2.8"
                  refY="2.25"
                  orient="auto"
                >
                  <polygon points="0 0, 4.5 2.25, 0 4.5" fill="#e5b85c" opacity="0.94" />
                </marker>
              </defs>
              <line
                x1={hintFrom.x}
                y1={hintFrom.y}
                x2={hintTo.x}
                y2={hintTo.y}
                stroke="#e5b85c"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.9"
                markerEnd="url(#chess-hint-arrow)"
              />
              <circle cx={hintFrom.x} cy={hintFrom.y} r="2.2" fill="#e5b85c" opacity="0.88" />
            </svg>
          )}
        </div>
      </div>

      {/* Floating dragged piece following cursor/finger */}
      {dragging && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[80] h-14 w-14 -translate-x-1/2 -translate-y-1/2 sm:h-16 sm:w-16"
          style={{ left: dragging.x, top: dragging.y }}
        >
          <ChessPieceSvg
            type={dragging.piece.type}
            color={dragging.piece.color}
            className="h-full w-full drop-shadow-[0_14px_16px_rgba(0,0,0,0.68)]"
          />
        </div>
      )}

      {/* Pawn Promotion Picker Modal (flat, upright above 3D board!) */}
      {promotionPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0907]/75 p-4 backdrop-blur-[3px]"
          onClick={promotionPrompt.onCancel}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex flex-col items-center gap-3 rounded-2xl border border-[#d4a75a]/75 p-4 shadow-2xl"
          >
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#f0d9b5]">
              Promote Pawn
            </p>
            <div className="grid grid-cols-4 gap-2">
              {PROMO_OPTIONS.map(({ piece, label }) => (
                <button
                  key={piece}
                  type="button"
                  onClick={() => promotionPrompt.onPick(piece)}
                  className="touch-manipulation flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-white/[0.1] bg-[#1a1510] p-2 transition active:scale-95 hover:border-[#d4a75a] hover:bg-[#261e16]"
                >
                  <span className="flex h-12 w-12 items-center justify-center sm:h-14 sm:w-14">
                    <ChessPieceSvg type={piece} color={promotionPrompt.color} className="h-full w-full" />
                  </span>
                  <span className="text-[10px] font-bold text-[#f0d9b5]">{label}</span>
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
 * Refined walnut-framed evaluation bar matching the Chess Arena palette.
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
      className="relative flex h-full w-5 shrink-0 flex-col overflow-hidden rounded-lg border border-[#b58863]/40 bg-[#14100d] shadow-inner sm:w-6"
      title={`Engine evaluation: ${label}`}
    >
      <div
        className={`w-full transition-all duration-300 ${
          whiteOnBottom ? "bg-[#1a1510]" : "bg-[#f3ecdb]"
        }`}
        style={{
          height: `${whiteOnBottom ? 100 - whitePct : whitePct}%`,
        }}
      />
      <div
        className={`w-full transition-all duration-300 ${
          whiteOnBottom ? "bg-[#f3ecdb]" : "bg-[#1a1510]"
        }`}
        style={{
          height: `${whiteOnBottom ? whitePct : 100 - whitePct}%`,
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-0 right-0 h-[1px] -translate-y-1/2 bg-[#d4a75a]/65"
      />
      {thinking && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-[#d4a75a]/35 to-transparent animate-pulse"
        />
      )}
      <span
        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 font-mono text-[8px] font-black tabular-nums leading-none sm:text-[9px] ${
          (whiteOnBottom ? whiteAhead : !whiteAhead)
            ? "bottom-1.5 text-[#1c1610]"
            : "top-1.5 text-[#f3ecdb]"
        }`}
      >
        {thinking ? "…" : label}
      </span>
    </div>
  );
}
