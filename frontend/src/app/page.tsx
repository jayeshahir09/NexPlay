import Link from "next/link";
import {
  ArrowRight,
  Crown,
  Mic,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { BackendStatus } from "@/components/BackendStatus";
import { ChessPieceSvg } from "@/components/chess/ChessPieces";
import { PlayingCard } from "@/components/PlayingCard";

const MINI_CHESS_BOARD = [
  { light: true, piece: { type: "r" as const, color: "b" as const } },
  { light: false, piece: { type: "n" as const, color: "b" as const } },
  { light: true, piece: { type: "q" as const, color: "b" as const } },
  { light: false, piece: { type: "k" as const, color: "b" as const } },
  { light: false, piece: null },
  { light: true, piece: { type: "p" as const, color: "b" as const } },
  { light: false, piece: { type: "p" as const, color: "b" as const } },
  { light: true, piece: null },
  { light: true, piece: { type: "b" as const, color: "w" as const } },
  { light: false, piece: null },
  { light: true, piece: { type: "n" as const, color: "w" as const } },
  { light: false, piece: null },
  { light: false, piece: null },
  { light: true, piece: { type: "q" as const, color: "w" as const } },
  { light: false, piece: { type: "k" as const, color: "w" as const } },
  { light: true, piece: null },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-14">
      {/* Flagship Hero Section */}
      <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
        <div className="space-y-6 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3.5 py-1 text-xs font-bold tracking-wide text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.12)]">
            <Sparkles className="h-3.5 w-3.5" />
            Mindi · Kali Tiddi · Stockfish 19 Chess
          </div>

          <h1 className="text-4xl font-black tracking-tight text-white sm:text-6xl sm:leading-[1.06]">
            Your Online{" "}
            <span className="text-gold-gradient">Card &amp; Chess</span>{" "}
            <span className="text-emerald-gradient">Lounge</span>
          </h1>

          <p className="mx-auto max-w-xl text-sm leading-relaxed text-slate-300 sm:text-lg lg:mx-0">
            Jump straight into <strong>4–8 player</strong> Mindi &amp; Kali Tiddi
            rooms with live Mic &amp; Speaker voice chat, oval Teen Patti
            seating, and an <strong>unbeatable Stockfish 19</strong> chess bot —
            zero login required.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            <Link
              href="/lobby"
              className="btn-gold inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold"
            >
              Enter Card Lobby
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/chess"
              className="touch-manipulation inline-flex items-center gap-2 rounded-xl border border-amber-400/45 bg-slate-950/70 px-5 py-3 text-sm font-bold text-amber-200 backdrop-blur transition active:scale-95 hover:border-amber-300 hover:bg-amber-400/15"
            >
              <Crown className="h-4 w-4" />
              Play Chess AI
            </Link>
          </div>

          {/* Quick Trust / Highlight Strip */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-slate-400 lg:justify-start">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              No Signup Needed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mic className="h-3.5 w-3.5 text-emerald-300" />
              Live Voice &amp; Chat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-amber-300" />
              Portrait &amp; Landscape
            </span>
          </div>
        </div>

        {/* Hero Visual Showcase Card */}
        <div className="relative mx-auto w-full max-w-md">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-5 rounded-[3rem] bg-radial from-amber-400/20 via-emerald-500/12 to-transparent blur-2xl"
          />
          <div className="felt-table relative flex aspect-[4/3] w-full flex-col items-center justify-center rounded-[2.5rem] p-6">
            <div className="flex items-center justify-center -space-x-6 sm:-space-x-5">
              <PlayingCard
                code="SA"
                size="lg"
                className="-rotate-12 transform transition duration-300 hover:z-20 hover:-translate-y-4"
              />
              <PlayingCard
                code="H10"
                size="lg"
                className="-rotate-4 -translate-y-3 transform transition duration-300 hover:z-20 hover:-translate-y-6"
              />
              <PlayingCard
                code="S3"
                size="lg"
                highlight
                className="z-10 rotate-4 -translate-y-4 transform transition duration-300 hover:z-20 hover:-translate-y-7"
              />
              <PlayingCard
                code="DK"
                size="lg"
                className="rotate-12 transform transition duration-300 hover:z-20 hover:-translate-y-4"
              />
            </div>
            <div className="mt-6 flex items-center gap-2 rounded-full border border-emerald-300/30 bg-slate-950/70 px-4 py-1 text-xs font-semibold text-emerald-200 backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Server-Authoritative · Zero Card Leaks
            </div>
          </div>
        </div>
      </section>

      {/* Flagship 3-Game Bento Showcase */}
      <section className="mt-14 grid gap-5 md:grid-cols-3">
        {/* Mindi Card */}
        <Link
          href="/lobby"
          className="glass-panel group flex flex-col justify-between rounded-2xl border border-emerald-700/60 border-t-2 border-t-emerald-400 p-5 transition hover:-translate-y-1 hover:border-emerald-400/80"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-emerald-300">
                Mindi
              </h2>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-200 ring-1 ring-emerald-400/35">
                4 / 6 / 8P Teams
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Team up across the oval table to capture the four 10s (Mindis) in{" "}
              <strong>Cut Trump</strong> or <strong>Hide Trump</strong>. Sweep
              every Mindi for a legendary <strong className="text-amber-300">KOT</strong>!
            </p>
            <div className="mt-4 flex items-center gap-1.5">
              <PlayingCard code="S10" size="xs" />
              <PlayingCard code="H10" size="xs" />
              <PlayingCard code="C10" size="xs" />
              <PlayingCard code="D10" size="xs" />
            </div>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-extrabold text-emerald-300 transition group-hover:translate-x-1">
            Play Mindi
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        {/* Kali Tiddi Card */}
        <Link
          href="/lobby"
          className="glass-panel group flex flex-col justify-between rounded-2xl border border-amber-700/55 border-t-2 border-t-amber-400 p-5 transition hover:-translate-y-1 hover:border-amber-400/80"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-amber-300">
                Kali Tiddi
              </h2>
              <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200 ring-1 ring-amber-400/35">
                Classic 250 Pts
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Bid <strong>150–250</strong>, pick your Hukum, and call a secret
              Bheru partner card. Points stay <strong>solo</strong> until Bheru
              hits the table!
            </p>
            <div className="mt-4 flex items-center gap-2">
              <PlayingCard code="S3" size="xs" />
              <PlayingCard code="HA" size="xs" />
              <span className="text-[11px] font-semibold text-amber-200/90">
                3♠ = 30 · A–10 = 10 · 5 = 5
              </span>
            </div>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 transition group-hover:translate-x-1">
            Play Kali Tiddi
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        {/* Chess AI Showcase Card */}
        <Link
          href="/chess"
          className="glass-panel group flex flex-col justify-between rounded-2xl border border-rose-700/55 border-t-2 border-t-rose-400 p-5 transition hover:-translate-y-1 hover:border-rose-400/85"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-white">
                Chess Arena
              </h2>
              <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-rose-200 ring-1 ring-rose-400/45">
                3300+ Elo AI
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Instant play with <strong>no server wait</strong>. Live eval bar,
              hints, 3 board themes, 2P local, and{" "}
              <strong className="text-rose-300">Unbeatable Stockfish 19</strong>.
            </p>
            {/* Mini 4x4 Chessboard Visual */}
            <div className="mt-4 inline-grid grid-cols-4 overflow-hidden rounded-lg border-2 border-amber-700/60 shadow-lg">
              {MINI_CHESS_BOARD.map((sq, idx) => (
                <div
                  key={idx}
                  className="flex h-7 w-7 items-center justify-center"
                  style={{ backgroundColor: sq.light ? "#eaf0e6" : "#2d7057" }}
                >
                  {sq.piece && (
                    <ChessPieceSvg
                      type={sq.piece.type}
                      color={sq.piece.color}
                      className="h-6 w-6"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-extrabold text-rose-300 transition group-hover:translate-x-1">
            Challenge Stockfish 19
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </section>

      {/* Feature Highlights */}
      <section className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Users,
            tone: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
            title: "4–8 Player Rooms",
            desc: "6-character invite codes, even-only Mindi teams, live Mic & Speaker, and instant AI bot fill.",
          },
          {
            icon: Zap,
            tone: "bg-amber-400/15 text-amber-300 ring-amber-400/30",
            title: "Live WebSockets",
            desc: "15s turn timer, instant turn sync, dealing animations, and seamless page-refresh reconnect.",
          },
          {
            icon: ShieldCheck,
            tone: "bg-sky-400/15 text-sky-300 ring-sky-400/30",
            title: "Zero Login · Private Hands",
            desc: "Persistent device key keeps your name, history & stats safe with isolated card queues.",
          },
          {
            icon: Smartphone,
            tone: "bg-rose-400/15 text-rose-300 ring-rose-400/30",
            title: "Portrait & Landscape",
            desc: "Zero-overlap cards, full-screen play, and an oval Teen Patti table built for phones.",
          },
        ].map(({ icon: Icon, tone, title, desc }) => (
          <div
            key={title}
            className="glass-panel rounded-2xl border border-slate-800/80 p-4 transition hover:border-emerald-700/70"
          >
            <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ring-1 ${tone}`}>
              <Icon className="h-4 w-4" />
            </span>
            <h3 className="mt-3 text-sm font-bold text-white">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {desc}
            </p>
          </div>
        ))}
      </section>

      {/* System Status */}
      <section className="mt-10 max-w-xl">
        <BackendStatus />
      </section>
    </main>
  );
}
