/** Tiny Web Audio beep for RestTimer expiry. No audio file: two short
 * oscillator blips (880 Hz, then 1174.66 Hz). iOS Safari only lets an
 * AudioContext run if it was created/resumed inside a user gesture, so the
 * context is unlocked on the first pointerdown/keydown during a workout and
 * reused at expiry; if audio is unavailable the toast still fires.
 * The beep asks to play along with other sound, so it should not stop your music. */

let sharedContext: AudioContext | null = null;
let chimeToken = 0;

/** iOS may treat page sound as the main sound and pause a music app. "ambient" means: play on top of it. */
function mixWithMusic() {
  try {
    const session = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== "ambient") session.type = "ambient";
  } catch {
    // Older phones have no such choice; the beep still works there.
  }
}

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (sharedContext && sharedContext.state === "closed") sharedContext = null;
  if (!sharedContext) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    mixWithMusic();
    sharedContext = new Ctor();
  }
  return sharedContext;
}

export function unlockRestAudio() {
  try {
    const ctx = ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended" || (ctx.state as string) === "interrupted") {
      void ctx.resume().catch(() => undefined);
    }
  } catch {
    sharedContext = null;
  }
}

export function suspendRestChime() {
  chimeToken += 1;
  try {
    if (sharedContext && sharedContext.state === "running") {
      void sharedContext.suspend().catch(() => undefined);
    }
  } catch {
    // Ignore audio suspend failures.
  }
}

export function playRestChime() {
  try {
    const ctx = sharedContext;
    if (!ctx || ctx.state === "closed") return;
    if ((ctx.state as string) === "interrupted" || ctx.state === "suspended") {
      const token = chimeToken;
      const requestedAt = Date.now();
      void ctx.resume().then(() => {
        if (token === chimeToken && Date.now() - requestedAt <= 1500 && ctx.state === "running") {
          triggerBeeps(ctx);
        }
      }).catch(() => undefined);
      return;
    }
    if (ctx.state !== "running") return;
    triggerBeeps(ctx);
  } catch {
    // Audio is best-effort; the "Rest complete" toast still fires.
  }
}

function triggerBeeps(ctx: AudioContext) {
  const start = ctx.currentTime + 0.01;
  [880, 1174.66].forEach((frequency, index) => {
    const offset = index * 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.12, start + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      try { osc.disconnect(); } catch { /* Already disconnected. */ }
      try { gain.disconnect(); } catch { /* Already disconnected. */ }
    };
    osc.start(start + offset);
    osc.stop(start + offset + 0.18);
  });
}
