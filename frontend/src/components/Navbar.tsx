"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, History, LogOut, Pencil, Spade, Trophy } from "lucide-react";
import { publicEnv } from "@/lib/env";
import { useAuth } from "./AuthProvider";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout, openNameModal } = useAuth();

  // Keep live table view distraction-free on mobile
  const isGameRoom = pathname.startsWith("/rooms/");

  async function handleLogout() {
    await logout();
    router.push("/");
  }

  return (
    <header
      className={`sticky top-0 z-40 border-b border-emerald-800/50 bg-slate-950/75 backdrop-blur-md ${
        isGameRoom ? "hidden sm:block land-header-hide" : ""
      }`}
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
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

        <nav className="flex items-center gap-1 sm:gap-2">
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
            <div className="flex items-center gap-2">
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
                <span className="max-w-[96px] truncate text-xs font-medium text-emerald-100">
                  {user.displayName}
                </span>
                <Pencil className="h-3 w-3 text-amber-300/80" />
              </button>
              {publicEnv.authEnabled && (
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-950/60 hover:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : publicEnv.authEnabled ? (
            <div className="flex items-center gap-1.5">
              <Link
                href="/login"
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:text-sm"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 sm:text-sm"
              >
                Play Free
              </Link>
            </div>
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
