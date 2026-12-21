"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Crown, History, Pencil, Spade, Trophy } from "lucide-react";
import { useAuth } from "./AuthProvider";

export function Navbar() {
  const pathname = usePathname();
  const { user, loading, serverStatus, openNameModal } = useAuth();

  // Keep live table view distraction-free on mobile
  const isGameRoom = pathname.startsWith("/rooms/");

  const navLinkClass = (active: boolean, tone: "emerald" | "amber" = "emerald") =>
    `touch-manipulation flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
      active
        ? tone === "amber"
          ? "border border-amber-400/45 bg-amber-400/15 text-amber-200 shadow-inner"
          : "border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 shadow-inner"
        : "border border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white"
    }`;

  return (
    <header
      className={`sticky top-0 z-40 border-b border-amber-200/10 bg-slate-950/80 backdrop-blur-xl ${
        isGameRoom ? "hidden sm:block land-header-hide" : ""
      }`}
    >
      <div className="mx-auto flex h-13 max-w-6xl items-center justify-between px-3 sm:h-15 sm:px-4">
        <Link
          href={user ? "/lobby" : "/"}
          className="group flex items-center gap-2.5 font-extrabold tracking-tight text-slate-100"
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.3)] transition group-hover:scale-105">
            <Spade className="h-4 w-4 fill-current" />
          </span>
          <span className="text-base sm:text-lg">
            Card <span className="text-gold-gradient">Arena</span>
          </span>
        </Link>

        <nav className="flex items-center gap-0.5 sm:gap-1.5">
          <Link href="/lobby" className={navLinkClass(pathname === "/lobby")}>
            <Trophy className="h-4 w-4" />
            <span className="hidden sm:inline">Lobby</span>
          </Link>
          <Link href="/chess" className={navLinkClass(pathname === "/chess", "amber")}>
            <Crown className="h-4 w-4" />
            <span className="hidden sm:inline">Chess</span>
          </Link>
          <Link href="/history" className={navLinkClass(pathname === "/history")}>
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">History</span>
          </Link>
          <Link href="/rules" className={navLinkClass(pathname === "/rules")}>
            <BookOpen className="h-4 w-4" />
            <span className="hidden sm:inline">Rules</span>
          </Link>

          <div className="mx-1 h-5 w-px bg-slate-800/90" />

          {/* Subtle live server beacon dot */}
          <span
            title={
              serverStatus === "online"
                ? "Game server online"
                : serverStatus === "waking"
                ? "Waking up free server…"
                : "Connecting…"
            }
            className="hidden h-2 w-2 shrink-0 rounded-full sm:inline-block"
            style={{
              backgroundColor:
                serverStatus === "online"
                  ? "#34d399"
                  : serverStatus === "waking"
                  ? "#fbbf24"
                  : "#64748b",
            }}
          />

          {loading ? (
            <span className="h-7 w-16 animate-pulse rounded-full bg-slate-800" />
          ) : user ? (
            <button
              type="button"
              onClick={openNameModal}
              title="Change your player name"
              className="touch-manipulation flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-950/75 py-1 pr-2.5 pl-1 transition hover:border-amber-400/80 hover:bg-emerald-950"
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-black text-slate-950 shadow"
                style={{ backgroundColor: user.avatarColor || "#10b981" }}
              >
                {user.displayName.charAt(0).toUpperCase()}
              </span>
              <span className="max-w-[74px] truncate text-xs font-semibold text-emerald-100 sm:max-w-[112px]">
                {user.displayName}
              </span>
              <Pencil className="h-3 w-3 text-amber-300/80" />
            </button>
          ) : (
            <Link
              href="/lobby"
              className="btn-gold rounded-xl px-3 py-1.5 text-xs font-extrabold sm:text-sm"
            >
              Play
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
