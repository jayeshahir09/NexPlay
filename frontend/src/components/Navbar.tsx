"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Crown, History, Pencil, Spade, Trophy } from "lucide-react";
import { useAuth } from "./AuthProvider";

export function Navbar() {
  const pathname = usePathname();
  const { user, loading, openNameModal } = useAuth();

  // Keep live table view distraction-free on mobile
  const isGameRoom = pathname.startsWith("/rooms/");

  return (
    <header
      className={`sticky top-0 z-40 border-b border-emerald-800/50 bg-slate-950/75 backdrop-blur-md ${
        isGameRoom ? "hidden sm:block land-header-hide" : ""
      }`}
    >
      <div className="mx-auto flex h-13 max-w-6xl items-center justify-between px-3 sm:h-14 sm:px-4">
        <Link
          href={user ? "/lobby" : "/"}
          className="flex items-center gap-2 font-bold tracking-tight text-slate-100"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow">
            <Spade className="h-4 w-4 fill-current" />
          </span>
          <span className="text-base sm:text-lg">
            Card <span className="text-amber-400">Arena</span>
          </span>
        </Link>

        <nav className="flex items-center gap-0.5 sm:gap-2">
          <Link
            href="/lobby"
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:text-sm ${
              pathname === "/lobby"
                ? "bg-emerald-800/60 text-emerald-200"
                : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
            }`}
          >
            <Trophy className="h-4 w-4" />
            <span className="hidden sm:inline">Lobby</span>
          </Link>
          <Link
            href="/chess"
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:text-sm ${
              pathname === "/chess"
                ? "bg-amber-500/20 text-amber-300"
                : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
            }`}
          >
            <Crown className="h-4 w-4" />
            <span className="hidden sm:inline">Chess</span>
          </Link>
          <Link
            href="/history"
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:text-sm ${
              pathname === "/history"
                ? "bg-emerald-800/60 text-emerald-200"
                : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
            }`}
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">History</span>
          </Link>
          <Link
            href="/rules"
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:text-sm ${
              pathname === "/rules"
                ? "bg-emerald-800/60 text-emerald-200"
                : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span className="hidden sm:inline">Rules</span>
          </Link>

          <div className="mx-1 h-5 w-px bg-slate-800" />

          {loading ? (
            <span className="h-7 w-16 animate-pulse rounded-lg bg-slate-800" />
          ) : user ? (
            <button
              type="button"
              onClick={openNameModal}
              title="Change your player name"
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-700/60 bg-emerald-950/70 py-1 pr-2.5 pl-1 transition hover:border-amber-400"
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                style={{ backgroundColor: user.avatarColor || "#10b981" }}
              >
                {user.displayName.charAt(0).toUpperCase()}
              </span>
              <span className="max-w-[74px] truncate text-xs font-medium text-emerald-100 sm:max-w-[110px]">
                {user.displayName}
              </span>
              <Pencil className="h-3 w-3 text-amber-300/80" />
            </button>
          ) : (
            <Link
              href="/lobby"
              className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 sm:text-sm"
            >
              Play Now
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
