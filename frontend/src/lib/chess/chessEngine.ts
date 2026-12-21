import { Chess, type PieceSymbol } from "chess.js";
import type { DifficultyConfig, EvalScore } from "./chessTypes";

const PIECE_SCORE: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Simple positional tables (White's perspective, index 0 = a8 .. 63 = h1)
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

function evaluateFallbackBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === "w" ? -99999 : 99999;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const idx = sq.color === "w" ? r * 8 + c : (7 - r) * 8 + c;
      let val = PIECE_SCORE[sq.type];
      if (sq.type === "p") val += PAWN_PST[idx];
      else if (sq.type === "n") val += KNIGHT_PST[idx];
      else if (sq.type === "b") val += BISHOP_PST[idx];
      score += sq.color === "w" ? val : -val;
    }
  }
  return score;
}

function searchFallbackMove(
  fen: string,
  depth: number
): { bestMoveUci: string; evalScore: EvalScore } {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) {
    return { bestMoveUci: "", evalScore: { cp: 0, mate: null } };
  }

  // Order captures/checks first for faster alpha-beta cutoffs
  moves.sort((a, b) => {
    const scoreA = (a.captured ? PIECE_SCORE[a.captured] : 0) + (a.promotion ? 800 : 0);
    const scoreB = (b.captured ? PIECE_SCORE[b.captured] : 0) + (b.promotion ? 800 : 0);
    return scoreB - scoreA;
  });

  const maximizing = chess.turn() === "w";
  let bestVal = maximizing ? -Infinity : Infinity;
  let bestMove = moves[0];

  function alphaBeta(d: number, alpha: number, beta: number, isMax: boolean): number {
    if (d === 0 || chess.isGameOver()) return evaluateFallbackBoard(chess);
    const list = chess.moves({ verbose: true });
    list.sort((a, b) => (b.captured ? PIECE_SCORE[b.captured] : 0) - (a.captured ? PIECE_SCORE[a.captured] : 0));

    if (isMax) {
      let maxEval = -Infinity;
      for (const m of list) {
        chess.move(m);
        const ev = alphaBeta(d - 1, alpha, beta, false);
        chess.undo();
        if (ev > maxEval) maxEval = ev;
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const m of list) {
        chess.move(m);
        const ev = alphaBeta(d - 1, alpha, beta, true);
        chess.undo();
        if (ev < minEval) minEval = ev;
        if (ev < beta) beta = ev;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  for (const m of moves) {
    chess.move(m);
    const ev = alphaBeta(Math.max(0, depth - 1), -Infinity, Infinity, !maximizing);
    chess.undo();
    if (maximizing ? ev > bestVal : ev < bestVal) {
      bestVal = ev;
      bestMove = m;
    }
  }

  return {
    bestMoveUci: `${bestMove.from}${bestMove.to}${bestMove.promotion ?? ""}`,
    evalScore: { cp: bestVal, mate: null },
  };
}

/**
 * Singleton wrapper over the Stockfish 19 Lite Single-Thread Web Worker.
 * Runs 100% in the player's browser (zero server CPU/RAM, works without COOP/COEP headers).
 * Automatically falls back to the built-in alpha-beta searcher if WebAssembly/Worker is unavailable.
 */
export class StockfishEngineClient {
  private worker: Worker | null = null;
  private ready = false;
  private failed = false;
  private initPromise: Promise<boolean> | null = null;
  private onEvalCallback: ((ev: EvalScore) => void) | null = null;
  private resolveBestMove: ((uci: string) => void) | null = null;
  private activeTurn: "w" | "b" = "w";

  public init(): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    if (this.failed) return Promise.resolve(false);
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<boolean>((resolve) => {
      if (typeof window === "undefined" || typeof Worker === "undefined") {
        this.failed = true;
        resolve(false);
        return;
      }

      const timeout = window.setTimeout(() => {
        if (!this.ready) {
          this.failed = true;
          this.terminate();
          resolve(false);
        }
      }, 8000);

      try {
        const w = new Worker("/stockfish/stockfish-19-lite-single.js");
        this.worker = w;

        w.onmessage = (event: MessageEvent<string>) => {
          const line = typeof event.data === "string" ? event.data.trim() : "";
          if (!line) return;

          if (line === "uciok") {
            w.postMessage("isready");
            return;
          }

          if (line === "readyok" && !this.ready) {
            this.ready = true;
            window.clearTimeout(timeout);
            resolve(true);
            return;
          }

          if (line.startsWith("info ") && this.onEvalCallback) {
            const mateMatch = line.match(/\bscore mate (-?\d+)/);
            const cpMatch = line.match(/\bscore cp (-?\d+)/);
            const sign = this.activeTurn === "w" ? 1 : -1;
            if (mateMatch) {
              this.onEvalCallback({ cp: null, mate: Number(mateMatch[1]) * sign });
            } else if (cpMatch) {
              this.onEvalCallback({ cp: Number(cpMatch[1]) * sign, mate: null });
            }
          }

          if (line.startsWith("bestmove ")) {
            const parts = line.split(/\s+/);
            const uci = parts[1] && parts[1] !== "(none)" ? parts[1] : "";
            const cb = this.resolveBestMove;
            this.resolveBestMove = null;
            if (cb) cb(uci);
          }
        };

        w.onerror = () => {
          window.clearTimeout(timeout);
          this.failed = true;
          this.terminate();
          resolve(false);
        };

        w.postMessage("uci");
      } catch {
        window.clearTimeout(timeout);
        this.failed = true;
        resolve(false);
      }
    });

    return this.initPromise;
  }

  public async findBestMove(
    fen: string,
    config: DifficultyConfig,
    onEval?: (ev: EvalScore) => void
  ): Promise<{ bestMoveUci: string; engineName: string }> {
    this.activeTurn = fen.split(" ")[1] === "b" ? "b" : "w";
    this.onEvalCallback = onEval ?? null;

    const ok = await this.init();
    if (!ok || !this.worker) {
      const fb = searchFallbackMove(fen, config.fallbackDepth);
      if (onEval) onEval(fb.evalScore);
      return { bestMoveUci: fb.bestMoveUci, engineName: "Built-in AI" };
    }

    const w = this.worker;

    // Cancel any previous search cleanly before launching the next
    w.postMessage("stop");

    return new Promise((resolve) => {
      const safetyTimer = window.setTimeout(() => {
        w.postMessage("stop");
      }, config.movetimeMs + 3500);

      this.resolveBestMove = (uci: string) => {
        window.clearTimeout(safetyTimer);
        if (!uci) {
          const fb = searchFallbackMove(fen, config.fallbackDepth);
          if (onEval) onEval(fb.evalScore);
          resolve({ bestMoveUci: fb.bestMoveUci, engineName: "Built-in AI" });
          return;
        }
        resolve({ bestMoveUci: uci, engineName: "Stockfish 19" });
      };

      // Configure difficulty — Unbeatable runs at FULL Stockfish 19 power (Skill 20, zero handicap!)
      if (config.id === "unbeatable") {
        w.postMessage("setoption name Skill Level value 20");
        w.postMessage("setoption name UCI_LimitStrength value false");
      } else {
        w.postMessage(`setoption name Skill Level value ${config.skillLevel}`);
      }

      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go depth ${config.depth} movetime ${config.movetimeMs}`);
    });
  }

  public stopSearch() {
    this.resolveBestMove = null;
    this.worker?.postMessage("stop");
  }

  public terminate() {
    this.resolveBestMove = null;
    this.onEvalCallback = null;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
    this.initPromise = null;
  }
}
