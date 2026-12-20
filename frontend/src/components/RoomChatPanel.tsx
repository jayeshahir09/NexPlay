"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import type { ChatMessage } from "@/lib/types";

interface RoomChatPanelProps {
  messages: ChatMessage[];
  currentUsername: string;
  open: boolean;
  unreadCount: number;
  hideFabOnMobile?: boolean;
  onToggle: () => void;
  onSend: (text: string) => void;
}

const QUICK_REACTIONS = ["🔥", "😂", "👏", "😱", "GG!", "Nice!"];

export function RoomChatPanel({
  messages,
  currentUsername,
  open,
  unreadCount,
  hideFabOnMobile = false,
  onToggle,
  onSend,
}: RoomChatPanelProps) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, open]);

  function submit(text: string) {
    const clean = text.trim();
    if (!clean) return;
    onSend(clean);
    setDraft("");
  }

  return (
    <>
      {/* Floating Chat Toggle Button (hidden on mobile during active play where HUD has inline button) */}
      {!open && (
        <button
          type="button"
          onClick={onToggle}
          title="Open room chat"
          className={`fixed right-4 bottom-4 z-40 cursor-pointer items-center gap-2 rounded-full border border-emerald-400/60 bg-emerald-950/95 px-4 py-2.5 text-xs font-semibold text-emerald-100 shadow-2xl backdrop-blur transition hover:bg-emerald-900 ${
            hideFabOnMobile ? "land-hide hidden sm:flex" : "flex"
          }`}
        >
          <MessageCircle className="h-4 w-4 text-amber-300" />
          <span className="hidden sm:inline">Chat</span>
          {unreadCount > 0 && (
            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-slate-950">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Slide-up / Docked Chat Drawer */}
      {open && (
        <aside className="fixed right-2 bottom-2 z-50 flex h-[min(380px,calc(100dvh-1rem))] w-[calc(100vw-1rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-emerald-600/60 bg-slate-950/95 shadow-2xl backdrop-blur-md sm:right-3 sm:bottom-3">
          <div className="flex items-center justify-between border-b border-slate-800 bg-emerald-950/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-amber-300" />
              <span className="text-xs font-bold text-white">Table Chat</span>
              <span className="text-[10px] text-emerald-300/80">
                ({messages.length})
              </span>
            </div>
            <button
              type="button"
              onClick={onToggle}
              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {messages.length === 0 ? (
              <p className="py-10 text-center text-slate-500">
                Say hi to your friends at the table!
              </p>
            ) : (
              messages.map((m) => {
                const mine = m.senderUsername === currentUsername;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                  >
                    <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                      {!mine && (
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: m.senderColor || "#10b981" }}
                        />
                      )}
                      <span className="font-semibold text-slate-300">
                        {mine ? "You" : m.senderDisplayName}
                      </span>
                      <span>
                        {new Date(m.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div
                      className={`max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-xs ${
                        mine
                          ? "rounded-tr-sm bg-emerald-600 text-white"
                          : "rounded-tl-sm bg-slate-800 text-slate-100"
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Reactions */}
          <div className="flex flex-wrap items-center gap-1 border-t border-slate-800/80 px-2.5 pt-2">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => submit(emoji)}
                className="touch-manipulation cursor-pointer rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium transition active:scale-95 hover:border-amber-400 hover:bg-slate-800"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(draft);
            }}
            className="flex items-center gap-2 px-2.5 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))]"
          >
            <input
              type="text"
              maxLength={280}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message friends..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="cursor-pointer rounded-xl bg-amber-400 p-2 text-slate-950 transition hover:bg-amber-300 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
