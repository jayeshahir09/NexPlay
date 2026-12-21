"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Spade } from "lucide-react";

export function Footer() {
  const pathname = usePathname();
  if (pathname.startsWith("/rooms/") || pathname === "/chess") {
    return null;
  }

  return (
    <footer className="mt-10 border-t border-white/[0.07] bg-[#090c0d]/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-stone-400 sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#e5b85c] to-[#b98222] text-[#0b0f10]">
            <Spade className="h-3.5 w-3.5 fill-current" />
          </span>
          <span className="font-bold text-stone-200">Card Arena</span>
          <span className="text-stone-600">·</span>
          <span>Mindi · Kali Tiddi · Chess (Stockfish 19)</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-5 font-medium">
          <Link href="/lobby" className="transition hover:text-[#d9a441]">Lobby</Link>
          <Link href="/chess" className="transition hover:text-[#d9a441]">Chess AI</Link>
          <Link href="/history" className="transition hover:text-[#d9a441]">Leaderboard</Link>
          <Link href="/rules" className="transition hover:text-[#d9a441]">Rules</Link>
        </div>
      </div>
    </footer>
  );
}
