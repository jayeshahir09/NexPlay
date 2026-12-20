"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceSignal } from "@/lib/types";

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

interface UseVoiceChatArgs {
  currentUsername: string | null;
  sendSignal: (signal: Omit<VoiceSignal, "fromUsername">) => void;
  onError: (msg: string) => void;
}

/**
 * Peer-to-peer WebRTC audio mesh for up to 8 players over STOMP signaling.
 *
 * Key behavior:
 * - Microphone OFF by default; enabling Mic starts recording & transmitting your voice live.
 * - Speaker OFF by default (or independently toggleable); enabling Speaker plays remote players'
 *   voice audio — even if your own microphone is OFF (listen-only mode works without mic permission!).
 * - Disabling both Mic and Speaker cleanly disconnects voice and stops the mic track.
 * - Uses deterministic offerer tie-breaking + pending ICE candidate queue for reliable 5–8 player meshes.
 */
export function useVoiceChat({ currentUsername, sendSignal, onError }: UseVoiceChatArgs) {
  const [micEnabled, setMicEnabled] = useState(false);
  const [speakerEnabled, setSpeakerEnabled] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [voicePeers, setVoicePeers] = useState<string[]>([]);
  const [mutedPeers, setMutedPeers] = useState<Record<string, boolean>>({});
  const [speakingPeers, setSpeakingPeers] = useState<Record<string, boolean>>({});
  const [audioBlocked, setAudioBlocked] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const audiosRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const analysersRef = useRef<Map<string, { ctx: AudioContext; raf: number }>>(new Map());

  const micEnabledRef = useRef(false);
  const speakerEnabledRef = useRef(false);
  const inVoiceRef = useRef(false);
  const currentUsernameRef = useRef<string | null>(currentUsername);

  useEffect(() => {
    currentUsernameRef.current = currentUsername;
  }, [currentUsername]);

  const active = micEnabled || speakerEnabled;

  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);

  useEffect(() => {
    speakerEnabledRef.current = speakerEnabled;
    audiosRef.current.forEach((audio) => {
      audio.muted = !speakerEnabled;
      audio.volume = 1.0;
      if (speakerEnabled) {
        audio.play().then(() => setAudioBlocked(false)).catch(() => {
          setAudioBlocked(true);
        });
      }
    });
  }, [speakerEnabled]);

  useEffect(() => {
    inVoiceRef.current = active;
  }, [active]);

  const stopAnalyser = useCallback((username: string) => {
    const entry = analysersRef.current.get(username);
    if (entry) {
      cancelAnimationFrame(entry.raf);
      entry.ctx.close().catch(() => {});
      analysersRef.current.delete(username);
    }
    setSpeakingPeers((prev) => {
      if (!prev[username]) return prev;
      const next = { ...prev };
      delete next[username];
      return next;
    });
    if (username === currentUsernameRef.current) {
      setMicLevel(0);
    }
  }, []);

  const attachSpeakingMonitor = useCallback(
    (username: string, stream: MediaStream, isSelf: boolean) => {
      stopAnalyser(username);
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        const ctx = new AudioCtor();
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        let raf = 0;
        let lastLevelUpdate = 0;
        const tick = (ts: number) => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const talking = avg > 14;
          setSpeakingPeers((prev) =>
            prev[username] === talking ? prev : { ...prev, [username]: talking }
          );
          if (isSelf && ts - lastLevelUpdate > 65) {
            lastLevelUpdate = ts;
            setMicLevel(Math.min(100, Math.round((avg / 60) * 100)));
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        analysersRef.current.set(username, { ctx, raf });
      } catch {
        // ignore if AudioContext blocked
      }
    },
    [stopAnalyser]
  );

  const unlockRemoteAudio = useCallback(() => {
    audiosRef.current.forEach((audio) => {
      audio.muted = !speakerEnabledRef.current;
      audio.volume = 1.0;
      audio.play().then(() => setAudioBlocked(false)).catch(() => {});
    });
  }, []);

  const closePeer = useCallback(
    (peerUsername: string) => {
      const pc = peersRef.current.get(peerUsername);
      if (pc) {
        pc.close();
        peersRef.current.delete(peerUsername);
      }
      pendingIceRef.current.delete(peerUsername);
      const audio = audiosRef.current.get(peerUsername);
      if (audio) {
        audio.srcObject = null;
        audio.remove();
        audiosRef.current.delete(peerUsername);
      }
      stopAnalyser(peerUsername);
      setVoicePeers((prev) => prev.filter((u) => u !== peerUsername));
    },
    [stopAnalyser]
  );

  const flushPendingIce = useCallback(async (peerUsername: string, pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current.get(peerUsername);
    if (!queue || queue.length === 0) return;
    pendingIceRef.current.delete(peerUsername);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale candidate
      }
    }
  }, []);

  const sendOfferToPeer = useCallback(
    async (peerUsername: string, pc: RTCPeerConnection) => {
      try {
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        sendSignal({
          type: "OFFER",
          toUsername: peerUsername,
          payload: offer,
        });
      } catch {
        // ignore offer race
      }
    },
    [sendSignal]
  );

  const createPeerConnection = useCallback(
    (peerUsername: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerUsername);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peersRef.current.set(peerUsername, pc);

      // Always allocate an audio transceiver so receive-only Speaker mode works immediately
      const localTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
      if (localTrack && localStreamRef.current) {
        pc.addTrack(localTrack, localStreamRef.current);
      } else {
        try {
          pc.addTransceiver("audio", { direction: "recvonly" });
        } catch {
          // fallback for older browsers
        }
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendSignal({
            type: "ICE_CANDIDATE",
            toUsername: peerUsername,
            payload: e.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (e) => {
        const remoteStream = e.streams[0] ?? new MediaStream([e.track]);
        let audio = audiosRef.current.get(peerUsername);
        if (!audio) {
          audio = document.createElement("audio");
          audio.autoplay = true;
          audio.volume = 1.0;
          audio.muted = !speakerEnabledRef.current;
          audio.setAttribute("playsinline", "true");
          document.body.appendChild(audio);
          audiosRef.current.set(peerUsername, audio);
        }
        audio.srcObject = remoteStream;
        audio.muted = !speakerEnabledRef.current;
        if (speakerEnabledRef.current) {
          audio.play().then(() => setAudioBlocked(false)).catch(() => {
            setAudioBlocked(true);
            onError("Tap Speaker again to allow live voice audio playback.");
          });
        }
        attachSpeakingMonitor(peerUsername, remoteStream, false);
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          closePeer(peerUsername);
        }
      };

      setVoicePeers((prev) =>
        prev.includes(peerUsername) ? prev : [...prev, peerUsername]
      );
      return pc;
    },
    [sendSignal, attachSpeakingMonitor, closePeer, onError]
  );

  const attachLocalTrackToAllPeers = useCallback(async () => {
    const stream = localStreamRef.current;
    const track = stream?.getAudioTracks()[0] ?? null;
    if (!stream || !track) return;

    for (const [peerUsername, pc] of peersRef.current.entries()) {
      try {
        const audioSender = pc.getSenders().find((s) => s.track?.kind === "audio" || (!s.track));
        if (audioSender) {
          await audioSender.replaceTrack(track);
          // Ensure transceiver direction allows sending
          const trans = pc.getTransceivers().find((t) => t.sender === audioSender);
          if (trans && trans.direction !== "sendrecv") {
            trans.direction = "sendrecv";
          }
        } else {
          pc.addTrack(track, stream);
        }
        await sendOfferToPeer(peerUsername, pc);
      } catch {
        // ignore peer renegotiation failure
      }
    }
  }, [sendOfferToPeer]);

  const stopMicCapture = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        t.enabled = false;
        t.stop();
      });
      localStreamRef.current = null;
    }
    if (currentUsernameRef.current) {
      stopAnalyser(currentUsernameRef.current);
    }
    setMicLevel(0);
    // Replace sent track with null on existing peers so they stop receiving mic audio
    peersRef.current.forEach((pc) => {
      pc.getSenders().forEach((sender) => {
        if (sender.track?.kind === "audio") {
          sender.replaceTrack(null).catch(() => {});
        }
      });
    });
  }, [stopAnalyser]);

  const leaveVoice = useCallback(() => {
    sendSignal({ type: "VOICE_LEAVE" });
    Array.from(peersRef.current.keys()).forEach((u) => closePeer(u));
    stopMicCapture();
    setMicEnabled(false);
    setSpeakerEnabled(false);
    setAudioBlocked(false);
    setVoicePeers([]);
  }, [sendSignal, closePeer, stopMicCapture]);

  const toggleMic = useCallback(async () => {
    if (!currentUsernameRef.current) return;

    if (micEnabledRef.current) {
      // Turn Microphone OFF (stops recording immediately)
      stopMicCapture();
      setMicEnabled(false);
      sendSignal({ type: "VOICE_MUTE", muted: true });
      if (!speakerEnabledRef.current) {
        sendSignal({ type: "VOICE_LEAVE" });
        Array.from(peersRef.current.keys()).forEach((u) => closePeer(u));
        setVoicePeers([]);
      }
      return;
    }

    // Turn Microphone ON (start recording & broadcasting)
    if (!navigator.mediaDevices?.getUserMedia) {
      onError("Microphone requires HTTPS (or localhost) and a modern browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      setMicEnabled(true);
      micEnabledRef.current = true;
      inVoiceRef.current = true;
      attachSpeakingMonitor(currentUsernameRef.current, stream, true);

      if (peersRef.current.size > 0) {
        await attachLocalTrackToAllPeers();
        sendSignal({ type: "VOICE_MUTE", muted: false });
      } else {
        sendSignal({ type: "VOICE_JOIN", muted: false });
      }
      unlockRemoteAudio();
    } catch {
      onError("Microphone permission denied. Allow mic access in browser settings.");
    }
  }, [stopMicCapture, sendSignal, closePeer, attachSpeakingMonitor, attachLocalTrackToAllPeers, unlockRemoteAudio, onError]);

  const toggleSpeaker = useCallback(() => {
    if (!currentUsernameRef.current) return;

    if (speakerEnabledRef.current) {
      // Turn Speaker OFF (mute all incoming audio immediately)
      speakerEnabledRef.current = false;
      setSpeakerEnabled(false);
      setAudioBlocked(false);
      audiosRef.current.forEach((audio) => {
        audio.muted = true;
      });
      if (!micEnabledRef.current) {
        sendSignal({ type: "VOICE_LEAVE" });
        Array.from(peersRef.current.keys()).forEach((u) => closePeer(u));
        setVoicePeers([]);
      }
      return;
    }

    // Turn Speaker ON (unmute & connect listen-only even if Mic is OFF!)
    speakerEnabledRef.current = true;
    setSpeakerEnabled(true);
    inVoiceRef.current = true;
    unlockRemoteAudio();

    if (peersRef.current.size === 0) {
      sendSignal({ type: "VOICE_JOIN", muted: !micEnabledRef.current });
    }
  }, [sendSignal, closePeer, unlockRemoteAudio]);

  // Also support one-click "Join Voice" (enables both Mic + Speaker)
  const joinVoice = useCallback(async () => {
    if (!speakerEnabledRef.current) {
      speakerEnabledRef.current = true;
      setSpeakerEnabled(true);
    }
    if (!micEnabledRef.current) {
      await toggleMic();
    } else {
      unlockRemoteAudio();
    }
  }, [toggleMic, unlockRemoteAudio]);

  const handleIncomingSignal = useCallback(
    async (signal: VoiceSignal) => {
      const me = currentUsernameRef.current;
      if (!me || signal.fromUsername === me) return;

      if (signal.type === "VOICE_LEAVE") {
        closePeer(signal.fromUsername);
        return;
      }

      if (signal.type === "VOICE_MUTE") {
        setMutedPeers((prev) => ({
          ...prev,
          [signal.fromUsername]: Boolean(signal.muted),
        }));
        return;
      }

      // Track muted status even before we open speaker/mic
      if (signal.type === "VOICE_JOIN" || signal.type === "VOICE_STATE") {
        setMutedPeers((prev) => ({
          ...prev,
          [signal.fromUsername]: Boolean(signal.muted),
        }));
      }

      // Only connect WebRTC peers when user has Mic OR Speaker enabled
      if (!inVoiceRef.current) return;

      if (signal.type === "VOICE_JOIN") {
        // Announce our own presence so late joiners know we are already listening/speaking
        sendSignal({
          type: "VOICE_STATE",
          toUsername: signal.fromUsername,
          muted: !micEnabledRef.current,
        });
        const pc = createPeerConnection(signal.fromUsername);
        await sendOfferToPeer(signal.fromUsername, pc);
        return;
      }

      if (signal.type === "VOICE_STATE") {
        // Deterministic offerer tie-break avoids glare when 5–8 players join simultaneously
        const existing = peersRef.current.get(signal.fromUsername);
        if (!existing) {
          const pc = createPeerConnection(signal.fromUsername);
          if (me.localeCompare(signal.fromUsername) < 0) {
            await sendOfferToPeer(signal.fromUsername, pc);
          }
        }
        return;
      }

      if (signal.type === "OFFER" && signal.payload) {
        try {
          const pc = createPeerConnection(signal.fromUsername);
          if (pc.signalingState === "have-local-offer") {
            const isPolite = me.localeCompare(signal.fromUsername) > 0;
            if (!isPolite) {
              return;
            }
            await pc.setLocalDescription({ type: "rollback" });
          }
          await pc.setRemoteDescription(
            new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit)
          );
          await flushPendingIce(signal.fromUsername, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal({
            type: "ANSWER",
            toUsername: signal.fromUsername,
            payload: answer,
          });
        } catch {
          // ignore invalid SDP
        }
        return;
      }

      if (signal.type === "ANSWER" && signal.payload) {
        const pc = peersRef.current.get(signal.fromUsername);
        if (pc) {
          try {
            await pc.setRemoteDescription(
              new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit)
            );
            await flushPendingIce(signal.fromUsername, pc);
          } catch {
            // ignore
          }
        }
        return;
      }

      if (signal.type === "ICE_CANDIDATE" && signal.payload) {
        const candidateInit = signal.payload as RTCIceCandidateInit;
        const pc = peersRef.current.get(signal.fromUsername);
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
          } catch {
            // ignore stale candidate
          }
        } else {
          const queue = pendingIceRef.current.get(signal.fromUsername) ?? [];
          queue.push(candidateInit);
          pendingIceRef.current.set(signal.fromUsername, queue);
        }
      }
    },
    [closePeer, createPeerConnection, flushPendingIce, sendOfferToPeer, sendSignal]
  );

  // Cleanup all mic tracks, peer connections, and audio elements on unmount
  useEffect(() => {
    const peers = peersRef.current;
    const audios = audiosRef.current;
    const analysers = analysersRef.current;
    return () => {
      peers.forEach((pc) => pc.close());
      peers.clear();
      audios.forEach((audio) => {
        audio.srcObject = null;
        audio.remove();
      });
      audios.clear();
      analysers.forEach((entry) => {
        cancelAnimationFrame(entry.raf);
        entry.ctx.close().catch(() => {});
      });
      analysers.clear();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  return {
    inVoice: active,
    micEnabled,
    speakerEnabled,
    micMuted: !micEnabled,
    speakerMuted: !speakerEnabled,
    micLevel,
    audioBlocked,
    voicePeers,
    mutedPeers,
    speakingPeers,
    joinVoice,
    leaveVoice,
    toggleMic,
    toggleSpeaker,
    unlockRemoteAudio,
    handleIncomingSignal,
  };
}
