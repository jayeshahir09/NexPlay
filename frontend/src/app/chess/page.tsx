"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import {
  Bot,
  Crown,
  Flag,
  Lightbulb,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Settings2,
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
const RECORD_KEY = "ca_chess_record_v1";

type GameMode = "bot" | "local";
type ColorChoice = "w" | "b" | "random";
type SideTab = "settings" | "moves";

interface SessionRecord {
  wins: number;
  draws: number;
  losses: number;
}

function loadRecord(): SessionRecord {
  if (typeof window === "undefined") return { wins: 0, draws: 0, losses: 0 };
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return { wins: 0, draws: 0, losses: 0 };
    const p = JSON.parse(raw) as Partial<SessionRecord>;
    return {
      wins: Number(p.wins) || 0,
      draws: Number(p.draws) || 0,
      losses: Number(p.losses) || 0,
    };
  } catch {
    return { wins: 0, draws: 0, losses: 0 };
  }
}

function saveRecord(rec: SessionRecord) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage errors
  }
}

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
      title:
        mode === "bot"
          ? youWon
            ? "Victory by Resignation"
            : "You Resigned"
          : `${winner === "w" ? "White" : "Black"} Wins`,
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
      subtitle: "Game over by checkmate.",
      winner,
    };
  }
  if (game.isStalemate()) {
    return { over: true, title: "Draw — Stalemate", subtitle: "No legal moves remaining.", winner: "draw" };
  }
  if (game.isThreefoldRepetition()) {
    return { over: true, title: "Draw — Repetition", subtitle: "Position repeated 3 times.", winner: "draw" };
  }
  if (game.isInsufficientMaterial()) {
    return { over: true, title: "Draw — Insufficient Material", subtitle: "Checkmate is not possible.", winner: "draw" };
  }
  if (game.isDraw()) {
    return { over: true, title: "Draw — 50-Move Rule", subtitle: "50 moves without capture or pawn push.", winner: "draw" };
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
  if (pieces.length === 0 && advantage <= 0) {
    return <div className="min-h-[16px]" />;
  }
  return (
    <div className="flex min-h-[16px] flex-wrap items-center gap-[1px]">
      {pieces.map((p, idx) => (
        <span key={`${p}-${idx}`} className="inline-flex h-3.5 w-3.5 items-center justify-center sm:h-4 sm:w-4">
          <ChessPieceSvg type={p} color={color} className="h-full w-full opacity-95" />
        </span>
      ))}
      {advantage > 0 && (
        <span className="ml-1 rounded bg-slate-800/90 px-1 py-[1px] font-mono text-[9px] font-black tabular-nums leading-none text-amber-300">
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
  const tickerEndRef = useRef<HTMLSpanElement | null>(null);
  const resultRecordedRef = useRef(false);
  const requestIdRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const [fen, setFen] = useState(START_FEN);
  const [mode, setMode] = useState<GameMode>("bot");
  const [difficulty, setDifficulty] = useState<BotDifficulty>("unbeatable");
  const [colorChoice, setColorChoice] = useState<ColorChoice>("w");
  const [playerColor, setPlayerColor] = useState<Color>("w");
  const [flipped, setFlipped] = useState(false);
  const [themeId, setThemeId] = useState<BoardThemeId>("wood");
  const [view3d, setView3d] = useState(false);
  const [tiltDeg, setTiltDeg] = useState(32);
  const [muted, setMuted] = useState(false);
  const [mobileTab, setMobileTab] = useState<SideTab>("settings");

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [resignedBy, setResignedBy] = useState<Color | null>(null);
  const [evalScore, setEvalScore] = useState<EvalScore>({ cp: 20, mate: null });
  const [engineThinking, setEngineThinking] = useState(false);
  const [engineName, setEngineName] = useState("Stockfish 19");
  const [toast, setToast] = useState<string | null>(null);
  const [record, setRecord] = useState<SessionRecord>({ wins: 0, draws: 0, losses: 0 });
  const [promotionPending, setPromotionPending] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);
  const [moveHistorySan, setMoveHistorySan] = useState<string[]>([]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const difficultyConfig = useMemo(
    () => CHESS_DIFFICULTIES.find((d) => d.id === difficulty) ?? CHESS_DIFFICULTIES[4],
    [difficulty]
  );

  // Hydrate W/D/L record from localStorage safely after mount
  useEffect(() => {
    const id = window.setTimeout(() => setRecord(loadRecord()), 0);
    return () => window.clearTimeout(id);
  }, []);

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
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Derive board view from current FEN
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

  // Compute legal targets for selected square
  const { legalTargets, captureTargets } = useMemo(() => {
    const emptySet = new Set<Square>();
    const capSet = new Set<Square>();
    if (!selectedSquare) return { legalTargets: emptySet, captureTargets: capSet };
    const g = new Chess(fen);
    const moves = g.moves({ square: selectedSquare, verbose: true });
    for (const m of moves) {
      if (m.captured) capSet.add(m.to as Square);
      else emptySet.add(m.to as Square);
    }
    return { legalTargets: emptySet, captureTargets: capSet };
  }, [fen, selectedSquare]);

  // Sound cues
  const playMoveSound = useCallback(
    (move: Move, afterGame: Chess) => {
      if (afterGame.isCheckmate()) {
        const winner = afterGame.turn() === "w" ? "b" : "w";
        playChessGameOver(muted, mode === "local" || winner === playerColor);
        return;
      }
      if (afterGame.isCheck()) playChessCheck(muted);
      else if (move.promotion) playChessPromote(muted);
      else if (move.flags.includes("k") || move.flags.includes("q")) playChessCastle(muted);
      else if (move.captured) playChessCapture(muted);
      else playChessMove(muted);
    },
    [muted, mode, playerColor]
  );

  // Auto-scroll move history & mobile ticker
  useEffect(() => {
    moveListEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    tickerEndRef.current?.scrollIntoView({ behavior: "smooth", inline: "end", block: "nearest" });
  }, [moveHistorySan.length]);

  // Record finished bot games once in localStorage
  useEffect(() => {
    if (!gameView.status.over || resultRecordedRef.current) return;
    resultRecordedRef.current = true;
    if (resignedBy) {
      const winner = resignedBy === "w" ? "b" : "w";
      playChessGameOver(muted, mode === "local" || winner === playerColor);
    }
    if (mode === "bot" && gameView.status.winner) {
      const w = gameView.status.winner;
      const id = window.setTimeout(() => {
        setRecord((prev) => {
          const next: SessionRecord =
            w === "draw"
              ? { ...prev, draws: prev.draws + 1 }
              : w === playerColor
              ? { ...prev, wins: prev.wins + 1 }
              : { ...prev, losses: prev.losses + 1 };
          saveRecord(next);
          return next;
        });
      }, 0);
      return () => window.clearTimeout(id);
    }
  }, [gameView.status.over, gameView.status.winner, resignedBy, muted, mode, playerColor]);

  // Commit move onto gameRef
  const applyMove = useCallback(
    (from: Square, to: Square, promotion?: "q" | "r" | "b" | "n"): Move | null => {
      const g = gameRef.current;
      try {
        const move = g.move({ from, to, promotion });
        if (!move) return null;
        setLastMove({ from: move.from as Square, to: move.to as Square });
        setHintMove(null);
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

  // Trigger Stockfish bot move automatically
  useEffect(() => {
    if (mode !== "bot" || gameView.status.over || gameView.turn === playerColor) return;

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
        if (active && requestIdRef.current === myReqId) setEvalScore(ev);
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
      setHintLoading(false);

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
      resultRecordedRef.current = false;
      setPlayerColor(assigned);
      setFlipped(nextMode === "bot" && assigned === "b");
      setFen(START_FEN);
      setMoveHistorySan([]);
      setSelectedSquare(null);
      setLastMove(null);
      setHintMove(null);
      setResignedBy(null);
      setPromotionPending(null);
      setEvalScore({ cp: 20, mate: null });
    },
    [mode, colorChoice]
  );

  const handleUndo = useCallback(() => {
    if (engineThinking || hintLoading) {
      requestIdRef.current++;
      engineRef.current?.stopSearch();
      setEngineThinking(false);
      setHintLoading(false);
    }
    const g = gameRef.current;
    if (g.history().length === 0) return;
    if (mode === "bot") {
      if (g.turn() === playerColor && g.history().length >= 2) {
        g.undo();
        g.undo();
      } else {
        g.undo();
      }
    } else {
      g.undo();
    }
    resultRecordedRef.current = false;
    setResignedBy(null);
    setSelectedSquare(null);
    setHintMove(null);
    setPromotionPending(null);
    const hist = g.history({ verbose: true });
    const prevLast = hist[hist.length - 1];
    setLastMove(prevLast ? { from: prevLast.from as Square, to: prevLast.to as Square } : null);
    setMoveHistorySan(g.history());
    setFen(g.fen());
  }, [engineThinking, hintLoading, mode, playerColor]);

  const handleHint = useCallback(async () => {
    if (gameView.status.over || engineThinking || hintLoading) return;
    if (mode === "bot" && gameView.turn !== playerColor) return;
    const client = engineRef.current;
    if (!client) return;

    const myReqId = ++requestIdRef.current;
    setHintLoading(true);
    const hintConfig = CHESS_DIFFICULTIES[3]; // Master depth for crisp fast hints
    const res = await client.findBestMove(fen, { ...hintConfig, movetimeMs: 750 }, (ev) => {
      if (requestIdRef.current === myReqId) setEvalScore(ev);
    });
    if (requestIdRef.current !== myReqId) return;
    setHintLoading(false);
    if (res.bestMoveUci && res.bestMoveUci.length >= 4) {
      const from = res.bestMoveUci.slice(0, 2) as Square;
      const to = res.bestMoveUci.slice(2, 4) as Square;
      setHintMove({ from, to });
      showToast(`Hint: ${from} → ${to}`);
    }
  }, [gameView.status.over, gameView.turn, engineThinking, hintLoading, mode, playerColor, fen, showToast]);

  const handleSquareClick = useCallback(
    (sq: Square) => {
      if (gameView.status.over || promotionPending) return;
      if (mode === "bot" && gameView.turn !== playerColor) return;

      const g = gameRef.current;
      const piece = g.get(sq);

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

      if (matching.some((m) => m.promotion)) {
        setPromotionPending({ from: selectedSquare, to: sq, color: g.turn() });
        return;
      }

      applyMove(selectedSquare, sq);
    },
    [gameView.status.over, gameView.turn, promotionPending, mode, playerColor, selectedSquare, applyMove]
  );

  const handlePieceDrop = useCallback(
    (from: Square, to: Square) => {
      if (gameView.status.over || promotionPending) return;
      if (mode === "bot" && gameView.turn !== playerColor) return;
      const g = gameRef.current;
      const piece = g.get(from);
      if (!piece || piece.color !== g.turn()) return;
      const matching = g.moves({ square: from, verbose: true }).filter((m) => m.to === to);
      if (matching.length === 0) {
        setSelectedSquare(null);
        return;
      }
      if (matching.some((m) => m.promotion)) {
        setPromotionPending({ from, to, color: g.turn() });
        return;
      }
      applyMove(from, to);
    },
    [gameView.status.over, gameView.turn, promotionPending, mode, playerColor, applyMove]
  );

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
        className={`relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border px-2.5 py-1.5 backdrop-blur transition ${
          isTurn
            ? "border-[#d4a75a]/85 bg-[#2a2117]/75 shadow-[0_0_16px_rgba(212,167,90,0.18)]"
            : "border-white/[0.08] bg-[#141210]/90"
        }`}
      >
        {/* Animated shimmer progress bar along top edge while Stockfish calculates */}
        {isThinkingHere && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-stone-900">
            <div className="animate-thinking-shimmer h-full w-1/2 bg-gradient-to-r from-transparent via-[#d4a75a] to-transparent" />
          </div>
        )}

        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-black shadow ${
              sideColor === "w"
                ? "border-[#d9c7a7] bg-[#f0e6d2] text-[#1c1610]"
                : "border-stone-700 bg-[#1e1a16] text-[#f0e6d2]"
            }`}
          >
            {isBot ? (
              <Bot className="h-4 w-4 text-[#d4a75a]" />
            ) : (
              displayName.charAt(0).toUpperCase()
            )}
            {isTurn && (
              <span
                className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#d4a75a] ring-2 ring-[#141210] animate-pulse"
                aria-hidden
              />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs font-bold text-[#f3f1ea] sm:text-sm">
                {displayName}
              </span>
              {isBot && (
                <span className={`rounded-md border px-1.5 py-[1px] font-mono text-[9px] font-black tabular-nums ${difficultyConfig.badgeClass}`}>
                  {difficultyConfig.elo}
                </span>
              )}
              {isThinkingHere && (
                <span className="rounded bg-[#d4a75a]/20 px-1.5 py-[1px] text-[9px] font-bold text-[#f0d9b5]">
                  Thinking…
                </span>
              )}
            </div>
            <CapturedRow pieces={captured} color={capturedColor} advantage={adv} />
          </div>
        </div>

        <span className="shrink-0 rounded-md border border-white/[0.08] bg-stone-900/90 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-stone-300">
          {sideColor === "w" ? "WHITE" : "BLACK"}
        </span>
      </div>
    );
  };

  const renderSettingsBody = () => (
    <div className="space-y-3">
      {/* Mode Segmented Toggle — Walnut & Champagne ONLY */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0d0b09] p-1 ring-1 ring-white/[0.06]">
        <button
          type="button"
          onClick={() => {
            setMode("bot");
            startNewGame(colorChoice, "bot");
          }}
          className={`touch-manipulation flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
            mode === "bot"
              ? "bg-[#d4a75a] text-[#14100b] shadow"
              : "text-stone-400 hover:text-stone-100"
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
          className={`touch-manipulation flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
            mode === "local"
              ? "bg-[#d4a75a] text-[#14100b] shadow"
              : "text-stone-400 hover:text-stone-100"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          2P Local
        </button>
      </div>

      {mode === "bot" && (
        <>
          {/* Compact 5-Pill Difficulty Selector + Highlight Card */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Difficulty
              </span>
              <span className={`rounded-md border px-1.5 py-[1px] font-mono text-[10px] font-black tabular-nums ${difficultyConfig.badgeClass}`}>
                {difficultyConfig.elo} Elo
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {CHESS_DIFFICULTIES.map((cfg) => {
                const active = difficulty === cfg.id;
                const shortLabel =
                  cfg.id === "beginner"
                    ? "Easy"
                    : cfg.id === "casual"
                    ? "Med"
                    : cfg.id === "hard"
                    ? "Hard"
                    : cfg.id === "master"
                    ? "Pro"
                    : "Max";
                return (
                  <button
                    key={cfg.id}
                    type="button"
                    onClick={() => {
                      setDifficulty(cfg.id);
                      showToast(`Bot set to ${cfg.label} (${cfg.elo})`);
                    }}
                    className={`touch-manipulation cursor-pointer rounded-lg border py-1.5 text-[11px] font-extrabold transition active:scale-95 ${
                      active
                        ? "border-[#d4a75a] bg-[#d4a75a]/20 text-[#f3d48c] shadow-[0_0_12px_rgba(212,167,90,0.22)]"
                        : "border-white/[0.08] bg-[#161310] text-stone-300 hover:border-[#b58863]/50"
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="rounded-lg border border-white/[0.07] bg-[#12100d] px-2.5 py-1.5 text-[11px] text-stone-300">
              <strong className="text-[#f0d9b5]">
                {difficultyConfig.label}:
              </strong>{" "}
              {difficultyConfig.description}
            </p>
          </div>

          {/* Play As */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Play As
            </span>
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
                      ? "border-[#d4a75a] bg-[#d4a75a]/20 text-[#f3d48c]"
                      : "border-white/[0.08] bg-[#161310] text-stone-300 hover:border-[#b58863]/50"
                  }`}
                >
                  {opt.id === "random" && <Shuffle className="h-3 w-3" />}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Persistent W/D/L Score Strip — Walnut & Champagne */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.08] bg-[#12100d] p-2 text-center">
            <div>
              <p className="font-mono text-sm font-black tabular-nums text-[#f0d9b5]">{record.wins}</p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-stone-400">Wins</p>
            </div>
            <div className="border-x border-white/[0.07]">
              <p className="font-mono text-sm font-black tabular-nums text-stone-300">{record.draws}</p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-stone-400">Draws</p>
            </div>
            <div>
              <p className="font-mono text-sm font-black tabular-nums text-stone-400">{record.losses}</p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-stone-500">Losses</p>
            </div>
          </div>
        </>
      )}

      {/* Board Theme & 3D Camera Angle */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
          Camera View
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {([
            { label: "Top 2D", is3d: false, deg: 0 },
            { label: "Classic 3D", is3d: true, deg: 32 },
            { label: "Low 3D", is3d: true, deg: 44 },
          ] as const).map((cam) => {
            const active = view3d === cam.is3d && (!cam.is3d || tiltDeg === cam.deg);
            return (
              <button
                key={cam.label}
                type="button"
                onClick={() => {
                  setView3d(cam.is3d);
                  if (cam.is3d) setTiltDeg(cam.deg);
                }}
                className={`touch-manipulation cursor-pointer rounded-lg border py-1.5 text-[11px] font-bold transition ${
                  active
                    ? "border-[#d4a75a] bg-[#d4a75a]/20 text-[#f3d48c]"
                    : "border-white/[0.08] bg-[#161310] text-stone-300 hover:border-[#b58863]/50"
                }`}
              >
                {cam.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Board Theme */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Board Theme
        </span>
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
                    ? "border-[#d4a75a] bg-[#d4a75a]/20 text-[#f3d48c]"
                    : "border-white/[0.08] bg-[#161310] text-stone-300 hover:border-[#b58863]/50"
                }`}
              >
                <span className="flex overflow-hidden rounded-sm border border-white/25">
                  <span className="h-3 w-1.5" style={{ backgroundColor: t.light }} />
                  <span className="h-3 w-1.5" style={{ backgroundColor: t.dark }} />
                </span>
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderMovesBody = () => (
    <div className="max-h-56 overflow-y-auto pr-1 text-xs">
      {movePairs.length === 0 ? (
        <p className="py-6 text-center text-slate-500">
          Tap any piece to make your first move!
        </p>
      ) : (
        <div className="space-y-0.5">
          {movePairs.map((pair, pIdx) => {
            const isLastPair = pIdx === movePairs.length - 1;
            return (
              <div
                key={pair.num}
                className="grid grid-cols-[28px_1fr_1fr] items-center rounded-md px-1.5 py-1 odd:bg-slate-900/55"
              >
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  {pair.num}.
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
                    isLastPair && !pair.black
                      ? "bg-amber-400/20 text-amber-200"
                      : "text-white"
                  }`}
                >
                  {pair.white}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
                    isLastPair && pair.black
                      ? "bg-[#d4a75a]/20 text-[#f3d48c]"
                      : "text-stone-300"
                  }`}
                >
                  {pair.black ?? ""}
                </span>
              </div>
            );
          })}
          <div ref={moveListEndRef} />
        </div>
      )}
    </div>
  );

  return (
    <main
      className={`chess-land-shell mx-auto flex max-w-6xl flex-col gap-2.5 px-2.5 py-2.5 sm:gap-3 sm:px-4 sm:py-5 ${
        fullscreen.isFullscreen
          ? "fixed inset-0 z-40 h-[100dvh] max-w-none overflow-y-auto bg-[radial-gradient(circle_at_top,#064e3b_0%,#022c22_40%,#090d16_100%)]"
          : ""
      }`}
    >
      {/* Toast notification */}
      {toast && (
        <div className="fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#d4a75a]/60 bg-[#14100b]/95 px-3.5 py-1.5 text-xs font-bold text-[#f0d9b5] shadow-2xl">
          {toast}
        </div>
      )}

      {/* Compact Top Bar — Walnut & Champagne */}
      <div className="glass-panel flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-[#b58863]/30 px-3 py-1.5 sm:px-4 sm:py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#e5b85c] to-[#a97834] text-[#120e0a] shadow sm:h-8 sm:w-8 sm:rounded-xl">
            <Crown className="h-4 w-4 fill-current" />
          </span>
          <div className="min-w-0">
            <h1 className="flex items-center gap-1.5 truncate text-sm font-extrabold text-[#f3f1ea] sm:text-base">
              Chess
              <span className="rounded-full border border-[#d4a75a]/45 bg-[#d4a75a]/14 px-1.5 py-[1px] text-[9px] font-black uppercase tracking-wider text-[#f0d9b5]">
                {engineName}
              </span>
            </h1>
            <p className="hidden truncate text-[11px] text-stone-400 sm:block">
              {mode === "bot"
                ? `${difficultyConfig.label} (${difficultyConfig.elo} Elo) · ${difficultyConfig.description}`
                : "Pass & Play · 2 players on one device"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setView3d((v) => !v)}
            title={view3d ? "Switch to flat 2D view" : "Switch to 3D board view"}
            className={`touch-manipulation flex h-7 cursor-pointer items-center justify-center rounded-lg border px-2 font-mono text-[10px] font-black transition sm:h-8 sm:px-2.5 ${
              view3d
                ? "border-[#d4a75a] bg-[#d4a75a]/20 text-[#f3d48c]"
                : "border-white/[0.1] bg-[#161310] text-stone-300 hover:border-[#d4a75a]"
            }`}
          >
            {view3d ? "3D" : "2D"}
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            title={muted ? "Unmute sound" : "Mute sound"}
            className="touch-manipulation flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/[0.1] bg-[#161310] text-stone-200 hover:border-[#d4a75a] sm:h-8 sm:w-8"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-stone-500" /> : <Volume2 className="h-3.5 w-3.5 text-[#d4a75a]" />}
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            title="Flip board"
            className="touch-manipulation flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/[0.1] bg-[#161310] text-[#f0d9b5] hover:border-[#d4a75a] sm:h-8 sm:w-8"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={fullscreen.toggleFullscreen}
            title={fullscreen.isFullscreen ? "Exit Full Screen" : "Full Screen"}
            className="touch-manipulation flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#d4a75a]/40 bg-[#161310] text-[#d4a75a] hover:border-[#d4a75a] sm:h-8 sm:w-8"
          >
            {fullscreen.isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Main Arena Grid — Crisp wide 2D board centered with sleek sidebar */}
      <div className="chess-land-grid grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_328px] lg:gap-6">
        {/* Left: Board Column */}
        <div className="mx-auto flex w-full max-w-[610px] flex-col gap-1.5 sm:gap-2">
          {renderPlayerStrip(topColor, topIsBot)}

          <div className="flex items-stretch gap-1.5 sm:gap-2">
            <div className="shrink-0">
              <ChessEvalBar
                evalScore={evalScore}
                flipped={flipped}
                thinking={engineThinking || hintLoading}
              />
            </div>

            <div className="chess-land-board-box relative flex-1">
              {/* Subtle ambient warm walnut-champagne glow behind the live board */}
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-3 -z-10 hidden rounded-[2rem] bg-radial from-[#d4a75a]/14 via-transparent to-transparent blur-2xl sm:block"
              />
              <ChessBoard
                cells={gameView.cells}
                flipped={flipped}
                selectedSquare={selectedSquare}
                legalTargets={legalTargets}
                captureTargets={captureTargets}
                lastMove={lastMove}
                hintMove={hintMove}
                checkSquare={gameView.checkSquare}
                themeId={themeId}
                view3d={view3d}
                tiltDeg={tiltDeg}
                disabled={gameView.status.over || (mode === "bot" && gameView.turn !== playerColor)}
                onSquareClick={handleSquareClick}
                onPieceDrop={handlePieceDrop}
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

              {/* Game Over Overlay */}
              {gameView.status.over && (
                <div className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-slate-950/75 p-4 backdrop-blur-[3px] sm:rounded-2xl">
                  <div className="glass-panel w-full max-w-xs rounded-2xl border-2 border-amber-400/85 p-5 text-center shadow-2xl">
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

          {/* Single-Line Live Move Ticker (Chess.com mobile feel!) */}
          {movePairs.length > 0 && (
            <div className="hand-scroll flex items-center gap-2 overflow-x-auto rounded-lg border border-slate-800/80 bg-slate-950/70 px-2.5 py-1 text-[11px] lg:hidden">
              {movePairs.map((pair, idx) => (
                <span key={pair.num} className="inline-flex shrink-0 items-center gap-1 font-mono">
                  <span className="text-slate-500">{pair.num}.</span>
                  <span className={idx === movePairs.length - 1 && !pair.black ? "font-bold text-[#f3d48c]" : "text-stone-100"}>
                    {pair.white}
                  </span>
                  {pair.black && (
                    <span className={idx === movePairs.length - 1 ? "font-bold text-[#f3d48c]" : "text-stone-300"}>
                      {pair.black}
                    </span>
                  )}
                </span>
              ))}
              <span ref={tickerEndRef} />
            </div>
          )}

          {/* Crisp 4-Button Action Dock — Restrained Walnut & Champagne */}
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              disabled={moveHistorySan.length === 0}
              onClick={handleUndo}
              className="touch-manipulation flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-[#161310] py-2 text-[11px] font-bold text-stone-200 transition active:scale-95 hover:border-[#d4a75a] disabled:opacity-40 sm:text-xs"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              disabled={
                gameView.status.over ||
                engineThinking ||
                hintLoading ||
                (mode === "bot" && gameView.turn !== playerColor)
              }
              onClick={handleHint}
              className="touch-manipulation flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#d4a75a]/45 bg-[#261e14] py-2 text-[11px] font-bold text-[#f0d9b5] transition active:scale-95 hover:border-[#d4a75a] disabled:opacity-40 sm:text-xs"
            >
              <Lightbulb className="h-3.5 w-3.5 text-[#d4a75a]" />
              {hintLoading ? "…" : "Hint"}
            </button>
            <button
              type="button"
              disabled={gameView.status.over || moveHistorySan.length === 0}
              onClick={() => setResignedBy(mode === "bot" ? playerColor : gameView.turn)}
              className="touch-manipulation flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-[#161310] py-2 text-[11px] font-bold text-stone-300 transition active:scale-95 hover:border-stone-500 disabled:opacity-40 sm:text-xs"
            >
              <Flag className="h-3.5 w-3.5" />
              Resign
            </button>
            <button
              type="button"
              onClick={() => startNewGame()}
              className="btn-gold touch-manipulation flex cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-black sm:text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New
            </button>
          </div>
        </div>

        {/* Right: Tabbed on Mobile/Landscape, Stacked on Desktop */}
        <aside className="chess-land-sidebar flex flex-col gap-3">
          {/* Mobile / Tablet / Landscape Tabbed Card — Walnut & Champagne */}
          <div className="glass-panel rounded-2xl border border-[#b58863]/25 border-t-2 border-t-[#d4a75a] p-3 lg:hidden">
            <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-[#0d0b09] p-1 ring-1 ring-white/[0.06]">
              <button
                type="button"
                onClick={() => setMobileTab("settings")}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  mobileTab === "settings"
                    ? "bg-[#d4a75a] text-[#14100b]"
                    : "text-stone-400 hover:text-stone-100"
                }`}
              >
                <Settings2 className="h-3.5 w-3.5" />
                Settings
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("moves")}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  mobileTab === "moves"
                    ? "bg-[#d4a75a] text-[#14100b]"
                    : "text-stone-400 hover:text-stone-100"
                }`}
              >
                <ScrollText className="h-3.5 w-3.5" />
                Moves ({moveHistorySan.length})
              </button>
            </div>
            {mobileTab === "settings" ? renderSettingsBody() : renderMovesBody()}
          </div>

          {/* Desktop Stacked Cards */}
          <div className="glass-panel hidden rounded-2xl border border-[#b58863]/25 border-t-2 border-t-[#d4a75a] p-4 lg:block">
            {renderSettingsBody()}
          </div>
          <div className="glass-panel hidden rounded-2xl border border-white/[0.08] border-t-2 border-t-[#b58863] p-4 lg:block">
            <h2 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#f0d9b5]">
              <ScrollText className="h-3.5 w-3.5" />
              Moves ({moveHistorySan.length})
            </h2>
            {renderMovesBody()}
          </div>
        </aside>
      </div>
    </main>
  );
}
