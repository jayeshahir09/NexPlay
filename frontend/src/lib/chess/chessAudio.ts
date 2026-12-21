/**
 * Crisp synthesized wooden chess sound effects via Web Audio API (zero external files).
 */
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freqStart: number,
  freqEnd: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = "triangle",
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function playChessMove(muted: boolean) {
  if (muted) return;
  playTone(290, 115, 0.065, 0.14, "triangle");
}

export function playChessCapture(muted: boolean) {
  if (muted) return;
  playTone(440, 130, 0.085, 0.2, "square");
  playTone(210, 75, 0.11, 0.16, "triangle", 0.02);
}

export function playChessCastle(muted: boolean) {
  if (muted) return;
  playTone(270, 120, 0.055, 0.13, "triangle", 0);
  playTone(340, 145, 0.065, 0.14, "triangle", 0.09);
}

export function playChessCheck(muted: boolean) {
  if (muted) return;
  playTone(620, 480, 0.11, 0.14, "sine", 0);
  playTone(760, 520, 0.16, 0.12, "triangle", 0.08);
}

export function playChessPromote(muted: boolean) {
  if (muted) return;
  playTone(523, 523, 0.1, 0.12, "sine", 0);
  playTone(659, 659, 0.11, 0.12, "sine", 0.08);
  playTone(784, 1046, 0.2, 0.14, "triangle", 0.16);
}

export function playChessGameOver(muted: boolean, won: boolean) {
  if (muted) return;
  if (won) {
    playTone(523, 523, 0.16, 0.14, "triangle", 0);
    playTone(659, 659, 0.16, 0.14, "triangle", 0.12);
    playTone(784, 784, 0.18, 0.14, "triangle", 0.24);
    playTone(1046, 1046, 0.36, 0.15, "triangle", 0.36);
  } else {
    playTone(392, 330, 0.2, 0.12, "triangle", 0);
    playTone(330, 261, 0.32, 0.13, "triangle", 0.18);
  }
}
