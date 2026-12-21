import Link from "next/link";
import { PlayingCard } from "@/components/PlayingCard";

export default function RulesPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-white">Game Rules</h1>
        <p className="text-sm text-slate-300">
          Both games support <strong>4 to 8 players</strong>. 4-player tables use
          1 deck (52 cards, 13 each). 5–8 player tables use 2 decks (104 cards)
          and automatically reduce small cards whenever cards per player would
          exceed <strong>16</strong> — always keeping <strong>3♠</strong> in
          Kali Tiddi and all <strong>10s (Mindis)</strong> in Mindi.
        </p>
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs sm:grid-cols-5">
          {[
            { p: "4P", c: "13 cards", note: "1 deck (52)" },
            { p: "5P", c: "16 cards", note: "80 cards (−24 small)" },
            { p: "6P", c: "16 cards", note: "96 cards (−8 2s)" },
            { p: "7P", c: "14 cards", note: "98 cards (−6 2s)" },
            { p: "8P", c: "13 cards", note: "2 decks (104)" },
          ].map((item) => (
            <div key={item.p} className="rounded-lg bg-slate-950/70 p-2 text-center">
              <p className="font-black text-amber-300">{item.p}</p>
              <p className="font-bold text-white">{item.c}</p>
              <p className="text-[10px] text-slate-400">{item.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Mindi */}
      <section className="space-y-4 rounded-2xl border border-emerald-800/70 bg-slate-950/70 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-bold text-emerald-300">
            1. Mindi (Dehla Pakad)
          </h2>
          <span className="rounded-full bg-emerald-900/70 px-3 py-1 text-xs font-medium text-emerald-200">
            2v2 Partnerships (Seats 1&amp;3 vs 2&amp;4)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <PlayingCard code="S10" size="sm" />
          <PlayingCard code="H10" size="sm" />
          <PlayingCard code="C10" size="sm" />
          <PlayingCard code="D10" size="sm" />
        </div>

        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">
          <li>
            <strong>Objective:</strong> Capture more <strong>10s (Mindis)</strong>{" "}
            than the opposing team across 13 tricks.
          </li>
          <li>
            <strong>Follow Suit:</strong> You must play the led suit if you hold
            one. If void, you may play any card.
          </li>
          <li>
            <strong>Cut Trump (Katte):</strong> No trump at start. The first
            player unable to follow suit sets the trump suit immediately.
          </li>
          <li>
            <strong>Hide Trump:</strong> The first leader locks a hidden trump
            suit before Trick 1; it stays hidden from others until someone plays
            off-suit.
          </li>
          <li>
            <strong>Winning:</strong> 3 or 4 Mindis wins outright. Capturing all{" "}
            <strong>4–0</strong> is a <strong className="text-amber-300">KOT</strong>.
            A <strong>2–2 tie</strong> is broken by tricks won (≥7 tricks wins).
          </li>
        </ul>
      </section>

      {/* Kali Tiddi — Royal Amber Palette */}
      <section className="glass-panel space-y-4 rounded-2xl border border-amber-500/25 border-t-2 border-t-amber-400 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-bold text-amber-300">
            2. Kali Tiddi
          </h2>
          <span className="rounded-full bg-amber-950/80 px-3 py-1 text-xs font-medium text-amber-200">
            Classic 250-Point Deck
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-center text-xs sm:text-sm">
          <div>
            <p className="font-bold text-amber-300">3♠ (Kali Tiddi)</p>
            <p className="text-slate-300">30 points</p>
          </div>
          <div>
            <p className="font-bold text-white">A, K, Q, J, 10</p>
            <p className="text-slate-300">10 points each (200 total)</p>
          </div>
          <div>
            <p className="font-bold text-emerald-300">All 5s</p>
            <p className="text-slate-300">5 points each (20 total)</p>
          </div>
        </div>

        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">
          <li>
            <strong>Bidding:</strong> Players bid from <strong>150</strong> up
            to <strong>250</strong> in steps of <strong>5</strong>, or pass. If
            all 4 players pass, the dealer takes the forced minimum bid of 150.
          </li>
          <li>
            <strong>Trump &amp; Hidden Partner:</strong> The highest bidder
            chooses a <strong>trump suit</strong> and calls any card{" "}
            <em>not in their own hand</em> as the partner card. That player
            remains secret until the card is played!
          </li>
          <li>
            <strong>Scoring:</strong> Points stay <strong>individual per player</strong>{" "}
            until the hidden Bheru (partner card) is revealed. Once revealed,
            the bidder + partner team wins if their combined points are{" "}
            <strong>≥ the bid</strong>; otherwise the defenders win.
          </li>
          <li>
            <strong>Double-Deck Tie &amp; Turn Timer:</strong> When two identical
            cards are played in the same trick (5–8P double deck), the{" "}
            <strong>card played later wins</strong>. Every turn has a{" "}
            <strong>15-second timer</strong> with automatic fallback play if time runs out.
          </li>
        </ul>
      </section>

      <div className="flex justify-center">
        <Link
          href="/lobby"
          className="btn-gold rounded-xl px-6 py-2.5 text-sm font-extrabold"
        >
          Go to Lobby &amp; Play
        </Link>
      </div>
    </main>
  );
}
