"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Spade } from "lucide-react";

export function Footer() {
  const pathname = usePathname();
  // Keep game tables and Chess board distraction-free
  if (pathname.startsWith("/rooms/") || pathname === "/chess") {
    return null;
  }

  return (
    <footer className="mt-8 border-t border-emerald-900/55 bg-slate-950/60 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-slate-400 sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950">
            <Spade className="h-3.5 w-3.5 fill-current" />
          </span>
          <span className="font-bold text-slate-200">Card Arena</span>
          <span className="text-slate-600">·</span>
          <span>Mindi · Kali Tiddi · Chess (Stockfish 19)</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4 font-medium">
          <Link href="/lobby" className="transition hover:text-amber-300">Lobby</Link>
          <Link href="/chess" className="transition hover:text-amber-300">Chess AI</Link>
          <Link href="/history" className="transition hover:text-amber-300">Leaderboard</Link>
          <Link href="/rules" className="transition hover:text-amber-300">Rules</Link>
        </div>
      </div>
    </footer>
  );
}
