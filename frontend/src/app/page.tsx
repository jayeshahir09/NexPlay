import Link from "next/link";
import { ShieldCheck, Smartphone, Users, Zap } from "lucide-react";
import { BackendStatus } from "@/components/BackendStatus";
import { PlayingCard } from "@/components/PlayingCard";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
      {/* Hero Section */}
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div className="space-y-6 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold tracking-wide text-amber-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Real-Time 4–8 Player Online Card Arena
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
            Play <span className="text-amber-400">Mindi</span> &amp;{" "}
            <span className="text-emerald-300">Kali Tiddi</span> Online
          </h1>

          <p className="mx-auto max-w-xl text-base text-slate-300 sm:text-lg lg:mx-0">
            Private 4-to-8 player rooms with live Mic &amp; Speaker voice chat,
            dealing animations, always-visible Hukum (trump), crisp Mindi &amp;
            points scoreboards, and instant bot fill.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            <Link
              href="/lobby"
              className="rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:from-amber-300 hover:to-amber-400"
            >
              Play Now
            </Link>
            <Link
              href="/chess"
              className="rounded-xl border border-amber-400/55 bg-amber-400/12 px-6 py-3 text-sm font-bold text-amber-200 transition hover:bg-amber-400/20"
            >
              Play Chess (AI)
            </Link>
            <Link
              href="/rules"
              className="rounded-xl border border-emerald-500/50 bg-emerald-900/40 px-6 py-3 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-800/60"
            >
              Game Rules
            </Link>
          </div>
        </div>

        {/* Hero Visual Felt Table Card Fan */}
        <div className="relative mx-auto w-full max-w-md">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-4 rounded-[3rem] bg-radial from-amber-400/18 via-emerald-500/10 to-transparent blur-2xl"
          />
          <div className="felt-table relative flex aspect-[4/3] w-full flex-col items-center justify-center rounded-[2.5rem] p-6">
          <div className="flex items-center justify-center -space-x-6 sm:-space-x-5">
            <PlayingCard
              code="SA"
              size="lg"
              className="-rotate-12 transform transition hover:z-20 hover:-translate-y-4"
            />
            <PlayingCard
              code="H10"
              size="lg"
              className="-rotate-4 -translate-y-3 transform transition hover:z-20 hover:-translate-y-6"
            />
            <PlayingCard
              code="S3"
              size="lg"
              highlight
              className="z-10 rotate-4 -translate-y-4 transform transition hover:z-20 hover:-translate-y-7"
            />
            <PlayingCard
              code="DK"
              size="lg"
              className="rotate-12 transform transition hover:z-20 hover:-translate-y-4"
            />
          </div>
          <p className="mt-6 rounded-full border border-emerald-300/30 bg-slate-950/65 px-4 py-1 text-xs font-medium text-emerald-200 backdrop-blur">
            Server-Authoritative · Zero Card Leaks
          </p>
          </div>
        </div>
      </section>

      {/* Two Games Showcase */}
      <section className="mt-16 grid gap-5 md:grid-cols-2">
        <div className="glass-panel rounded-2xl border border-emerald-700/60 border-t-2 border-t-emerald-400/80 p-6 backdrop-blur transition hover:-translate-y-0.5 hover:border-emerald-500/80">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-emerald-300">
              Mindi (Dehla Pakad)
            </h2>
            <span className="rounded-full bg-emerald-900/80 px-2.5 py-0.5 text-xs font-medium text-emerald-200">
              4 / 6 / 8P Teams
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-300">
            Team up across the table to capture the four 10s (Mindis). Choose
            between <strong>Cut Trump (Katte)</strong> or{" "}
            <strong>Hide Trump</strong>. Capture all four for a legendary{" "}
            <span className="font-semibold text-amber-300">KOT</span> sweep!
          </p>
          <div className="mt-4 flex items-center gap-2">
            <PlayingCard code="S10" size="xs" />
            <PlayingCard code="H10" size="xs" />
            <PlayingCard code="C10" size="xs" />
            <PlayingCard code="D10" size="xs" />
            <span className="ml-2 text-xs text-slate-400">
              4 Mindis decide the match
            </span>
          </div>
        </div>

        <div className="glass-panel rounded-2xl border border-amber-700/55 border-t-2 border-t-amber-400/80 p-6 backdrop-blur transition hover:-translate-y-0.5 hover:border-amber-500/80">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-amber-300">
              Kali Tiddi
            </h2>
            <span className="rounded-full bg-amber-950/80 px-2.5 py-0.5 text-xs font-medium text-amber-200">
              Classic 250 Points
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-300">
            Bid from <strong>150 to 250</strong>, declare your trump suit, and
            secretly call a partner card. The holder stays hidden until the card
            hits the felt — make your bid to claim victory!
          </p>
          <div className="mt-4 flex items-center gap-2">
            <PlayingCard code="S3" size="xs" />
            <span className="text-xs font-semibold text-amber-300">30 pts</span>
            <PlayingCard code="HA" size="xs" />
            <span className="text-xs text-slate-300">A/K/Q/J/10 = 10 pts</span>
            <span className="text-xs text-slate-400">· 5 = 5 pts</span>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Users,
            title: "4–8 Player Rooms",
            desc: "6-character invite codes, even-only Mindi teams, live Mic & Speaker, and instant AI bot fill.",
          },
          {
            icon: Zap,
            title: "Live WebSockets",
            desc: "15s turn timer, instant turn sync, dealing animations, and seamless page-refresh reconnect.",
          },
          {
            icon: ShieldCheck,
            title: "Zero Login · Private Hands",
            desc: "Persistent device key keeps your name, history & stats safe with isolated card queues.",
          },
          {
            icon: Smartphone,
            title: "Portrait & Landscape",
            desc: "Zero-overlap cards, full-screen play, and a 3-column widescreen table built for phones.",
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-4 transition hover:border-emerald-700/70 hover:bg-slate-950/80"
          >
            <Icon className="h-5 w-5 text-amber-400" />
            <h3 className="mt-2.5 text-sm font-semibold text-white">{title}</h3>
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
