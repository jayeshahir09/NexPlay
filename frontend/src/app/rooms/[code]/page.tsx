"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Client } from "@stomp/stompjs";
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Crown,
  Flame,
  History,
  Maximize2,
  MessageCircle,
  MicOff,
  Minimize2,
  MoreVertical,
  Pencil,
  Play,
  RotateCcw,
  RotateCw,
  ScrollText,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import {
  BlackThreeScoreboard,
  DealingAnimationOverlay,
  HukumBanner,
  MindiChip,
  MindiScoreboard,
  TurnTimerBar,
  VoiceControls,
} from "@/components/GameTableOverlays";
import { PlayingCard } from "@/components/PlayingCard";
import { RoomChatPanel } from "@/components/RoomChatPanel";
import { apiFetch, ApiError, getStoredToken } from "@/lib/api";
import {
  ALL_RANKS,
  ALL_SUITS,
  blackThreeCardPoints,
  formatGameType,
  formatVariant,
  parseCardCode,
  SUIT_META,
  type SuitCode,
} from "@/lib/cards";
import { publicEnv } from "@/lib/env";
import {
  playCardSnap,
  playDealSound,
  playMindiCaptureSound,
  playTrumpRevealSound,
  playTurnChime,
  playWinFanfare,
} from "@/lib/sound";
import { useVoiceChat } from "@/lib/useVoiceChat";
import { useFullscreen } from "@/lib/useFullscreen";
import type {
  ChatMessage,
  GameActionRequest,
  PlayerGameView,
  RoomStateResponse,
  SeatView,
  VoiceSignal,
} from "@/lib/types";

type ConnStatus = "connecting" | "connected" | "reconnecting";

interface TrickReveal {
  signature: string;
  cards: { seatIndex: number; cardCode: string }[];
  winnerSeat: number;
  capturedMindis: string[];
  trickNumber: number;
  isFinalTrick: boolean;
}

function trickSignature(
  cards: { seatIndex: number; cardCode: string }[],
  winnerSeat: number | null
): string {
  if (cards.length === 0 || winnerSeat === null) return "";
  return `${winnerSeat}:${cards.map((c) => `${c.seatIndex}-${c.cardCode}`).join(",")}`;
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[70vh] max-w-4xl items-center justify-center px-4 text-sm text-emerald-200">
          Loading table...
        </main>
      }
    >
      <RoomPageContent />
    </Suspense>
  );
}

function RoomPageContent() {
  const params = useParams<{ code: string }>();
  const roomCode = (params.code ?? "").toUpperCase();
  const router = useRouter();
  const { user, loading: authLoading, openNameModal } = useAuth();

  const [room, setRoom] = useState<RoomStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [connStatus, setConnStatus] = useState<ConnStatus>("connecting");
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadChat, setUnreadChat] = useState(0);
  const [trickReveal, setTrickReveal] = useState<TrickReveal | null>(null);

  // Start-of-game card dealing animation & Hukum reveal pulse
  const [dealing, setDealing] = useState(false);
  const [dealSeq, setDealSeq] = useState(0);
  const [hukumPulse, setHukumPulse] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Tick every 200ms while a human turn countdown deadline is active
  const activeDeadline = room?.game?.turnDeadlineEpochMs ?? null;
  useEffect(() => {
    if (!activeDeadline) return;
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, [activeDeadline]);

  // Kali Tiddi bidding / partner state (supports 1..3 partner cards for 4..8 players)
  const [bidValue, setBidValue] = useState(150);
  const [partnerSuit, setPartnerSuit] = useState<SuitCode>("S");
  const [partnerCardRank, setPartnerCardRank] = useState("A");
  const [selectedPartners, setSelectedPartners] = useState<string[]>([]);
  const [chosenTrumpSuit, setChosenTrumpSuit] = useState<SuitCode>("S");

  const stompRef = useRef<Client | null>(null);
  const chatOpenRef = useRef(false);
  const voiceHandlerRef = useRef<(signal: VoiceSignal) => void>(() => {});
  const prevTurnRef = useRef<number | null>(null);
  const prevCompletedRef = useRef(false);
  const prevTrumpRevealedRef = useRef<boolean>(false);
  const prevStatusRef = useRef<RoomStateResponse["status"] | null>(null);
  const initializedTrickRef = useRef(false);
  const lastTrickSigRef = useRef("");
  const lastDealKeyRef = useRef("");
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPlayAtRef = useRef(0);
  const dealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hukumTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissTrickReveal = useCallback(() => {
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setTrickReveal(null);
  }, []);

  const dismissDeal = useCallback(() => {
    if (dealTimerRef.current) {
      clearTimeout(dealTimerRef.current);
      dealTimerRef.current = null;
    }
    setDealing(false);
  }, []);

  // Trigger card-giving animation when a new game starts or restarts (rematch)
  useEffect(() => {
    const game = room?.game;
    const status = room?.status ?? null;
    if (!game) {
      prevStatusRef.current = status;
      return;
    }

    const isFreshDeal =
      game.trickNumber === 1 &&
      game.currentTrick.length === 0 &&
      game.lastTrick.length === 0 &&
      (game.phase === "PLAYING" ||
        game.phase === "SELECTING_TRUMP" ||
        game.phase === "BIDDING");

    const handSig = `${game.playerCount}:${game.dealerSeat}:${game.yourHand.join(",")}`;
    const transitionedIntoGame =
      prevStatusRef.current === "WAITING" || prevStatusRef.current === "COMPLETED";

    if (
      isFreshDeal &&
      handSig !== lastDealKeyRef.current &&
      (transitionedIntoGame || lastDealKeyRef.current === "")
    ) {
      lastDealKeyRef.current = handSig;
      if (dealTimerRef.current) clearTimeout(dealTimerRef.current);
      const startTimer = setTimeout(() => {
        setDealing(true);
        setDealSeq((n) => n + 1);
        playDealSound(muted, game.playerCount * 2);
      }, 0);
      const durationMs = Math.min(2200, Math.max(1450, game.playerCount * 160 + 750));
      dealTimerRef.current = setTimeout(() => {
        setDealing(false);
        dealTimerRef.current = null;
      }, durationMs);
      prevStatusRef.current = status;
      return () => clearTimeout(startTimer);
    }

    prevStatusRef.current = status;
  }, [room?.game, room?.status, muted]);

  // Pulse Hukum banner & play reveal chime when trump/hukum becomes visible
  useEffect(() => {
    const game = room?.game;
    if (!game) return;
    if (game.trumpRevealed && !prevTrumpRevealedRef.current) {
      playTrumpRevealSound(muted);
      const startTimer = setTimeout(() => setHukumPulse(true), 0);
      if (hukumTimerRef.current) clearTimeout(hukumTimerRef.current);
      hukumTimerRef.current = setTimeout(() => {
        setHukumPulse(false);
        hukumTimerRef.current = null;
      }, 1500);
      prevTrumpRevealedRef.current = true;
      return () => clearTimeout(startTimer);
    }
    prevTrumpRevealedRef.current = game.trumpRevealed;
  }, [room?.game, muted]);

  // Trigger a 2.4s real-table reveal whenever all players complete a trick
  useEffect(() => {
    const game = room?.game;
    if (!game) return;
    const pCount = game.playerCount || room?.maxPlayers || 4;
    const sig = trickSignature(game.lastTrick, game.lastTrickWinnerSeat);

    if (!initializedTrickRef.current) {
      initializedTrickRef.current = true;
      lastTrickSigRef.current = sig;
      return;
    }

    if (
      sig &&
      sig !== lastTrickSigRef.current &&
      game.lastTrick.length === pCount &&
      game.lastTrickWinnerSeat !== null
    ) {
      lastTrickSigRef.current = sig;
      const mindis = game.lastTrick
        .filter((tc) => parseCardCode(tc.cardCode).isMindi)
        .map((tc) => tc.cardCode);
      if (mindis.length > 0 && game.gameType === "MINDI") {
        playMindiCaptureSound(muted);
      }
      const isFinal = game.phase === "COMPLETED";
      const totalTricks = game.totalTricks || 13;
      const completedTrickNum = isFinal
        ? totalTricks
        : Math.max(1, game.trickNumber - 1);

      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      const reveal: TrickReveal = {
        signature: sig,
        cards: game.lastTrick,
        winnerSeat: game.lastTrickWinnerSeat,
        capturedMindis: mindis,
        trickNumber: completedTrickNum,
        isFinalTrick: isFinal,
      };
      const showTimer = setTimeout(() => {
        setTrickReveal(reveal);
      }, 0);
      revealTimerRef.current = setTimeout(() => {
        setTrickReveal(null);
        revealTimerRef.current = null;
      }, 2400);

      return () => {
        clearTimeout(showTimer);
      };
    }

    if (game.trickNumber === 1 && game.lastTrick.length === 0) {
      lastTrickSigRef.current = "";
    }
  }, [room?.game, room?.maxPlayers, muted]);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      if (dealTimerRef.current) clearTimeout(dealTimerRef.current);
      if (hukumTimerRef.current) clearTimeout(hukumTimerRef.current);
    };
  }, []);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
  }, [chatOpen]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const fullscreen = useFullscreen(showToast);

  const sendVoiceSignal = useCallback(
    (signal: Omit<VoiceSignal, "fromUsername">) => {
      const client = stompRef.current;
      if (client && client.connected && user) {
        client.publish({
          destination: `/app/rooms/${roomCode}/voice`,
          body: JSON.stringify({ ...signal, fromUsername: user.username }),
        });
      }
    },
    [roomCode, user]
  );

  const voice = useVoiceChat({
    currentUsername: user?.username ?? null,
    sendSignal: sendVoiceSignal,
    onError: showToast,
  });

  useEffect(() => {
    voiceHandlerRef.current = voice.handleIncomingSignal;
  }, [voice.handleIncomingSignal]);

  const sendChatMessage = useCallback(
    async (text: string) => {
      const client = stompRef.current;
      if (client && client.connected) {
        client.publish({
          destination: `/app/rooms/${roomCode}/chat`,
          body: JSON.stringify({ text }),
        });
        return;
      }
      try {
        const msg = await apiFetch<ChatMessage>(`/api/v1/rooms/${roomCode}/chat`, {
          method: "POST",
          body: JSON.stringify({ text }),
        });
        setChatMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
        );
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : "Could not send message.");
      }
    },
    [roomCode, showToast]
  );

  const loadRoom = useCallback(async () => {
    if (!roomCode || !user) return;
    try {
      const data = await apiFetch<RoomStateResponse>(`/api/v1/rooms/${roomCode}`);
      setRoom(data);
      setChatMessages(data.recentChat ?? []);
      setError(null);
      if (data.game?.blackThree) {
        setBidValue(data.game.blackThree.minNextBid);
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load this room."
      );
    } finally {
      setLoading(false);
    }
  }, [roomCode, user]);

  useEffect(() => {
    if (authLoading || !user || !roomCode) return;
    let active = true;
    (async () => {
      try {
        const data = await apiFetch<RoomStateResponse>(`/api/v1/rooms/${roomCode}`);
        if (!active) return;
        setRoom(data);
        setChatMessages(data.recentChat ?? []);
        setError(null);
        if (data.game?.blackThree) {
          setBidValue(data.game.blackThree.minNextBid);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiError ? err.message : "Could not load this room."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, user, roomCode]);

  const viewerSeatIndex = room?.yourSeat ?? -1;

  // Real-time WebSocket STOMP connection
  useEffect(() => {
    if (!user || !roomCode || viewerSeatIndex < 0) return;

    const token = getStoredToken();
    if (!token) return;

    const client = new Client({
      brokerURL: publicEnv.wsUrl,
      connectHeaders: {
        Authorization: `Bearer ${token}`,
      },
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      reconnectDelay: 2500,
      onConnect: () => {
        setConnStatus("connected");
        client.subscribe(`/topic/rooms/${roomCode}`, (frame) => {
          try {
            const payload = JSON.parse(frame.body) as {
              status: RoomStateResponse["status"];
              hostUserId: string;
              maxPlayers?: number;
              seats: SeatView[];
            };
            setRoom((prev) =>
              prev
                ? {
                    ...prev,
                    status: payload.status,
                    maxPlayers: payload.maxPlayers ?? prev.maxPlayers,
                    hostUserId: payload.hostUserId || prev.hostUserId,
                    seats: payload.seats,
                  }
                : prev
            );
          } catch {
            // ignore malformed frame
          }
        });

        client.subscribe(`/user/queue/rooms/${roomCode}`, (frame) => {
          try {
            const gameView = JSON.parse(frame.body) as PlayerGameView;
            setRoom((prev) =>
              prev
                ? {
                    ...prev,
                    status:
                      gameView.phase === "COMPLETED" ? "COMPLETED" : "IN_GAME",
                    game: gameView,
                  }
                : prev
            );
            if (gameView.blackThree) {
              setBidValue(gameView.blackThree.minNextBid);
            }
          } catch {
            // ignore malformed frame
          }
        });

        client.subscribe("/user/queue/errors", (frame) => {
          try {
            const err = JSON.parse(frame.body) as { message?: string };
            if (err.message) showToast(err.message);
          } catch {
            // ignore
          }
        });

        client.subscribe(`/topic/rooms/${roomCode}/chat`, (frame) => {
          try {
            const msg = JSON.parse(frame.body) as ChatMessage;
            setChatMessages((prev) =>
              prev.some((m) => m.id === msg.id) ? prev : [...prev.slice(-49), msg]
            );
            if (!chatOpenRef.current) {
              setUnreadChat((n) => n + 1);
            }
          } catch {
            // ignore
          }
        });

        client.subscribe(`/topic/rooms/${roomCode}/voice`, (frame) => {
          try {
            const sig = JSON.parse(frame.body) as VoiceSignal;
            voiceHandlerRef.current(sig);
          } catch {
            // ignore
          }
        });
        client.subscribe(`/user/queue/rooms/${roomCode}/voice`, (frame) => {
          try {
            const sig = JSON.parse(frame.body) as VoiceSignal;
            voiceHandlerRef.current(sig);
          } catch {
            // ignore
          }
        });

        loadRoom();
      },
      onWebSocketClose: () => {
        setConnStatus("reconnecting");
      },
      onStompError: () => {
        setConnStatus("reconnecting");
      },
    });

    client.activate();
    stompRef.current = client;

    return () => {
      client.deactivate();
      stompRef.current = null;
    };
  }, [user, roomCode, viewerSeatIndex, loadRoom, showToast]);

  // Sound cues on turn change & match finish
  useEffect(() => {
    const game = room?.game;
    if (!game) return;
    if (
      game.phase !== "COMPLETED" &&
      game.currentTurnSeat === game.viewerSeat &&
      prevTurnRef.current !== null &&
      prevTurnRef.current !== game.viewerSeat
    ) {
      playTurnChime(muted);
    }
    if (game.phase === "COMPLETED" && !prevCompletedRef.current) {
      playWinFanfare(muted);
    }
    prevTurnRef.current = game.currentTurnSeat;
    prevCompletedRef.current = game.phase === "COMPLETED";
  }, [room?.game, muted]);

  const sendAction = useCallback(
    async (action: GameActionRequest) => {
      if (action.type === "PLAY_CARD") {
        const now = Date.now();
        if (now - lastPlayAtRef.current < 350) return;
        lastPlayAtRef.current = now;
        playCardSnap(muted);
      }

      const client = stompRef.current;
      if (client && client.connected) {
        client.publish({
          destination: `/app/rooms/${roomCode}/action`,
          body: JSON.stringify(action),
        });
        return;
      }
      try {
        const updated = await apiFetch<RoomStateResponse>(
          `/api/v1/rooms/${roomCode}/action`,
          {
            method: "POST",
            body: JSON.stringify(action),
          }
        );
        setRoom(updated);
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : "Action failed.");
      }
    },
    [roomCode, muted, showToast]
  );

  async function roomControl(path: string, method = "POST") {
    setBusy(true);
    try {
      const updated = await apiFetch<RoomStateResponse>(
        `/api/v1/rooms/${roomCode}${path}`,
        { method }
      );
      setRoom(updated);
      if (path === "/rematch") {
        setSelectedPartners([]);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyInvite() {
    const url = `${window.location.origin}/rooms/${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showToast("Invite link copied!");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(`Room code: ${roomCode}`);
    }
  }

  const seatsByIndex = useMemo(() => {
    const map = new Map<number, SeatView>();
    room?.seats.forEach((s) => map.set(s.seatIndex, s));
    return map;
  }, [room?.seats]);

  const isHost = Boolean(user && room && user.id === room.hostUserId);
  const viewerSeat = room && room.yourSeat >= 0 ? room.yourSeat : 0;
  const maxPlayers = room?.maxPlayers || room?.game?.playerCount || 4;

  if (authLoading || loading) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-4xl items-center justify-center px-4 text-sm text-emerald-200">
        Connecting to table <span className="ml-1 font-mono font-bold">{roomCode}</span>...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4">
        <div className="w-full rounded-2xl border border-emerald-800/70 bg-slate-950/80 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Connecting to #{roomCode}...</h1>
          <p className="mt-2 text-xs text-slate-400">
            Make sure the backend server is running on {publicEnv.apiUrl}.
          </p>
        </div>
      </main>
    );
  }

  if (error || !room) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4">
        <div className="w-full rounded-2xl border border-rose-800/70 bg-slate-950/80 p-8 text-center">
          <h1 className="text-xl font-bold text-rose-300">Room Unavailable</h1>
          <p className="mt-2 text-sm text-slate-300">
            {error ?? "This room could not be found."}
          </p>
          <Link
            href="/lobby"
            className="mt-5 inline-block rounded-lg bg-amber-400 px-5 py-2 text-sm font-bold text-slate-950"
          >
            Back to Lobby
          </Link>
        </div>
      </main>
    );
  }

  // Not yet seated in waiting room -> show Join button
  if (room.yourSeat < 0 && room.status === "WAITING") {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4">
        <div className="w-full rounded-2xl border border-emerald-700/70 bg-slate-950/85 p-8 text-center">
          <p className="font-mono text-sm tracking-widest text-amber-300">
            ROOM #{room.code}
          </p>
          <h1 className="mt-2 text-2xl font-bold text-white">
            {formatGameType(room.gameType)} · {formatVariant(room.variant)}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {room.seats.length}/{maxPlayers} players seated
          </p>
          <button
            type="button"
            disabled={busy || room.seats.length >= maxPlayers}
            onClick={() => roomControl("/join")}
            className="mt-6 w-full cursor-pointer rounded-xl bg-amber-400 py-3 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
          >
            {room.seats.length >= maxPlayers
              ? `Room Full (${maxPlayers}/${maxPlayers})`
              : "Join This Table"}
          </button>
        </div>
      </main>
    );
  }

  const game = room.game;
  const isYourTurn = Boolean(
    game && game.phase !== "COMPLETED" && game.currentTurnSeat === game.viewerSeat
  );

  // =========================================================================
  // WAITING ROOM VIEW (Supports 4–8 Players + Direct Mic/Speaker Controls!)
  // =========================================================================
  if (room.status === "WAITING" || !game) {
    const isTeamMindi = room.gameType === "MINDI" && maxPlayers % 2 === 0;
    return (
      <main className="mx-auto max-w-5xl space-y-3 px-2.5 py-3 sm:space-y-6 sm:px-4 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <Link
            href="/lobby"
            className="flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white sm:gap-1.5 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Lobby
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <VoiceControls
              micEnabled={voice.micEnabled}
              speakerEnabled={voice.speakerEnabled}
              micLevel={voice.micLevel}
              peerCount={voice.voicePeers.length}
              audioBlocked={voice.audioBlocked}
              onToggleMic={voice.toggleMic}
              onToggleSpeaker={voice.toggleSpeaker}
              onLeave={voice.leaveVoice}
              onUnlockAudio={voice.unlockRemoteAudio}
            />
            <button
              type="button"
              onClick={fullscreen.toggleOrientation}
              title={fullscreen.isLandscape ? "Switch to Portrait" : "Rotate Landscape"}
              className="touch-manipulation flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-sky-300 hover:border-sky-400 sm:hidden"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={fullscreen.toggleFullscreen}
              title={fullscreen.isFullscreen ? "Exit Full Screen" : "Play Full Screen"}
              className="touch-manipulation flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 text-[11px] font-semibold text-slate-200 hover:border-amber-400 hover:text-amber-200 sm:h-auto sm:py-1"
            >
              {fullscreen.isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 text-emerald-300" />
              )}
              <span className="hidden sm:inline">
                {fullscreen.isFullscreen ? "Exit" : "Full Screen"}
              </span>
            </button>
            <span className="hidden sm:inline-flex">
              <ConnectionBadge status={connStatus} />
            </span>
          </div>
        </div>

        <div className="felt-table rounded-2xl p-3.5 sm:rounded-3xl sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-400/20 pb-3.5 sm:gap-4 sm:pb-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-200/80 sm:text-xs">
                {formatGameType(room.gameType)} · {formatVariant(room.variant)} · {maxPlayers}P
              </p>
              <div className="mt-1 flex items-center gap-2 sm:gap-3">
                <h1 className="font-mono text-2xl font-extrabold tracking-widest text-amber-300 sm:text-3xl">
                  {room.code}
                </h1>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="touch-manipulation flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300/40 bg-slate-950/50 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-slate-900 sm:px-3"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy Invite"}
                </button>
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 px-3 py-1.5 text-right sm:px-4 sm:py-2">
              <p className="text-lg font-black text-white sm:text-xl">
                {room.seats.length} / {maxPlayers}
              </p>
              <p className="text-[10px] text-emerald-200/75 sm:text-[11px]">Seats</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-6 sm:gap-3 lg:grid-cols-4">
            {Array.from({ length: maxPlayers }, (_, idx) => {
              const s = seatsByIndex.get(idx);
              const teamLabel = isTeamMindi
                ? idx % 2 === 0
                  ? "Team A"
                  : "Team B"
                : room.gameType === "MINDI"
                ? "Solo Player"
                : `Seat ${idx + 1}`;
              return (
                <div
                  key={idx}
                  className={`flex items-center justify-between rounded-xl border p-2 sm:rounded-2xl sm:p-3.5 ${
                    s
                      ? "border-emerald-300/35 bg-slate-950/65"
                      : "border-dashed border-emerald-200/25 bg-slate-950/25"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    {s ? (
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950 shadow sm:h-10 sm:w-10 sm:text-sm"
                        style={{ backgroundColor: s.avatarColor }}
                      >
                        {s.bot ? (
                          <Bot className="h-4 w-4 sm:h-5 sm:w-5" />
                        ) : (
                          s.displayName.charAt(0).toUpperCase()
                        )}
                      </span>
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-emerald-300/40 text-[11px] text-emerald-200/60 sm:h-10 sm:w-10 sm:text-xs">
                        {idx + 1}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 truncate text-xs font-semibold text-white sm:gap-1.5 sm:text-sm">
                        <span className="truncate">
                          {s ? s.displayName : "Waiting..."}
                        </span>
                        {s && s.userId === room.hostUserId && (
                          <Crown className="h-3 w-3 shrink-0 text-amber-400 sm:h-3.5 sm:w-3.5" />
                        )}
                      </p>
                      <p className="truncate text-[10px] text-emerald-200/70 sm:text-xs">
                        {teamLabel}
                        {s ? (s.connected ? " · On" : " · Retry") : ""}
                      </p>
                    </div>
                  </div>
                  {s && s.bot && isHost && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => roomControl(`/bots/${idx}`, "DELETE")}
                      title="Remove bot"
                      className="touch-manipulation shrink-0 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-950/60 hover:text-rose-300 sm:p-2"
                    >
                      <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 sm:mt-6 sm:gap-3">
            {isHost ? (
              <div className="flex flex-wrap gap-2">
                {room.seats.length < maxPlayers && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => roomControl("/bots")}
                    className="touch-manipulation flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300/40 bg-slate-950/60 px-3 py-2 text-xs font-semibold text-emerald-100 hover:bg-slate-900 disabled:opacity-50 sm:px-4 sm:py-2.5 sm:text-sm"
                  >
                    <UserPlus className="h-4 w-4" />
                    Add Bot
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || room.seats.length < maxPlayers}
                  onClick={() => roomControl("/start")}
                  className="touch-manipulation flex cursor-pointer items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg hover:bg-amber-300 disabled:opacity-50 sm:px-6 sm:py-2.5 sm:text-sm"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start {maxPlayers}P Match
                </button>
              </div>
            ) : (
              <p className="text-xs text-emerald-100/80 sm:text-sm">
                Waiting for host ({room.seats.length}/{maxPlayers}) to start...
              </p>
            )}

            <button
              type="button"
              onClick={async () => {
                await roomControl("/leave");
                router.push("/lobby");
              }}
              className="touch-manipulation cursor-pointer rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 sm:px-4"
            >
              Leave
            </button>
          </div>
        </div>
        {toast && <ToastBanner message={toast} />}
        <RoomChatPanel
          messages={chatMessages}
          currentUsername={user.username}
          open={chatOpen}
          unreadCount={unreadChat}
          onToggle={() =>
            setChatOpen((o) => {
              if (!o) setUnreadChat(0);
              return !o;
            })
          }
          onSend={sendChatMessage}
        />
      </main>
    );
  }

  // =========================================================================
  // LIVE MULTIPLAYER GAME TABLE (4–8 Players!)
  // =========================================================================
  const playerCount = game.playerCount || maxPlayers;
  const totalTricks = game.totalTricks || 13;
  const totalMindis = game.totalMindis || (game.deckCount > 1 ? 8 : 4);
  const teamMode = game.gameType === "MINDI" && game.teamMode;

  const displayingCompletedTrick = Boolean(trickReveal);
  const shownTrickCards = trickReveal ? trickReveal.cards : game.currentTrick;
  const revealWinnerSeat = trickReveal?.winnerSeat ?? null;
  const revealPoints =
    trickReveal && game.gameType === "BLACK_THREE"
      ? trickReveal.cards.reduce((sum, c) => sum + blackThreeCardPoints(c.cardCode), 0)
      : 0;

  const liveTrickPoints =
    game.gameType === "BLACK_THREE" && !displayingCompletedTrick
      ? game.currentTrick.reduce((sum, c) => sum + blackThreeCardPoints(c.cardCode), 0)
      : 0;
  const liveTrickMindis =
    game.gameType === "MINDI" && !displayingCompletedTrick
      ? game.currentTrick.filter((c) => parseCardCode(c.cardCode).isMindi)
      : [];

  const leadMeta = game.leadSuit ? SUIT_META[game.leadSuit as SuitCode] : null;
  const ownCardSet = new Set(game.yourHand);
  const legalSet = new Set(game.legalCards);
  const myTeamIndex = game.viewerSeat % 2;

  // Ordered opponent seats clockwise starting to the left of viewer
  const opponentSeats = Array.from(
    { length: playerCount - 1 },
    (_, i) => (viewerSeat + i + 1) % playerCount
  );

  const partnerSeatsSet = new Set(game.blackThree?.revealedPartnerSeats ?? []);

  // True symmetrical clockwise oval seat positions (Teen Patti / Poker style).
  // Viewer sits at 6 o'clock (bottom). In 4P & 8P Mindi, EVERY same-team player sits
  // geometrically 180° opposite their partner (A across A, B across B)!
  // In 6P alternating teams (A-B-A-B-A-B), seats alternate cleanly around the oval.
  const getOvalSeatPosition = (index: number, total: number): { left: string; top: string } => {
    const presets: Record<number, { left: string; top: string }[]> = {
      1: [{ left: "50%", top: "17%" }],
      2: [
        { left: "11%", top: "54%" },
        { left: "89%", top: "54%" },
      ],
      // 4P: YOU(6, A) <-> index 1(12, A); index 0(9, B) <-> index 2(3, B)
      3: [
        { left: "10%", top: "54%" },
        { left: "50%", top: "15%" },
        { left: "90%", top: "54%" },
      ],
      // 5P
      4: [
        { left: "10%", top: "58%" },
        { left: "28%", top: "17%" },
        { left: "72%", top: "17%" },
        { left: "90%", top: "58%" },
      ],
      // 6P: alternating A-B-A-B-A-B evenly around the oval
      5: [
        { left: "10%", top: "62%" },
        { left: "22%", top: "19%" },
        { left: "50%", top: "13%" },
        { left: "78%", top: "19%" },
        { left: "90%", top: "62%" },
      ],
      // 7P
      6: [
        { left: "10%", top: "66%" },
        { left: "15%", top: "24%" },
        { left: "36%", top: "14%" },
        { left: "64%", top: "14%" },
        { left: "85%", top: "24%" },
        { left: "90%", top: "66%" },
      ],
      // 8P: YOU(6, A) <-> index 3(12, A); index 1(9, A) <-> index 5(3, A);
      //     index 0(7:30, B) <-> index 4(1:30, B); index 2(10:30, B) <-> index 6(4:30, B)
      7: [
        { left: "10%", top: "74%" },
        { left: "9%", top: "42%" },
        { left: "27%", top: "15%" },
        { left: "50%", top: "12%" },
        { left: "73%", top: "15%" },
        { left: "91%", top: "42%" },
        { left: "90%", top: "74%" },
      ],
    };
    const arr = presets[total] ?? presets[3];
    return arr[index % arr.length];
  };

  const renderTeenPattiSeatPod = (sIdx: number, posIdx: number) => {
    const seat = seatsByIndex.get(sIdx);
    const isPartner = teamMode && sIdx % 2 === myTeamIndex;
    const isBidder = game.blackThree?.highestBidderSeat === sIdx;
    const isCalledPartner =
      partnerSeatsSet.has(sIdx) || game.blackThree?.revealedPartnerSeat === sIdx;
    const isSpeaking = Boolean(
      seat?.username && voice.speakingPeers[seat.username]
    );
    const isVoiceMuted = Boolean(
      seat?.username && voice.mutedPeers[seat.username]
    );
    const isTurn =
      game.currentTurnSeat === sIdx &&
      game.phase !== "COMPLETED" &&
      !displayingCompletedTrick;
    const pos = getOvalSeatPosition(posIdx, opponentSeats.length);
    const isRightSide = parseFloat(pos.left) > 55;

    return (
      <div
        key={`tp-${sIdx}`}
        className="land-seat-pod flex flex-col items-center"
        style={{ left: pos.left, top: pos.top }}
      >
        {/* Avatar Medallion + Overlapping Miniature Card-Back Stack */}
        <div className="relative flex items-center justify-center">
          {/* Tiny fanned face-down card stack showing remaining cards */}
          {(game.handCounts[sIdx] ?? 0) > 0 && (
            <div
              className={`pointer-events-none absolute top-1 z-0 flex items-center ${
                isRightSide ? "-left-5" : "-right-5"
              }`}
              title={`${game.handCounts[sIdx] ?? 0} cards left`}
            >
              <span className="card-back h-6 w-4 -rotate-12 rounded-[3px] border border-emerald-200/75 shadow" />
              <span className="card-back -ml-2.5 h-6 w-4 rotate-12 rounded-[3px] border border-emerald-200/75 shadow" />
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-slate-950/95 px-1 text-[8px] font-black leading-tight text-amber-300 ring-1 ring-amber-400/60">
                {game.handCounts[sIdx] ?? 0}
              </span>
            </div>
          )}

          {/* Circular Avatar Pod (emerald ring = Ally, rose ring = Opp, gold halo = Active Turn) */}
          <div
            className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full text-sm font-black text-slate-950 shadow-[0_6px_18px_rgba(0,0,0,0.65)] transition ${
              isTurn
                ? "ring-[3px] ring-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.85)] animate-turn-pulse scale-105"
                : isSpeaking
                ? "ring-[3px] ring-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.8)]"
                : isPartner
                ? "ring-[2.5px] ring-emerald-400/90"
                : teamMode
                ? "ring-[2px] ring-rose-400/75"
                : "ring-2 ring-amber-200/35"
            }`}
            style={{ backgroundColor: seat?.avatarColor ?? "#64748b" }}
          >
            {seat?.bot ? (
              <Bot className="h-5 w-5" />
            ) : (
              (seat?.displayName ?? `S${sIdx + 1}`).charAt(0).toUpperCase()
            )}
            {isVoiceMuted && !seat?.bot && (
              <span className="absolute -right-0.5 -bottom-0.5 rounded-full bg-rose-600 p-0.5 text-white ring-1 ring-slate-950">
                <MicOff className="h-2.5 w-2.5" />
              </span>
            )}
            {isTurn && (
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-1.5 py-[1px] text-[7px] font-black leading-none tracking-wider text-slate-950 shadow">
                TURN
              </span>
            )}
            {isPartner && !isTurn && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-emerald-400 px-1.5 py-[1px] text-[7px] font-black leading-none text-slate-950 shadow">
                ALLY
              </span>
            )}
            {teamMode && !isPartner && !isTurn && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-rose-500 px-1.5 py-[1px] text-[7px] font-black leading-none text-white shadow">
                OPP
              </span>
            )}
            {isBidder && !isTurn && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-1 py-[1px] text-[7px] font-black leading-none text-slate-950 shadow">
                BID
              </span>
            )}
            {isCalledPartner && !isTurn && !isBidder && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-sky-400 px-1 py-[1px] text-[7px] font-black leading-none text-slate-950 shadow">
                BHERU
              </span>
            )}
          </div>
        </div>

        {/* Sleek Dark-Glass Oval Nameplate Capsule */}
        <div
          className={`z-20 -mt-1.5 flex max-w-[104px] flex-col items-center rounded-full border px-2 py-[2px] shadow-lg backdrop-blur ${
            isTurn
              ? "border-amber-400 bg-slate-950/95"
              : isPartner
              ? "border-emerald-400/75 bg-emerald-950/90"
              : teamMode
              ? "border-rose-400/60 bg-slate-950/90"
              : "border-emerald-300/30 bg-slate-950/88"
          }`}
        >
          <span className="max-w-[84px] truncate text-[9px] font-bold leading-tight text-white">
            {seat?.displayName ?? `Seat ${sIdx + 1}`}
          </span>
          <div className="flex items-center gap-1 text-[8px] font-black leading-none">
            <span className="text-amber-200">{game.tricksWon[sIdx] ?? 0}S</span>
            {game.gameType === "MINDI" ? (
              <span className="text-emerald-300">{game.mindisWon[sIdx] ?? 0}M</span>
            ) : game.blackThree?.capturedPoints?.[sIdx] !== undefined ? (
              <span className="font-mono text-amber-300">
                {game.blackThree.capturedPoints[sIdx]}p
              </span>
            ) : null}
          </div>
        </div>

        {/* Captured Mindi mini-chips underneath nameplate */}
        {game.gameType === "MINDI" && (game.capturedMindisBySeat?.[sIdx] ?? []).length > 0 && (
          <div className="mt-0.5 flex flex-wrap justify-center gap-0.5">
            {(game.capturedMindisBySeat?.[sIdx] ?? []).map((mc, idx) => (
              <MindiChip key={`${mc}-${idx}`} code={mc} size="xs" />
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderOpponentBadge = (sIdx: number) => {
    const seat = seatsByIndex.get(sIdx);
    const isPartner = teamMode && sIdx % 2 === myTeamIndex;
    const isBidder = game.blackThree?.highestBidderSeat === sIdx;
    const isCalledPartner =
      partnerSeatsSet.has(sIdx) || game.blackThree?.revealedPartnerSeat === sIdx;
    const isSpeaking = Boolean(
      seat?.username && voice.speakingPeers[seat.username]
    );
    const isVoiceMuted = Boolean(
      seat?.username && voice.mutedPeers[seat.username]
    );

    return (
      <OpponentBadge
        key={sIdx}
        seat={seat}
        seatIndex={sIdx}
        cardCount={game.handCounts[sIdx] ?? 0}
        tricksWon={game.tricksWon[sIdx] ?? 0}
        mindisWon={game.mindisWon[sIdx] ?? 0}
        capturedMindiCodes={game.capturedMindisBySeat?.[sIdx] ?? []}
        isMindi={game.gameType === "MINDI"}
        isTurn={
          game.currentTurnSeat === sIdx &&
          game.phase !== "COMPLETED" &&
          !displayingCompletedTrick
        }
        label={isPartner ? "Ally" : teamMode ? "Opp" : undefined}
        labelTone={isPartner ? "ally" : "opp"}
        isRevealedPartner={isCalledPartner}
        isHighestBidder={isBidder}
        capturedPts={game.blackThree?.capturedPoints?.[sIdx]}
        isSpeaking={isSpeaking}
        isVoiceMuted={isVoiceMuted}
      />
    );
  };

  // Kali Tiddi partner picker helpers
  const requiredPartners = game.blackThree?.requiredPartnerCount ?? 1;
  const partnerCandidateCode = `${partnerSuit}${partnerCardRank}`;
  const minBidVal = game.blackThree?.minBid ?? 150;
  const maxBidVal = game.blackThree?.maxPoints ?? 250;

  const addPartnerCard = () => {
    if (ownCardSet.has(partnerCandidateCode)) return;
    if (selectedPartners.includes(partnerCandidateCode)) return;
    if (selectedPartners.length >= requiredPartners) return;
    setSelectedPartners((prev) => [...prev, partnerCandidateCode]);
  };

  const timerDuration = game.turnDurationSeconds ?? 15;
  const secondsLeft =
    game.phase !== "COMPLETED" && game.turnDeadlineEpochMs
      ? Math.max(0, (game.turnDeadlineEpochMs - nowMs) / 1000)
      : null;
  const activeTurnName =
    game.currentTurnSeat === viewerSeat
      ? "Your turn"
      : seatsByIndex.get(game.currentTurnSeat)?.displayName ??
        `Seat ${game.currentTurnSeat + 1}`;
  const compactTrumpMeta = game.trumpSuit
    ? SUIT_META[game.trumpSuit as SuitCode]
    : null;

  return (
    <main
      className={`land-shell mx-auto flex h-[100dvh] max-w-6xl flex-col gap-1 overflow-hidden px-1.5 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3 ${
        fullscreen.isFullscreen
          ? "fixed inset-0 z-40 w-screen max-w-none bg-[radial-gradient(circle_at_top,#064e3b_0%,#022c22_40%,#090d16_100%)] sm:h-[100dvh] sm:overflow-hidden sm:gap-2"
          : "sm:h-auto sm:min-h-[calc(100vh-3.5rem)] sm:gap-2.5 sm:overflow-visible"
      }`}
    >
      {/* Compact Top HUD (Single ultra-slim row on mobile portrait AND landscape!) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[55]"
          aria-hidden
          onClick={() => setMenuOpen(false)}
        />
      )}
      <div
        className={`land-hud relative flex shrink-0 items-center justify-between gap-1 rounded-xl border border-emerald-700/60 bg-slate-950/90 px-2 py-1 text-[11px] backdrop-blur sm:flex-wrap sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-2 sm:text-xs ${
          menuOpen ? "z-[60]" : "z-30"
        }`}
      >
        <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
          <Link
            href="/lobby"
            className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:text-white sm:p-1.5"
            title="Back to Lobby"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
          <span className="hidden font-mono font-bold text-amber-300 sm:inline land-hide">
            #{room.code}
          </span>
          <span className="shrink-0 rounded-md bg-emerald-900/90 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-100 sm:px-2.5 sm:py-1 sm:text-xs">
            T{game.trickNumber}/{totalTricks}
          </span>
          {/* Mobile Portrait & Landscape inline Hukum pill */}
          <span
            className={`mobile-or-land shrink-0 items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-black ${
              compactTrumpMeta
                ? compactTrumpMeta.badge
                : "border-dashed border-amber-300/45 bg-slate-900 text-amber-200"
            }`}
            title="Hukum / Trump"
          >
            <span>H:</span>
            {compactTrumpMeta ? (
              <span>
                {compactTrumpMeta.symbol}
                {game.gameType === "MINDI" && !game.trumpRevealed ? "*" : ""}
              </span>
            ) : (
              <span>?</span>
            )}
          </span>
          {/* Landscape-only compact inline Score pill so the stacked scoreboard can hide completely */}
          {game.gameType === "MINDI" && teamMode ? (
            <span className="land-only shrink-0 items-center gap-1 rounded-md border border-emerald-500/40 bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-black">
              <span className="text-emerald-300">
                US {game.teamMindis[myTeamIndex]}M/{game.teamTricks[myTeamIndex]}S
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-rose-300">
                OP {game.teamMindis[1 - myTeamIndex]}M/{game.teamTricks[1 - myTeamIndex]}S
              </span>
            </span>
          ) : game.blackThree ? (
            <span className="land-only shrink-0 items-center gap-1 rounded-md border border-amber-500/40 bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
              {game.blackThree.teamsCombined
                ? `BID ${game.blackThree.bidderTeamPoints}/${game.blackThree.currentHighestBid || "—"} | DEF ${game.blackThree.defenderTeamPoints}`
                : `SOLO · Bid ${game.blackThree.currentHighestBid || "—"}`}
            </span>
          ) : null}
          <span className="land-hide hidden rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 sm:inline">
            {playerCount}P
          </span>
          {leadMeta && (
            <span
              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold sm:px-2 sm:py-1 sm:text-xs ${leadMeta.badge}`}
            >
              <span className="hidden sm:inline land-hide">Lead </span>
              {leadMeta.symbol}
              <span className="hidden sm:inline land-hide"> {leadMeta.name}</span>
            </span>
          )}
          {game.removedCardsCount > 0 && (
            <span
              title={`Removed: ${game.removedCardsSummary}`}
              className="land-hide hidden rounded-lg border border-amber-500/35 bg-amber-950/50 px-2 py-1 text-[10px] font-semibold text-amber-200 lg:inline"
            >
              −{game.removedCardsCount} small ({game.gameType === "BLACK_THREE" ? "3♠ kept" : "10s kept"})
            </span>
          )}
        </div>

        <div className="relative flex shrink-0 items-center gap-1">
          <VoiceControls
            micEnabled={voice.micEnabled}
            speakerEnabled={voice.speakerEnabled}
            micLevel={voice.micLevel}
            peerCount={voice.voicePeers.length}
            audioBlocked={voice.audioBlocked}
            onToggleMic={voice.toggleMic}
            onToggleSpeaker={voice.toggleSpeaker}
            onLeave={voice.leaveVoice}
            onUnlockAudio={voice.unlockRemoteAudio}
          />
          <button
            type="button"
            onClick={() =>
              setChatOpen((o) => {
                if (!o) setUnreadChat(0);
                return !o;
              })
            }
            title="Table Chat"
            className="mobile-or-land touch-manipulation relative h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-emerald-600/50 bg-slate-900 text-amber-300 hover:text-white"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {unreadChat > 0 && (
              <span className="absolute -top-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-amber-400 px-0.5 text-[8px] font-black text-slate-950">
                {unreadChat > 9 ? "9+" : unreadChat}
              </span>
            )}
          </button>

          {/* Directly visible Full Screen button on mobile portrait, landscape, AND desktop */}
          <button
            type="button"
            onClick={fullscreen.toggleFullscreen}
            title={fullscreen.isFullscreen ? "Exit Full Screen" : "Play Full Screen"}
            aria-label={fullscreen.isFullscreen ? "Exit Full Screen" : "Play Full Screen"}
            className={`touch-manipulation flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition sm:h-auto sm:w-auto sm:p-1.5 land-icon-btn ${
              fullscreen.isFullscreen
                ? "border-amber-400 bg-amber-400/20 text-amber-200"
                : "border-emerald-500/50 bg-slate-900 text-emerald-300 hover:border-emerald-400 hover:text-white"
            }`}
          >
            {fullscreen.isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          {/* Direct Rotate button visible in phone landscape so switching back to portrait is one tap */}
          <button
            type="button"
            onClick={fullscreen.toggleOrientation}
            title={fullscreen.isLandscape ? "Switch to Portrait" : "Rotate Landscape"}
            aria-label={fullscreen.isLandscape ? "Switch to Portrait" : "Rotate Landscape"}
            className="land-only land-icon-btn touch-manipulation h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-sky-500/50 bg-slate-900 text-sky-300 hover:border-sky-400 hover:text-white"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>

          {/* Desktop inline tools */}
          <button
            type="button"
            onClick={() => setShowLastTrick((v) => !v)}
            title="Last Trick"
            className="land-hide hidden cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white sm:inline-flex"
          >
            <History className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowLog((v) => !v)}
            title="Match Log"
            className="land-hide hidden cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white sm:inline-flex"
          >
            <ScrollText className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            title={muted ? "Unmute SFX" : "Mute SFX"}
            className="land-hide hidden cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white sm:inline-flex"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
            )}
          </button>

          {/* Compact Mobile Overflow Menu (visible on portrait phones AND rotated landscape phones!) */}
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            title="More options"
            aria-label="More options"
            className="mobile-or-land touch-manipulation relative h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400"
          >
            <MoreVertical className="h-3.5 w-3.5" />
            {connStatus !== "connected" && (
              <span className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-amber-400" />
            )}
          </button>

          {menuOpen && (
            <div className="absolute top-9 right-0 z-[70] w-48 space-y-1 rounded-2xl border border-emerald-500/70 bg-slate-950 p-2 text-xs shadow-[0_16px_48px_rgba(0,0,0,0.85)]">
                <button
                  type="button"
                  onClick={() => {
                    fullscreen.toggleFullscreen();
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-100 hover:bg-slate-800"
                >
                  {fullscreen.isFullscreen ? (
                    <Minimize2 className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Maximize2 className="h-4 w-4 text-emerald-300" />
                  )}
                  {fullscreen.isFullscreen ? "Exit Full Screen" : "Full Screen"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    fullscreen.toggleOrientation();
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-100 hover:bg-slate-800"
                >
                  <RotateCw className="h-4 w-4 text-sky-300" />
                  {fullscreen.isLandscape ? "Switch to Portrait" : "Rotate Landscape"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLastTrick((v) => !v);
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-100 hover:bg-slate-800"
                >
                  <History className="h-4 w-4 text-amber-300" />
                  Last Trick
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLog((v) => !v);
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-100 hover:bg-slate-800"
                >
                  <ScrollText className="h-4 w-4 text-emerald-300" />
                  Match Log
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMuted((m) => !m);
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-100 hover:bg-slate-800"
                >
                  {muted ? (
                    <VolumeX className="h-4 w-4 text-rose-300" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-300" />
                  )}
                  {muted ? "Unmute Sound" : "Mute Sound"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openNameModal();
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-100 hover:bg-slate-800"
                >
                  <Pencil className="h-4 w-4 text-amber-300" />
                  Change Name
                </button>
                {(voice.micEnabled || voice.speakerEnabled) && (
                  <button
                    type="button"
                    onClick={() => {
                      voice.leaveVoice();
                      setMenuOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-rose-300 hover:bg-rose-950/60"
                  >
                    <WifiOff className="h-4 w-4" />
                    Leave Voice
                  </button>
                )}
                <div className="border-t border-slate-800 pt-1.5 text-center">
                  <ConnectionBadge status={connStatus} />
                </div>
              </div>
          )}

          <span className="land-hide hidden sm:inline-flex">
            <ConnectionBadge status={connStatus} compact />
          </span>
        </div>
      </div>

      {/* Prominent Hukum (Desktop) + Scoreboard Row (Hidden in short phone landscape; shown inline above!) */}
      <div className="land-hide flex shrink-0 flex-col gap-1 sm:gap-2">
        <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex">
          <HukumBanner
            trumpSuit={game.trumpSuit}
            trumpRevealed={game.trumpRevealed}
            gameType={game.gameType}
            revealPulse={hukumPulse}
          />
          {game.gameType === "MINDI" ? (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/45 bg-slate-950/85 px-3 py-1.5 text-xs font-bold">
              <span className="text-emerald-300">
                {teamMode ? "Team Mode" : "Solo Mode"}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-amber-300">{totalMindis} Mindis</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-200">{totalTricks} cards each</span>
            </div>
          ) : game.blackThree ? (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-500/45 bg-slate-950/85 px-3 py-1.5 text-xs font-bold">
              <span className="text-amber-300">
                Deck: {game.blackThree.maxPoints} pts
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-300">
                3♠ = 30 | A-10 = 10 | 5 = 5
              </span>
            </div>
          ) : null}
        </div>

        {/* High-Visibility Scoreboard (Kali Tiddi keeps points solo until Bheru reveals!) */}
        {game.gameType === "MINDI" ? (
          <MindiScoreboard
            teamMode={teamMode}
            ourTeamIndex={myTeamIndex}
            totalMindis={totalMindis}
            playerCount={playerCount}
            teamMindis={game.teamMindis}
            teamTricks={game.teamTricks}
            teamCapturedMindis={game.teamCapturedMindis}
            mindisBySeat={game.mindisWon}
            tricksBySeat={game.tricksWon}
            capturedMindisBySeat={game.capturedMindisBySeat}
            seatsByIndex={seatsByIndex}
            viewerSeat={viewerSeat}
          />
        ) : game.blackThree ? (
          <BlackThreeScoreboard
            meta={game.blackThree}
            seatsByIndex={seatsByIndex}
            viewerSeat={viewerSeat}
          />
        ) : null}
      </div>

      {/* Main Felt Arena — fills remaining exact mobile viewport height with zero scroll! */}
      <div className="felt-table land-felt relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-2 sm:rounded-[2.5rem] sm:overflow-visible sm:p-5">
        {/* Start-of-Game Card Giving Animation Overlay */}
        {dealing && (
          <DealingAnimationOverlay
            key={dealSeq}
            playerCount={playerCount}
            cardsPerPlayer={totalTricks}
            onSkip={dismissDeal}
          />
        )}

        {/* Opponent Seats Ring — Portrait Mobile & Desktop (hidden in phone landscape where seats sit clockwise around the table!) */}
        <div
          className={`land-hide shrink-0 ${
            opponentSeats.length <= 3
              ? "grid grid-cols-3 gap-1 sm:flex sm:flex-wrap sm:items-start sm:justify-center sm:gap-2.5"
              : "flex flex-wrap items-start justify-center gap-1 sm:gap-2.5"
          }`}
        >
          {opponentSeats.map(renderOpponentBadge)}
        </div>

        {/* Center Arena — Normal vertical stack on portrait/desktop, true Teen Patti oval table in phone landscape! */}
        <div className="land-arena-grid flex min-h-0 flex-1 flex-col">
          {/* Decorative wooden-rimmed oval felt surface (visible ONLY in horizontal phone mode) */}
          <div className="land-oval-table hidden" aria-hidden />

          {/* Teen Patti Circular Seat Pods positioned clockwise around the oval rail (landscape phone ONLY) */}
          <div className="land-seat-ring hidden">
            {opponentSeats.map((sIdx, posIdx) => renderTeenPattiSeatPod(sIdx, posIdx))}
          </div>

          {/* Unused legacy side holders kept empty for CSS safety */}
          <div className="land-side-col" />

          <div className="land-center-col flex min-h-0 flex-1 flex-col">
            <div className="land-top-opps" />

            {/* Center Trick Area (Balanced height on mobile + Live Points / Mindi Alert!) */}
            <div
              onClick={displayingCompletedTrick ? dismissTrickReveal : undefined}
              title={displayingCompletedTrick ? "Tap to continue immediately" : undefined}
              className={`land-trick-tray relative mx-auto my-1 flex min-h-0 w-full max-w-3xl flex-1 flex-col items-center justify-center rounded-2xl border-2 px-2 py-2 transition sm:my-3 sm:min-h-[190px] sm:flex-none sm:rounded-3xl sm:px-5 sm:py-3 ${
            displayingCompletedTrick
              ? "cursor-pointer border-amber-400 bg-slate-950/65 shadow-[0_0_32px_rgba(251,191,36,0.3)]"
              : liveTrickMindis.length > 0
              ? "border-amber-300/80 bg-emerald-950/55 animate-mindi-glow"
              : liveTrickPoints >= 20
              ? "border-amber-400/70 bg-emerald-950/50 shadow-[0_0_24px_rgba(251,191,36,0.22)]"
              : "border-emerald-200/20 bg-emerald-950/38"
          }`}
        >
          {/* Live Stakes Alert Banner inside Center Trick */}
          {!displayingCompletedTrick && liveTrickMindis.length > 0 && (
            <div className="mb-2 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 px-3 py-0.5 text-[11px] font-black uppercase tracking-wide text-slate-950 shadow-lg">
              <Flame className="h-3.5 w-3.5" />
              {liveTrickMindis.length} Mindi{liveTrickMindis.length > 1 ? "s" : ""} on Table!
              {liveTrickMindis.map((mc, idx) => (
                <span key={`${mc.seatIndex}-${mc.cardCode}-${idx}`} className="rounded bg-white px-1 font-mono">
                  10{parseCardCode(mc.cardCode).symbol}
                </span>
              ))}
            </div>
          )}
          {!displayingCompletedTrick && liveTrickPoints > 0 && (
            <div className="mb-2 flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-400/20 px-3 py-0.5 text-xs font-black text-amber-200 shadow">
              <Flame className="h-3.5 w-3.5 text-amber-300" />
              Trick Value: +{liveTrickPoints} pts
            </div>
          )}

          {/* Trick Cards Grid */}
          {shownTrickCards.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2 sm:gap-3.5">
              {shownTrickCards.map((tc, idx) => {
                const isWinCard =
                  displayingCompletedTrick && revealWinnerSeat === tc.seatIndex;
                const dimLoser =
                  displayingCompletedTrick && revealWinnerSeat !== tc.seatIndex;
                const seatName =
                  tc.seatIndex === viewerSeat
                    ? "You"
                    : seatsByIndex.get(tc.seatIndex)?.displayName?.split(" ")[0] ??
                      `S${tc.seatIndex + 1}`;
                const cardObj = parseCardCode(tc.cardCode);
                const isTrumpCard =
                  game.trumpRevealed &&
                  game.trumpSuit !== null &&
                  cardObj.suit === game.trumpSuit;

                return (
                  <div
                    key={`${tc.seatIndex}-${tc.cardCode}-${idx}`}
                    className={`relative flex flex-col items-center transition-transform duration-200 ${
                      isWinCard ? "z-10 scale-[1.06]" : ""
                    }`}
                  >
                    <div className="relative">
                      <PlayingCard
                        code={tc.cardCode}
                        size="table"
                        gameType={game.gameType}
                        isTrump={isTrumpCard}
                        highlight={isWinCard}
                        dimmed={dimLoser}
                        className="land-trick-card animate-card-in"
                      />
                      {isWinCard && (
                        <span className="absolute -top-2.5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black leading-none text-slate-950 shadow-lg">
                          WIN
                        </span>
                      )}
                    </div>
                    <span
                      className={`mt-1 max-w-[68px] truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        isWinCard
                          ? "bg-amber-400 text-slate-950"
                          : "bg-slate-950/85 text-emerald-100"
                      }`}
                    >
                      {seatName}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            game.phase === "PLAYING" && (
              <span
                className={`rounded-full border px-4 py-1.5 text-xs font-bold backdrop-blur ${
                  isYourTurn
                    ? "border-amber-300/80 bg-amber-400/20 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.28)]"
                    : "border-emerald-300/30 bg-slate-950/60 text-emerald-100"
                }`}
              >
                {isYourTurn
                  ? "Your turn to lead Trick " + game.trickNumber + "!"
                  : `${seatsByIndex.get(game.currentTurnSeat)?.displayName ?? "Player"} leads Trick ${game.trickNumber}`}
              </span>
            )
          )}

          {/* Trick Winner Celebration Banner */}
          {displayingCompletedTrick && trickReveal && (
            <div className="land-trick-banner mt-2.5 flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-amber-400/80 bg-slate-950/95 px-4 py-1.5 text-xs font-extrabold text-amber-200 shadow-2xl">
              <span>
                🏆{" "}
                {trickReveal.winnerSeat === viewerSeat
                  ? "You"
                  : seatsByIndex.get(trickReveal.winnerSeat)?.displayName?.split(" ")[0] ??
                    `Seat ${trickReveal.winnerSeat + 1}`}{" "}
                won Trick {trickReveal.trickNumber}!
              </span>
              {trickReveal.capturedMindis.length > 0 && (
                <div className="flex items-center gap-1 rounded-lg bg-emerald-600/30 px-2 py-0.5 text-emerald-200">
                  <span>MINDI!</span>
                  {trickReveal.capturedMindis.map((mc, idx) => (
                    <MindiChip key={`${mc}-${idx}`} code={mc} size="xs" />
                  ))}
                </div>
              )}
              {revealPoints > 0 && (
                <span className="rounded-lg bg-amber-400 px-2 py-0.5 text-xs font-black text-slate-950">
                  +{revealPoints} PTS
                </span>
              )}
              <span className="text-[10px] font-normal text-slate-400">
                (tap to skip)
              </span>
            </div>
          )}
        </div>
          </div>

          <div className="land-side-col" />
        </div>

        {/* Live 15-Second Turn Countdown + Phase Prompt */}
        <div className="land-timer my-1 shrink-0 sm:mb-2">
          {secondsLeft !== null && !displayingCompletedTrick && !dealing ? (
            <TurnTimerBar
              secondsLeft={secondsLeft}
              totalSeconds={timerDuration}
              isYourTurn={isYourTurn}
              activeName={
                game.phase === "SELECTING_TRUMP"
                  ? `${activeTurnName} (Hukum)`
                  : game.phase === "BIDDING"
                  ? `${activeTurnName} (Bid)`
                  : game.phase === "CALLING_PARTNER"
                  ? `${activeTurnName} (Bheru)`
                  : activeTurnName
              }
            />
          ) : (
            <div className="flex justify-center">
              <div
                className={`rounded-full border px-3 py-0.5 text-[11px] font-bold backdrop-blur sm:px-4 sm:py-1 sm:text-xs ${
                  isYourTurn
                    ? "border-amber-300 bg-amber-400/20 text-amber-200 animate-turn-pulse"
                    : "border-emerald-300/25 bg-slate-950/65 text-emerald-100"
                }`}
              >
                {game.phase === "SELECTING_TRUMP"
                  ? isYourTurn
                    ? "Choose the hidden Hukum below"
                    : "Waiting for hidden Hukum..."
                  : game.phase === "BIDDING"
                  ? isYourTurn
                    ? "Your turn to Bid or Pass"
                    : `Bidding: ${activeTurnName}`
                  : game.phase === "CALLING_PARTNER"
                  ? isYourTurn
                    ? `Choose Hukum & ${requiredPartners} partner${requiredPartners > 1 ? "s" : ""}`
                    : "Choosing Hukum & partner..."
                  : game.phase === "COMPLETED"
                  ? game.result?.summary ?? "Match Complete"
                  : isYourTurn
                  ? `Tap a glowing card (${game.legalCards.length} playable)`
                  : `Waiting for ${activeTurnName}`}
              </div>
            </div>
          )}
        </div>

        {/* Interactive Phase Panels (Hide Trump / Bidding / Partner Call — compact on mobile!) */}
        {isYourTurn && game.phase === "SELECTING_TRUMP" && (
          <div className="land-phase-panel mx-auto mb-1 flex w-full max-w-md shrink-0 flex-col items-center gap-2 rounded-2xl border-2 border-amber-400/70 bg-slate-950/95 p-2.5 shadow-xl sm:mb-3 sm:gap-3 sm:p-4">
            <p className="text-xs font-extrabold text-amber-300 sm:text-sm">
              Lock Hidden Hukum (Main Color)
            </p>
            <div className="grid w-full grid-cols-4 gap-1.5 sm:gap-2">
              {ALL_SUITS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() =>
                    sendAction({ type: "SELECT_HIDE_TRUMP", suit: s })
                  }
                  className={`cursor-pointer rounded-xl border-2 py-2 text-center transition hover:scale-105 sm:py-3 ${SUIT_META[s].badge}`}
                >
                  <div className="text-2xl leading-none sm:text-3xl">{SUIT_META[s].symbol}</div>
                  <div className="mt-0.5 text-[9px] font-bold sm:mt-1 sm:text-[10px]">{SUIT_META[s].name}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {isYourTurn && game.phase === "BIDDING" && game.blackThree && (
          <div className="land-phase-panel mx-auto mb-1 flex max-h-[44dvh] w-full max-w-md shrink-0 flex-col items-center gap-1.5 overflow-y-auto rounded-2xl border-2 border-amber-400/70 bg-slate-950/95 p-2 shadow-xl sm:mb-3 sm:max-h-none sm:gap-3 sm:overflow-visible sm:p-4">
            <div className="flex w-full items-center justify-between text-[11px] text-slate-300 sm:text-xs">
              <span>
                High:{" "}
                <strong className="text-amber-300">
                  {game.blackThree.currentHighestBid || "None"}
                </strong>
              </span>
              <span>
                Min:{" "}
                <strong className="text-white">{game.blackThree.minNextBid}</strong>{" "}
                / {maxBidVal}
              </span>
            </div>
            <div className="flex w-full items-center gap-2 sm:gap-3">
              <input
                type="range"
                min={game.blackThree.minNextBid}
                max={maxBidVal}
                step={5}
                value={Math.max(
                  game.blackThree.minNextBid,
                  Math.min(maxBidVal, Math.max(minBidVal, bidValue))
                )}
                onChange={(e) => setBidValue(Number(e.target.value))}
                className="flex-1 accent-amber-400"
              />
              <span className="w-14 rounded-lg bg-slate-900 py-1 text-center font-mono text-sm font-black text-amber-300 sm:w-16 sm:py-1.5 sm:text-base">
                {Math.max(game.blackThree.minNextBid, Math.min(maxBidVal, bidValue))}
              </span>
            </div>
            {/* Quick-tap bid step chips for effortless mobile bidding */}
            <div className="grid w-full grid-cols-4 gap-1.5">
              {[
                { label: "Min", val: game.blackThree.minNextBid },
                {
                  label: "+10",
                  val: Math.min(
                    maxBidVal,
                    Math.max(game.blackThree.minNextBid, bidValue) + 10
                  ),
                },
                {
                  label: "+20",
                  val: Math.min(
                    maxBidVal,
                    Math.max(game.blackThree.minNextBid, bidValue) + 20
                  ),
                },
                { label: "Max", val: maxBidVal },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setBidValue(chip.val)}
                  className="touch-manipulation cursor-pointer rounded-lg border border-amber-500/40 bg-slate-900 py-1 text-[11px] font-bold text-amber-200 transition active:scale-95 hover:border-amber-400 hover:bg-amber-400/15"
                >
                  {chip.label}
                </button>
              ))}
            </div>
            <div className="grid w-full grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => sendAction({ type: "PASS_BID" })}
                className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 sm:py-2 sm:text-sm"
              >
                Pass
              </button>
              <button
                type="button"
                onClick={() =>
                  sendAction({
                    type: "PLACE_BID",
                    bidAmount: Math.max(
                      game.blackThree!.minNextBid,
                      Math.min(maxBidVal, bidValue)
                    ),
                  })
                }
                className="cursor-pointer rounded-xl bg-amber-400 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300 sm:py-2 sm:text-sm"
              >
                Place Bid
              </button>
            </div>
          </div>
        )}

        {isYourTurn && game.phase === "CALLING_PARTNER" && (
          <div className="land-phase-panel mx-auto mb-1 flex max-h-[46dvh] w-full max-w-xl shrink-0 flex-col gap-1.5 overflow-y-auto rounded-2xl border-2 border-amber-400/70 bg-slate-950/95 p-2 shadow-xl sm:mb-3 sm:max-h-none sm:gap-3 sm:overflow-visible sm:p-4">
            <p className="text-center text-xs font-extrabold text-amber-300 sm:text-sm">
              Choose Hukum &amp; {requiredPartners} Partner Card
              {requiredPartners > 1 ? "s" : ""}
            </p>
            <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
              <div>
                <p className="mb-1 text-[11px] font-bold text-slate-300">
                  1. Hukum Suit (Main Color)
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {ALL_SUITS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setChosenTrumpSuit(s)}
                      className={`cursor-pointer rounded-lg border-2 py-1.5 text-center transition ${
                        chosenTrumpSuit === s
                          ? "border-amber-400 bg-amber-400/20 text-amber-200"
                          : "border-slate-700 bg-slate-900 text-slate-300"
                      }`}
                    >
                      <div className="text-xl leading-none">{SUIT_META[s].symbol}</div>
                      <div className="text-[8px]">{SUIT_META[s].colorLabel}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1 text-[11px] font-bold text-slate-300">
                  2. Partner Card{requiredPartners > 1 ? `s (${selectedPartners.length}/${requiredPartners})` : " (not in hand)"}
                </p>
                <div className="flex gap-1.5">
                  <select
                    value={partnerSuit}
                    onChange={(e) => setPartnerSuit(e.target.value as SuitCode)}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  >
                    {ALL_SUITS.map((s) => (
                      <option key={s} value={s}>
                        {SUIT_META[s].symbol} {SUIT_META[s].name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={partnerCardRank}
                    onChange={(e) => setPartnerCardRank(e.target.value)}
                    className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  >
                    {ALL_RANKS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  {requiredPartners > 1 && (
                    <button
                      type="button"
                      disabled={
                        ownCardSet.has(partnerCandidateCode) ||
                        selectedPartners.includes(partnerCandidateCode) ||
                        selectedPartners.length >= requiredPartners
                      }
                      onClick={addPartnerCard}
                      className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      Add
                    </button>
                  )}
                </div>
                {ownCardSet.has(partnerCandidateCode) && (
                  <p className="mt-1 text-[10px] text-rose-300">
                    You already hold {partnerCandidateCode} — pick another card.
                  </p>
                )}
                {requiredPartners > 1 && selectedPartners.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedPartners.map((code) => {
                      const p = parseCardCode(code);
                      return (
                        <span
                          key={code}
                          className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-xs font-black text-slate-950"
                        >
                          <span className={p.isRed ? "text-rose-600" : "text-slate-950"}>
                            {p.rank}
                            {p.symbol}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPartners((prev) => prev.filter((c) => c !== code))
                            }
                            className="cursor-pointer text-slate-500 hover:text-rose-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={
                requiredPartners === 1
                  ? ownCardSet.has(partnerCandidateCode)
                  : selectedPartners.length !== requiredPartners
              }
              onClick={() => {
                const finalPartners =
                  requiredPartners === 1 ? [partnerCandidateCode] : selectedPartners;
                sendAction({
                  type: "SELECT_TRUMP_AND_PARTNER",
                  suit: chosenTrumpSuit,
                  partnerCardCode: finalPartners[0],
                  partnerCardCodes: finalPartners,
                });
              }}
              className="w-full cursor-pointer rounded-xl bg-amber-400 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300 disabled:opacity-45"
            >
              Confirm Hukum ({SUIT_META[chosenTrumpSuit].symbol}) &amp; Partner
              {requiredPartners > 1
                ? `s (${selectedPartners.length}/${requiredPartners})`
                : ` (${partnerCandidateCode})`}
            </button>
          </div>
        )}

        {/* South Player Hand — Zero-Scroll 2-Row Grid on Mobile Portrait (>7 cards), Single Fan on Landscape/Desktop! */}
        <div className="shrink-0 space-y-1">
          <div className="hand-scroll land-hand-wrap flex items-center justify-center overflow-x-auto px-0.5 pt-1 pb-0.5 sm:overflow-visible sm:px-2 sm:pt-3 sm:pb-1.5">
            <div
              className={`land-hand-grid ${
                game.yourHand.length > 7
                  ? "flex flex-wrap items-center justify-center gap-[3px] sm:flex-nowrap sm:items-end sm:gap-0 sm:-space-x-4 md:-space-x-3"
                  : "flex items-end justify-center gap-[3px] sm:gap-0 sm:-space-x-3"
              }`}
            >
              {game.yourHand.map((code, idx) => {
                const canPlay =
                  !dealing &&
                  !displayingCompletedTrick &&
                  game.phase === "PLAYING" &&
                  isYourTurn &&
                  legalSet.has(code);
                const dimmed =
                  !dealing &&
                  !displayingCompletedTrick &&
                  game.phase === "PLAYING" &&
                  isYourTurn &&
                  !legalSet.has(code);
                const cardObj = parseCardCode(code);
                const isTrumpCard =
                  game.trumpSuit !== null && cardObj.suit === game.trumpSuit;

                return (
                  <PlayingCard
                    key={`${code}-${idx}-${dealSeq}`}
                    code={code}
                    size="md"
                    gameType={game.gameType}
                    isTrump={isTrumpCard}
                    playable={canPlay}
                    dimmed={dimmed}
                    highlight={canPlay}
                    onClick={() =>
                      sendAction({ type: "PLAY_CARD", cardCode: code })
                    }
                    className={`land-hand-card hover:z-30 ${dealSeq > 0 && dealing ? "animate-hand-deal" : ""}`}
                    style={
                      dealing
                        ? { animationDelay: `${Math.min(idx * 55, 780)}ms` }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          </div>

          {/* High-Visibility Self Score Bar (tap name to rename anytime!) */}
          <div
            className={`land-self-bar flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] transition sm:px-3 sm:py-1.5 sm:text-xs ${
              isYourTurn && !displayingCompletedTrick && !dealing
                ? "border-amber-400/90 bg-amber-950/55 shadow-[0_0_16px_rgba(251,191,36,0.25)]"
                : teamMode
                ? "border-emerald-400/65 bg-emerald-950/75"
                : "border-emerald-500/35 bg-slate-950/80"
            }`}
          >
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <span
                className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-slate-950 sm:h-6 sm:w-6 sm:text-[10px] ${
                  voice.speakingPeers[user.username]
                    ? "ring-2 ring-emerald-400"
                    : isYourTurn
                    ? "ring-2 ring-amber-400"
                    : teamMode
                    ? "ring-2 ring-emerald-400/80"
                    : "ring-1 ring-amber-200/40"
                }`}
                style={{
                  backgroundColor:
                    seatsByIndex.get(viewerSeat)?.avatarColor ??
                    user.avatarColor ??
                    "#10b981",
                }}
              >
                {(
                  seatsByIndex.get(viewerSeat)?.displayName ?? user.displayName
                )
                  .charAt(0)
                  .toUpperCase()}
                {voice.micEnabled && (
                  <span className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-1 ring-slate-950" />
                )}
              </span>
              <button
                type="button"
                onClick={openNameModal}
                title="Change your player name"
                className="flex min-w-0 cursor-pointer items-center gap-1 font-bold text-white hover:text-amber-300"
              >
                <span className="max-w-[92px] truncate sm:max-w-[160px]">
                  {seatsByIndex.get(viewerSeat)?.displayName ?? user.displayName}
                </span>
                <Pencil className="h-2.5 w-2.5 shrink-0 text-amber-300/80" />
              </button>
              <span className="shrink-0 rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 sm:px-2 sm:text-xs">
                {game.tricksWon[viewerSeat] ?? 0}S
              </span>
              {game.gameType === "MINDI" ? (
                <div className="flex shrink-0 items-center gap-1">
                  <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-black text-white sm:px-2 sm:text-xs">
                    {game.mindisWon[viewerSeat] ?? 0}M
                  </span>
                  {(game.capturedMindisBySeat?.[viewerSeat] ?? []).map((mc, idx) => (
                    <MindiChip key={`${mc}-${idx}`} code={mc} size="xs" />
                  ))}
                </div>
              ) : game.blackThree ? (
                <span className="shrink-0 rounded-md bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950 shadow sm:text-xs">
                  {game.blackThree.capturedPoints?.[viewerSeat] ?? 0}p
                </span>
              ) : null}
            </div>
            {/* Inline Turn Timer inside Self Bar in phone landscape (saves ~28px vertically!) */}
            <div className="land-inline-timer">
              {secondsLeft !== null && !displayingCompletedTrick && !dealing ? (
                <div className="w-full">
                  <TurnTimerBar
                    secondsLeft={secondsLeft}
                    totalSeconds={timerDuration}
                    isYourTurn={isYourTurn}
                    activeName={
                      game.phase === "SELECTING_TRUMP"
                        ? `${activeTurnName} (Hukum)`
                        : game.phase === "BIDDING"
                        ? `${activeTurnName} (Bid)`
                        : game.phase === "CALLING_PARTNER"
                        ? `${activeTurnName} (Bheru)`
                        : activeTurnName
                    }
                  />
                </div>
              ) : (
                <span className="mx-auto truncate text-[10px] font-bold text-amber-200">
                  {isYourTurn ? "Your turn!" : `Waiting: ${activeTurnName}`}
                </span>
              )}
            </div>
            <span className="shrink-0 text-[10px] font-medium text-emerald-200/75 sm:text-[11px]">
              <span className="hidden sm:inline">Auto-sorted · </span>
              {game.yourHand.length}c
            </span>
          </div>
        </div>
      </div>

      {/* Last Trick Popover (overlay with tap-outside backdrop on mobile) */}
      {showLastTrick && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] sm:hidden"
            onClick={() => setShowLastTrick(false)}
          />
          <div className="fixed inset-x-2 bottom-2 z-50 rounded-xl border border-emerald-700/80 bg-slate-950/95 p-3 text-xs shadow-2xl sm:static sm:inset-auto sm:z-auto sm:bg-slate-950/90">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-emerald-300">
                Last Trick
                {game.lastTrickWinnerSeat !== null &&
                  ` — Won by ${
                    seatsByIndex.get(game.lastTrickWinnerSeat)?.displayName ??
                    "Seat " + (game.lastTrickWinnerSeat + 1)
                  }`}
              </span>
              <button
                type="button"
                onClick={() => setShowLastTrick(false)}
                className="cursor-pointer rounded-md px-2 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                Close
              </button>
            </div>
            {game.lastTrick.length === 0 ? (
              <p className="text-slate-400">No completed tricks yet.</p>
            ) : (
              <div className="flex flex-wrap justify-center gap-2.5 sm:justify-start">
                {game.lastTrick.map((tc, idx) => (
                  <div key={`${tc.seatIndex}-${tc.cardCode}-${idx}`} className="text-center">
                    <PlayingCard code={tc.cardCode} size="sm" gameType={game.gameType} />
                    <p className="mt-1 max-w-[52px] truncate text-[10px] text-slate-300">
                      {seatsByIndex.get(tc.seatIndex)?.displayName?.split(" ")[0] ?? `S${tc.seatIndex + 1}`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Event Log Drawer (overlay with tap-outside backdrop on mobile) */}
      {showLog && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] sm:hidden"
            onClick={() => setShowLog(false)}
          />
          <div className="fixed inset-x-2 bottom-2 z-50 max-h-[min(220px,50dvh)] overflow-y-auto rounded-xl border border-slate-700 bg-slate-950/95 p-3 text-xs shadow-2xl sm:static sm:inset-auto sm:z-auto sm:max-h-44 sm:bg-slate-950/90">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-semibold text-amber-300">Match Log</span>
              <button
                type="button"
                onClick={() => setShowLog(false)}
                className="cursor-pointer rounded-md px-2 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                Close
              </button>
            </div>
            <ul className="space-y-1 text-slate-300">
              {[...game.eventLog].reverse().map((line, i) => (
                <li key={i} className="border-b border-slate-800/60 pb-1 last:border-0">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {/* Game Over Modal */}
      {game.phase === "COMPLETED" && game.result && !displayingCompletedTrick && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-amber-400/75 bg-slate-950 p-4 shadow-[0_24px_70px_rgba(0,0,0,0.85)] sm:p-6">
            <div className="text-center">
              <p className="text-xs font-extrabold uppercase tracking-widest text-amber-400">
                {game.result.kot ? "LEGENDARY KOT SWEEP!" : "Match Complete"}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-white">
                {game.result.summary}
              </h2>
            </div>

            <div className="mt-5 max-h-72 space-y-2 overflow-y-auto pr-1">
              {game.result.seats.map((sr) => {
                const s = seatsByIndex.get(sr.seatIndex);
                return (
                  <div
                    key={sr.seatIndex}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-sm ${
                      sr.won
                        ? "border-emerald-500/60 bg-emerald-950/60"
                        : "border-slate-800 bg-slate-900/70"
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {s?.displayName ?? `Seat ${sr.seatIndex + 1}`}
                        {sr.won && (
                          <span className="ml-2 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            WIN
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {sr.team} · {sr.tricksWon} Shar
                        {game.gameType === "MINDI" ? ` · ${sr.mindisWon} Mindis` : ""}
                      </p>
                    </div>
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-base font-black text-amber-300">
                      {sr.score >= 0 ? `+${sr.score}` : sr.score}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex gap-2">
              {isHost && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => roomControl("/rematch")}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  Rematch
                </button>
              )}
              <Link
                href="/history"
                className="flex flex-1 items-center justify-center rounded-xl border border-emerald-600/60 bg-emerald-950/60 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-900/60"
              >
                History
              </Link>
              <Link
                href="/lobby"
                className="flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Lobby
              </Link>
            </div>
          </div>
        </div>
      )}

      {toast && <ToastBanner message={toast} />}
      <RoomChatPanel
        messages={chatMessages}
        currentUsername={user.username}
        open={chatOpen}
        unreadCount={unreadChat}
        hideFabOnMobile
        onToggle={() =>
          setChatOpen((o) => {
            if (!o) setUnreadChat(0);
            return !o;
          })
        }
        onSend={sendChatMessage}
      />
    </main>
  );
}

function ConnectionBadge({
  status,
  compact = false,
}: {
  status: ConnStatus;
  compact?: boolean;
}) {
  const styles =
    status === "connected"
      ? "border-emerald-700/60 bg-emerald-950/70 text-emerald-300"
      : "border-amber-600/60 bg-amber-950/70 text-amber-300";
  const label =
    status === "connected"
      ? "Live"
      : status === "reconnecting"
      ? "Reconnecting..."
      : "Connecting...";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles}`}
    >
      {status === "connected" ? (
        <Wifi className="h-3 w-3" />
      ) : (
        <WifiOff className="h-3 w-3" />
      )}
      {!compact && label}
    </span>
  );
}

function OpponentBadge({
  seat,
  seatIndex,
  cardCount,
  tricksWon,
  mindisWon = 0,
  capturedMindiCodes = [],
  isMindi = false,
  isTurn,
  label,
  labelTone = "ally",
  isRevealedPartner,
  isHighestBidder,
  capturedPts,
  isSpeaking = false,
  isVoiceMuted = false,
}: {
  seat?: SeatView;
  seatIndex: number;
  cardCount: number;
  tricksWon: number;
  mindisWon?: number;
  capturedMindiCodes?: string[];
  isMindi?: boolean;
  isTurn: boolean;
  label?: string;
  labelTone?: "ally" | "opp";
  isRevealedPartner?: boolean;
  isHighestBidder?: boolean;
  capturedPts?: number;
  isSpeaking?: boolean;
  isVoiceMuted?: boolean;
}) {
  return (
    <div
      className={`land-opp-badge flex min-w-0 max-w-full flex-col gap-0.5 rounded-xl border-2 px-1.5 py-1 backdrop-blur transition sm:shrink-0 sm:min-w-[128px] sm:max-w-[180px] sm:gap-1 sm:rounded-2xl sm:px-2.5 sm:py-1.5 ${
        isTurn
          ? "border-amber-400 bg-amber-400/20 animate-turn-pulse"
          : isSpeaking
          ? "border-emerald-400 bg-emerald-500/20 ring-2 ring-emerald-400/60"
          : "border-emerald-200/25 bg-slate-950/75"
      }`}
    >
      <div className="flex items-center gap-1 sm:gap-2">
        <span
          className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-slate-950 sm:h-7 sm:w-7 sm:text-xs ${
            isSpeaking ? "ring-2 ring-emerald-400" : ""
          }`}
          style={{ backgroundColor: seat?.avatarColor ?? "#64748b" }}
        >
          {seat?.bot ? (
            <Bot className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          ) : (
            (seat?.displayName ?? `S${seatIndex + 1}`).charAt(0).toUpperCase()
          )}
          {isVoiceMuted && !seat?.bot && (
            <span className="absolute -right-1 -bottom-1 rounded-full bg-rose-600 p-0.5 text-white">
              <MicOff className="h-2.5 w-2.5" />
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 truncate text-[10px] font-bold text-white sm:text-xs">
            {isTurn && (
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300 animate-ping"
                aria-hidden
              />
            )}
            <span className="truncate">{seat?.displayName ?? `Seat ${seatIndex + 1}`}</span>
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-0.5 text-[9px] sm:gap-1 sm:text-[10px]">
            <span className="rounded bg-slate-800 px-1 py-0.5 font-semibold leading-none text-slate-200">
              {cardCount}c
            </span>
            <span className="rounded bg-slate-800 px-1 py-0.5 font-bold leading-none text-amber-200">
              {tricksWon}S
            </span>
            {isMindi ? (
              <span className="rounded bg-emerald-600 px-1 py-0.5 font-black leading-none text-white sm:px-1.5">
                {mindisWon}M
              </span>
            ) : capturedPts !== undefined ? (
              <span className="rounded bg-amber-400 px-1 py-0.5 font-mono font-black leading-none text-slate-950 sm:px-1.5">
                {capturedPts}p
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Exact Mindi mini-cards captured by THIS player (high-contrast ivory chips!) */}
      {isMindi && capturedMindiCodes.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {capturedMindiCodes.map((mc, idx) => (
            <MindiChip key={`${mc}-${idx}`} code={mc} size="xs" />
          ))}
        </div>
      )}

      {/* Role badges */}
      {(label || isHighestBidder || isRevealedPartner) && (
        <div className="land-hide flex flex-wrap gap-1">
          {label && (
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                labelTone === "ally"
                  ? "bg-emerald-700/75 text-emerald-100"
                  : "bg-rose-900/75 text-rose-200"
              }`}
            >
              {label}
            </span>
          )}
          {isHighestBidder && (
            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
              Bidder
            </span>
          )}
          {isRevealedPartner && (
            <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
              Partner
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function ToastBanner({ message }: { message: string }) {
  return (
    <div className="pointer-events-none fixed top-14 left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 truncate rounded-xl border border-amber-400/60 bg-slate-950/95 px-4 py-2 text-xs font-semibold text-amber-200 shadow-2xl sm:top-auto sm:bottom-4">
      {message}
    </div>
  );
}
