let ctx: AudioContext | null = null;
let ringTimer: ReturnType<typeof setInterval> | null = null;

/** Time between ping bursts while a handoff is still waiting. */
export const HANDOFF_PING_INTERVAL_MS = 2_500;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Browsers block audio until the user has interacted with the page once. */
export function unlockHandoffAlertSound(): void {
  void audioContext()?.resume();
}

/** One attention ping: two soft notes (incoming-call style), not a harsh beep. */
function pingBurst(ac: AudioContext, at: number): void {
  const notes = [
    { frequency: 587.33, delay: 0, length: 0.1 },
    { frequency: 739.99, delay: 0.13, length: 0.13 },
  ];
  for (const note of notes) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.value = note.frequency;
    const start = at + note.delay;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.32, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.length);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + note.length + 0.03);
  }
}

/** Plays one ping burst immediately. */
export function playHandoffAlertSound(): void {
  if (reducedMotion()) return;
  const ac = audioContext();
  if (!ac) return;
  void ac.resume().then(() => pingBurst(ac, ac.currentTime));
}

/** Repeats pings until {@link stopHandoffAlertRing} runs. Safe to call multiple times. */
export function startHandoffAlertRing(): void {
  if (reducedMotion() || ringTimer !== null) return;
  playHandoffAlertSound();
  ringTimer = setInterval(() => playHandoffAlertSound(), HANDOFF_PING_INTERVAL_MS);
}

export function stopHandoffAlertRing(): void {
  if (ringTimer !== null) {
    clearInterval(ringTimer);
    ringTimer = null;
  }
}