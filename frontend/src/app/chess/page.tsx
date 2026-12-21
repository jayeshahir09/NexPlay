"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import {
  Bot,
  Crown,
  Flag,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Shuffle,
  Undo2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import {
  ChessBoard,
  ChessEvalBar,
  type BoardCell,
} from "@/components/chess/ChessBoard";
import { ChessPieceSvg } from "@/components/chess/ChessPieces";
import {
  playChessCapture,
  playChessCastle,
  playChessCheck,
  playChessGameOver,
  playChessMove,
  playChessPromote,
} from "@/lib/chess/chessAudio";
import { StockfishEngineClient } from "@/lib/chess/chessEngine";
import {
  BOARD_THEMES,
  CHESS_DIFFICULTIES,
  computeCapturedSummary,
  type BoardThemeId,
  type BotDifficulty,
  type EvalScore,
} from "@/lib/chess/chessTypes";
import { useFullscreen } from "@/lib/useFullscreen";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

type GameMode = "bot" | "local";
type ColorChoice = "w" | "b" | "random";

function buildCells(game: Chess): BoardCell[] {
  const board = game.board();
  const out: BoardCell[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = `${FILES[c]}${RANKS[r]}` as Square;
      const piece = board[r][c];
      out.push({
        square: sq,
        piece: piece ? { type: piece.type, color: piece.color } : null,
      });
    }
  }
  return out;
}

function findCheckSquare(game: Chess): Square | null {
  if (!game.isCheck()) return null;
  const turn = game.turn();
  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === "k" && p.color === turn) {
        return `${FILES[c]}${RANKS[r]}` as Square;
      }
    }
  }
  return null;
}

function getGameStatusInfo(
  game: Chess,
  resignedBy: Color | null,
  playerColor: Color,
  mode: GameMode
): { over: boolean; title: string; subtitle: string; winner: Color | "draw" | null } {
  if (resignedBy) {
    const winner: Color = resignedBy === "w" ? "b" : "w";
    const youWon = mode === "bot" && winner === playerColor;
    return {
      over: true,
      title: mode === "bot" ? (youWon ? "Victory by Resignation" : "You Resigned") : `${winner === "w" ? "White" : "Black"} Wins`,
      subtitle: `${resignedBy === "w" ? "White" : "Black"} resigned the game.`,
      winner,
    };
  }
  if (game.isCheckmate()) {
    const winner: Color = game.turn() === "w" ? "b" : "w";
    const youWon = mode === "bot" && winner === playerColor;
    return {
      over: true,
      title:
        mode === "bot"
          ? youWon
            ? "Checkmate — You Won!"
            : "Checkmate — Bot Wins"
          : `Checkmate — ${winner === "w" ? "White" : "Black"} Wins`,
      subtitle: "Brilliant finish!",
      winner,
    };
  }
  if (game.isStalemate()) {
    return { over: true, title: "Draw — Stalemate", subtitle: "No legal moves left.", winner: "draw" };
  }
  if (game.isThreefoldRepetition()) {
    return { over: true, title: "Draw — Repetition", subtitle: "Position repeated 3 times.", winner: "draw" };
  }
  if (game.isInsufficientMaterial()) {
    return { over: true, title: "Draw — Insufficient Material", subtitle: "Checkmate is impossible.", winner: "draw" };
  }
  if (game.isDraw()) {
    return { over: true, title: "Draw — 50-Move Rule", subtitle: "Game ended in a draw.", winner: "draw" };
  }
  return { over: false, title: "", subtitle: "", winner: null };
}

function CapturedRow({
  pieces,
  color,
  advantage,
}: {
  pieces: PieceSymbol[];
  color: Color;
  advantage: number;
}) {
  return (
    <div className="flex min-h-[18px] flex-wrap items-center gap-[1px]">
      {pieces.map((p, idx) => (
        <span key={`${p}-${idx}`} className="inline-flex h-4 w-4 items-center justify-center sm:h-[18px] sm:w-[18px]">
          <ChessPieceSvg type={p} color={color} className="h-full w-full opacity-95" />
        </span>
      ))}
      {advantage > 0 && (
        <span className="ml-1 rounded bg-slate-800 px-1 py-[1px] font-mono text-[10px] font-bold leading-none text-amber-300">
          +{advantage}
        </span>
      )}
    </div>
  );
}

export default function ChessPage() {
  const { user } = useAuth();
  const fullscreen = useFullscreen();

  const gameRef = useRef<Chess>(new Chess());
  const engineRef = useRef<StockfishEngineClient | null>(null);
  const moveListEndRef = useRef<HTMLDivElement | null>(null);
  const gameOverPlayedRef = useRef(false);
  const requestIdRef = useRef(0);

  const [fen, setFen] = useState(START_FEN);
  const [mode, setMode] = useState<GameMode>("bot");
  const [difficulty, setDifficulty] = useState<BotDifficulty>("unbeatable");
  const [colorChoice, setColorChoice] = useState<ColorChoice>("w");
  const [playerColor, setPlayerColor] = useState<Color>("w");
  const [flipped, setFlipped] = useState(false);
  const [themeId, setThemeId] = useState<BoardThemeId>("emerald");
  const [muted, setMuted] = useState(false);
  const [showMovesMobile, setShowMovesMobile] = useState(false);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [resignedBy, setResignedBy] = useState<Color | null>(null);
  const [evalScore, setEvalScore] = useState<EvalScore>({ cp: 20, mate: null });
  const [engineThinking, setEngineThinking] = useState(false);
  const [engineName, setEngineName] = useState("Stockfish 19");
  const [promotionPending, setPromotionPending] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);
  const [moveHistorySan, setMoveHistorySan] = useState<string[]>([]);

  const difficultyConfig = useMemo(
    () => CHESS_DIFFICULTIES.find((d) => d.id === difficulty) ?? CHESS_DIFFICULTIES[4],
    [difficulty]
  );

  // Initialize & terminate Stockfish worker cleanly
  useEffect(() => {
    const client = new StockfishEngineClient();
    engineRef.current = client;
    client.init().then((ok) => {
      if (!ok) setEngineName("Built-in AI");
    });
    return () => {
      client.terminate();
      engineRef.current = null;
    };
  }, []);

  // Derive board view from current game state
  const gameView = useMemo(() => {
    const g = new Chess(fen);
    return {
      cells: buildCells(g),
      turn: g.turn(),
      inCheck: g.isCheck(),
      checkSquare: findCheckSquare(g),
      captured: computeCapturedSummary(g),
      status: getGameStatusInfo(g, resignedBy, playerColor, mode),
    };
  }, [fen, resignedBy, playerColor, mode]);

  // Compute legal targets for the currently selected square
  const { legalTargets, captureTargets } = useMemo(() => {
    const emptySet = new Set<Square>();
    const capSet = new Set<Square>();
    if (!selectedSquare) return { legalTargets: emptySet, captureTargets: capSet };
    const g = new Chess(fen);
    const moves = g.moves({ square: selectedSquare, verbose: true });
    for (const m of moves) {
      if (m.captured) {
        capSet.add(m.to as Square);
      } else {
        emptySet.add(m.to as Square);
      }
    }
    return { legalTargets: emptySet, captureTargets: capSet };
  }, [fen, selectedSquare]);

  // Play sound for a completed move
  const playMoveSound = useCallback(
    (move: Move, afterGame: Chess) => {
      if (afterGame.isCheckmate()) {
        const winner = afterGame.turn() === "w" ? "b" : "w";
        playChessGameOver(muted, mode === "local" || winner === playerColor);
        return;
      }
      if (afterGame.isCheck()) {
        playChessCheck(muted);
      } else if (move.promotion) {
        playChessPromote(muted);
      } else if (move.flags.includes("k") || move.flags.includes("q")) {
        playChessCastle(muted);
      } else if (move.captured) {
        playChessCapture(muted);
      } else {
        playChessMove(muted);
      }
    },
    [muted, mode, playerColor]
  );

  // Scroll move list to newest move
  useEffect(() => {
    moveListEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [moveHistorySan.length]);

  // Play resignation/draw audio once
  useEffect(() => {
    if (gameView.status.over && !gameOverPlayedRef.current) {
      gameOverPlayedRef.current = true;
      if (resignedBy) {
        const winner = resignedBy === "w" ? "b" : "w";
        playChessGameOver(muted, mode === "local" || winner === playerColor);
      }
    }
  }, [gameView.status.over, resignedBy, muted, mode, playerColor]);

  // Commit a move onto gameRef
  const applyMove = useCallback(
    (from: Square, to: Square, promotion?: "q" | "r" | "b" | "n"): Move | null => {
      const g = gameRef.current;
      try {
        const move = g.move({ from, to, promotion });
        if (!move) return null;
        setLastMove({ from: move.from as Square, to: move.to as Square });
        setFen(g.fen());
        setMoveHistorySan(g.history());
        setSelectedSquare(null);
        setPromotionPending(null);
        playMoveSound(move, g);
        return move;
      } catch {
        return null;
      }
    },
    [playMoveSound]
  );

  // Trigger Stockfish bot automatically whenever it's the bot's turn
  useEffect(() => {
    if (mode !== "bot") return;
    if (gameView.status.over) return;
    if (gameView.turn === playerColor) return;

    const myReqId = ++requestIdRef.current;
    const currentFen = fen;
    let active = true;

    const timer = window.setTimeout(async () => {
      if (!active || requestIdRef.current !== myReqId) return;
      setEngineThinking(true);
      const client = engineRef.current;
      if (!client) {
        setEngineThinking(false);
        return;
      }
      const res = await client.findBestMove(currentFen, difficultyConfig, (ev) => {
        if (active && requestIdRef.current === myReqId) {
          setEvalScore(ev);
        }
      });
      if (!active || requestIdRef.current !== myReqId) return;
      setEngineName(res.engineName);
      setEngineThinking(false);

      if (res.bestMoveUci && res.bestMoveUci.length >= 4) {
        const from = res.bestMoveUci.slice(0, 2) as Square;
        const to = res.bestMoveUci.slice(2, 4) as Square;
        const promo = res.bestMoveUci.slice(4, 5) as "q" | "r" | "b" | "n" | undefined;
        applyMove(from, to, promo || undefined);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [fen, mode, playerColor, gameView.turn, gameView.status.over, difficultyConfig, applyMove]);

  const startNewGame = useCallback(
    (overrideChoice?: ColorChoice, overrideMode?: GameMode) => {
      requestIdRef.current++;
      engineRef.current?.stopSearch();
      setEngineThinking(false);

      const nextMode = overrideMode ?? mode;
      const nextChoice = overrideChoice ?? colorChoice;
      const assigned: Color =
        nextMode === "local"
          ? "w"
          : nextChoice === "random"
          ? Math.random() < 0.5
            ? "w"
            : "b"
          : nextChoice;

      gameRef.current = new Chess();
      gameOverPlayedRef.current = false;
      setPlayerColor(assigned);
      setFlipped(nextMode === "bot" && assigned === "b");
      setFen(gameRef.current.fen());
      setMoveHistorySan([]);
      setSelectedSquare(null);
      setLastMove(null);
      setResignedBy(null);
      setPromotionPending(null);
      setEvalScore({ cp: 20, mate: null });
    },
    [mode, colorChoice]
  );

  const handleUndo = useCallback(() => {
    if (engineThinking) {
      requestIdRef.current++;
      engineRef.current?.stopSearch();
      setEngineThinking(false);
    }
    const g = gameRef.current;
    if (g.history().length === 0) return;
    if (mode === "bot") {
      // Undo both bot reply and player's last move so it's the player's turn again
      if (g.turn() === playerColor && g.history().length >= 2) {
        g.undo();
        g.undo();
      } else {
        g.undo();
      }
    } else {
      g.undo();
    }
    gameOverPlayedRef.current = false;
    setResignedBy(null);
    setSelectedSquare(null);
    setPromotionPending(null);
    const hist = g.history({ verbose: true });
    const prevLast = hist[hist.length - 1];
    setLastMove(prevLast ? { from: prevLast.from as Square, to: prevLast.to as Square } : null);
    setMoveHistorySan(g.history());
    setFen(g.fen());
  }, [engineThinking, mode, playerColor]);

  const handleSquareClick = useCallback(
    (sq: Square) => {
      if (gameView.status.over || promotionPending) return;
      if (mode === "bot" && gameView.turn !== playerColor) return;

      const g = gameRef.current;
      const piece = g.get(sq);

      // Clicking own piece selects (or switches selection)
      if (piece && piece.color === g.turn()) {
        setSelectedSquare((prev) => (prev === sq ? null : sq));
        return;
      }

      if (!selectedSquare) return;

      const legalMoves = g.moves({ square: selectedSquare, verbose: true });
      const matching = legalMoves.filter((m) => m.to === sq);
      if (matching.length === 0) {
        setSelectedSquare(null);
        return;
      }

      // Check if move is a pawn promotion
      if (matching.some((m) => m.promotion)) {
        setPromotionPending({ from: selectedSquare, to: sq, color: g.turn() });
        return;
      }

      applyMove(selectedSquare, sq);
    },
    [gameView.status.over, gameView.turn, promotionPending, mode, playerColor, selectedSquare, applyMove]
  );

  // Pair move history into ["1.", white, black]
  const movePairs = useMemo(() => {
    const pairs: { num: number; white: string; black?: string }[] = [];
    for (let i = 0; i < moveHistorySan.length; i += 2) {
      pairs.push({
        num: i / 2 + 1,
        white: moveHistorySan[i],
        black: moveHistorySan[i + 1],
      });
    }
    return pairs;
  }, [moveHistorySan]);

  const topColor: Color = flipped ? "w" : "b";
  const bottomColor: Color = flipped ? "b" : "w";

  const topIsBot = mode === "bot" && topColor !== playerColor;
  const bottomIsBot = mode === "bot" && bottomColor !== playerColor;

  const whiteAdvantage = Math.max(0, gameView.captured.materialDiff);
  const blackAdvantage = Math.max(0, -gameView.captured.materialDiff);

  const renderPlayerStrip = (sideColor: Color, isBot: boolean) => {
    const isTurn = !gameView.status.over && gameView.turn === sideColor;
    const isThinkingHere = isBot && engineThinking && isTurn;
    const captured =
      sideColor === "w" ? gameView.captured.whiteCaptured : gameView.captured.blackCaptured;
    const capturedColor: Color = sideColor === "w" ? "b" : "w";
    const adv = sideColor === "w" ? whiteAdvantage : blackAdvantage;

    const displayName = isBot
      ? `${difficultyConfig.label} Bot`
      : mode === "local"
      ? sideColor === "w"
        ? "White Player"
        : "Black Player"
      : user?.displayName ?? "You";

    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 backdrop-blur transition ${
          isTurn
            ? "border-amber-400/90 bg-amber-950/45 shadow-[0_0_16px_rgba(251,191,36,0.2)]"
            : "border-emerald-800/60 bg-slate-950/80"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-black ${
              sideColor === "w"
                ? "border-slate-300 bg-[#f6f3eb] text-slate-950"
                : "border-slate-600 bg-slate-900 text-white"
            }`}
          >
            {isBot ? (
              <Bot className={`h-4 w-4 ${difficulty === "unbeatable" ? "text-rose-500" : "text-amber-500"}`} />
            ) : (
              displayName.charAt(0).toUpperCase()
            )}
            {isTurn && (
              <span
                className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-slate-950 animate-pulse"
                aria-hidden
              />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs font-bold text-white sm:text-sm">
                {displayName}
              </span>
              {isBot && (
                <span className={`rounded-md border px-1.5 py-[1px] font-mono text-[9px] font-black ${difficultyConfig.badgeClass}`}>
                  {difficultyConfig.elo}
                </span>
              )}
              {isThinkingHere && (
                <span className="rounded bg-amber-400/20 px-1.5 py-[1px] text-[9px] font-bold text-amber-300 animate-pulse">
                  Thinking…
                </span>
              )}
            </div>
            <CapturedRow pieces={captured} color={capturedColor} advantage={adv} />
          </div>
        </div>

        <span className="shrink-0 rounded-md bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
          {sideColor === "w" ? "WHITE" : "BLACK"}
        </span>
      </div>
    );
  };

  return (
    <main
      className={`mx-auto flex max-w-6xl flex-col gap-3 px-2.5 py-3 sm:px-4 sm:py-5 ${
        fullscreen.isFullscreen
          ? "fixed inset-0 z-40 h-[100dvh] max-w-none overflow-y-auto bg-[radial-gradient(circle_at_top,#064e3b_0%,#022c22_40%,#090d16_100%)]"
          : ""
      }`}
    >
      {/* Compact Header Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-800/60 px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow">
            <Crown className="h-4 w-4 fill-current" />
          </span>
          <div>
            <h1 className="flex items-center gap-2 text-sm font-extrabold text-white sm:text-base">
              Chess Arena
              <span className="rounded-full border border-rose-500/50 bg-rose-950/70 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-rose-200">
                {engineName}
              </span>
            </h1>
            <p className="text-[10px] text-slate-400 sm:text-xs">
              {mode === "bot"
                ? `Playing vs ${difficultyConfig.label} (${difficultyConfig.elo} Elo) — ${difficultyConfig.description}`
                : "Pass & Play — 2 players on one device"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            title={muted ? "Unmute sound" : "Mute sound"}
            className="touch-manipulation flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            title="Flip board"
            className="touch-manipulation flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-sky-300 hover:border-sky-400"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowMovesMobile((v) => !v)}
            title="Move history"
            className="touch-manipulation flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-amber-300 hover:border-amber-400 lg:hidden"
          >
            <ScrollText className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={fullscreen.toggleFullscreen}
            title={fullscreen.isFullscreen ? "Exit Full Screen" : "Full Screen"}
            className="touch-manipulation flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-emerald-500/50 bg-slate-900 text-emerald-300 hover:border-emerald-400"
          >
            {fullscreen.isFullscreen ? <Minimize2 className="h-4 w-4 text-amber-300" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Arena Grid: Board + Controls Sidebar */}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5">
        {/* Left: Player Strip + Eval Bar + Chess Board + Self Strip */}
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-2">
          {renderPlayerStrip(topColor, topIsBot)}

          {/* Check / Status Micro-Alert */}
          {gameView.inCheck && !gameView.status.over && (
            <div className="flex justify-center">
              <span className="rounded-full border border-rose-500/80 bg-rose-950/90 px-3 py-0.5 text-[11px] font-black uppercase tracking-widest text-rose-200 animate-pulse">
                Check!
              </span>
            </div>
          )}

          <div className="flex items-stretch gap-1.5 sm:gap-2.5">
            <div className="shrink-0">
              <ChessEvalBar
                evalScore={evalScore}
                flipped={flipped}
                thinking={engineThinking}
              />
            </div>

            <div className="relative flex-1">
              <ChessBoard
                cells={gameView.cells}
                flipped={flipped}
                selectedSquare={selectedSquare}
                legalTargets={legalTargets}
                captureTargets={captureTargets}
                lastMove={lastMove}
                checkSquare={gameView.checkSquare}
                themeId={themeId}
                disabled={gameView.status.over || (mode === "bot" && gameView.turn !== playerColor)}
                onSquareClick={handleSquareClick}
                promotionPrompt={
                  promotionPending
                    ? {
                        color: promotionPending.color,
                        onPick: (p) =>
                          applyMove(promotionPending.from, promotionPending.to, p),
                        onCancel: () => setPromotionPending(null),
                      }
                    : null
                }
              />

              {/* Crisp Game Over Overlay */}
              {gameView.status.over && (
                <div className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-slate-950/75 p-4 backdrop-blur-[3px] sm:rounded-2xl">
                  <div className="glass-panel w-full max-w-xs rounded-2xl border-2 border-amber-400/80 p-5 text-center shadow-2xl">
                    <Crown className="mx-auto h-9 w-9 text-amber-400" />
                    <h2 className="mt-2 text-xl font-black text-white">
                      {gameView.status.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-300">
                      {gameView.status.subtitle}
                    </p>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => startNewGame()}
                        className="touch-manipulation flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Rematch
                      </button>
                      {mode === "bot" && (
                        <button
                          type="button"
                          onClick={() => {
                            const next: ColorChoice = playerColor === "w" ? "b" : "w";
                            setColorChoice(next);
                            startNewGame(next);
                          }}
                          className="touch-manipulation flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-emerald-500/60 bg-emerald-950/70 py-2.5 text-xs font-bold text-emerald-100 hover:bg-emerald-900"
                        >
                          Switch Side
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {renderPlayerStrip(bottomColor, bottomIsBot)}

          {/* Quick Action Strip under board */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={moveHistorySan.length === 0}
              onClick={handleUndo}
              className="touch-manipulation flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 py-2 text-xs font-bold text-slate-200 transition active:scale-95 hover:border-amber-400 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              disabled={gameView.status.over || moveHistorySan.length === 0}
              onClick={() => setResignedBy(mode === "bot" ? playerColor : gameView.turn)}
              className="touch-manipulation flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-700/60 bg-rose-950/50 py-2 text-xs font-bold text-rose-200 transition active:scale-95 hover:bg-rose-900/60 disabled:opacity-40"
            >
              <Flag className="h-3.5 w-3.5" />
              Resign
            </button>
            <button
              type="button"
              onClick={() => startNewGame()}
              className="touch-manipulation flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2 text-xs font-black text-slate-950 transition active:scale-95 hover:bg-amber-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Game
            </button>
          </div>
        </div>

        {/* Right: Difficulty, Mode, Theme & Move History Sidebar */}
        <aside className="flex flex-col gap-3">
          {/* Setup Card */}
          <div className="glass-panel space-y-3 rounded-2xl border border-slate-800/90 border-t-2 border-t-amber-400/70 p-3.5 sm:p-4">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/90 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("bot");
                  startNewGame(colorChoice, "bot");
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  mode === "bot"
                    ? "bg-amber-400 text-slate-950 shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                vs Bot
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("local");
                  startNewGame("w", "local");
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  mode === "local"
                    ? "bg-emerald-500 text-slate-950 shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                2P Local
              </button>
            </div>

            {mode === "bot" && (
              <>
                {/* Difficulty Picker */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Bot Strength
                  </p>
                  <div className="space-y-1.5">
                    {CHESS_DIFFICULTIES.map((cfg) => {
                      const active = difficulty === cfg.id;
                      return (
                        <button
                          key={cfg.id}
                          type="button"
                          onClick={() => {
                            setDifficulty(cfg.id);
                          }}
                          className={`touch-manipulation flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left transition active:scale-[0.99] ${
                            active
                              ? cfg.id === "unbeatable"
                                ? "border-rose-400 bg-rose-950/60 shadow-[0_0_16px_rgba(244,63,94,0.28)]"
                                : "border-amber-400 bg-amber-400/15"
                              : "border-slate-800 bg-slate-900/70 hover:border-slate-600"
                          }`}
                        >
                          <div>
                            <p className="text-xs font-extrabold text-white">
                              {cfg.label}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {cfg.description}
                            </p>
                          </div>
                          <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-black ${cfg.badgeClass}`}>
                            {cfg.elo}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Color Picker */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Play As
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: "w", label: "White" },
                      { id: "random", label: "Random" },
                      { id: "b", label: "Black" },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setColorChoice(opt.id);
                          startNewGame(opt.id, "bot");
                        }}
                        className={`touch-manipulation flex cursor-pointer items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-bold transition ${
                          colorChoice === opt.id
                            ? "border-amber-400 bg-amber-400/20 text-amber-200"
                            : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                        }`}
                      >
                        {opt.id === "random" && <Shuffle className="h-3 w-3" />}
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Board Theme */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Board Theme
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                  const t = BOARD_THEMES[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setThemeId(id)}
                      className={`touch-manipulation flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-bold transition ${
                        themeId === id
                          ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                          : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-sm border border-white/25"
                        style={{ backgroundColor: t.dark }}
                      />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Move History (always visible on desktop, toggleable drawer on mobile) */}
          <div
            className={`glass-panel rounded-2xl border border-slate-800/90 border-t-2 border-t-emerald-400/70 p-3.5 ${
              showMovesMobile ? "block" : "hidden lg:block"
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                <ScrollText className="h-3.5 w-3.5" />
                Moves ({moveHistorySan.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowMovesMobile(false)}
                className="text-[10px] text-slate-400 hover:text-white lg:hidden"
              >
                Hide
              </button>
            </div>
            <div className="max-h-52 overflow-y-auto pr-1 text-xs">
              {movePairs.length === 0 ? (
                <p className="py-4 text-center text-slate-500">
                  Make your first move!
                </p>
              ) : (
                <div className="space-y-1">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-[28px_1fr_1fr] items-center rounded-md px-1.5 py-0.5 odd:bg-slate-900/50"
                    >
                      <span className="font-mono text-[11px] text-slate-500">
                        {pair.num}.
                      </span>
                      <span className="font-mono font-semibold text-white">
                        {pair.white}
                      </span>
                      <span className="font-mono font-semibold text-amber-200">
                        {pair.black ?? ""}
                      </span>
                    </div>
                  ))}
                  <div ref={moveListEndRef} />
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
