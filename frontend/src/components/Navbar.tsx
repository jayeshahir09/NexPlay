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

  // Disciplined navigation: neutral stone/ivory inactive, single Antique Gold active pill
  const navLinkClass = (active: boolean) =>
    `touch-manipulation flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
      active
        ? "border border-[#d9a441]/45 bg-[#d9a441]/14 text-[#f3d48c]"
        : "border border-transparent text-stone-400 hover:bg-white/[0.05] hover:text-stone-100"
    }`;

  return (
    <header
      className={`sticky top-0 z-40 border-b border-white/[0.07] bg-[#0b0f10]/85 backdrop-blur-xl ${
        isGameRoom ? "hidden sm:block land-header-hide" : ""
      }`}
    >
      <div className="mx-auto flex h-13 max-w-6xl items-center justify-between px-3 sm:h-15 sm:px-4">
        <Link
          href={user ? "/lobby" : "/"}
          className="group flex items-center gap-2.5 font-extrabold tracking-tight text-stone-100"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#e5b85c] to-[#b98222] text-[#0b0f10] shadow-md transition group-hover:scale-105">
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
          <Link href="/chess" className={navLinkClass(pathname === "/chess")}>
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

          <div className="mx-1 h-5 w-px bg-white/[0.08]" />

          {/* Minimal live server status dot */}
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
                  ? "#10b981"
                  : serverStatus === "waking"
                  ? "#d9a441"
                  : "#57534e",
            }}
          />

          {loading ? (
            <span className="h-7 w-16 animate-pulse rounded-full bg-white/[0.08]" />
          ) : user ? (
            <button
              type="button"
              onClick={openNameModal}
              title="Change your player name"
              className="touch-manipulation flex cursor-pointer items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] py-1 pr-2.5 pl-1 transition hover:border-[#d9a441]/60"
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-black text-[#0b0f10]"
                style={{ backgroundColor: user.avatarColor || "#d9a441" }}
              >
                {user.displayName.charAt(0).toUpperCase()}
              </span>
              <span className="max-w-[74px] truncate text-xs font-semibold text-stone-100 sm:max-w-[112px]">
                {user.displayName}
              </span>
              <Pencil className="h-3 w-3 text-[#d9a441]" />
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
