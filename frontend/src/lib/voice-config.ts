/** Turn-taking settings for talking to MetaMate. Change them in .env, not in code. */
const num = (name: string, fallback: number) => {
  const value = Number((import.meta.env as Record<string, string | undefined>)[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const VOICE = {
  /** Silence after the last word before MetaMate answers, so it hears the whole thought. */
  endOfTurnMs: num("VITE_VOICE_END_OF_TURN_MS", 1700),
  /** Real words needed to interrupt MetaMate while it talks, so a cough or click does not stop it. */
  bargeInWords: num("VITE_VOICE_BARGE_IN_WORDS", 3),
  /** Speech the recognizer scores below this is treated as noise. */
  minConfidence: num("VITE_VOICE_MIN_CONFIDENCE", 0.45),
  /** Quiet time after MetaMate finishes before the mic listens again, so room echo dies down. */
  echoTailMs: num("VITE_VOICE_ECHO_TAIL_MS", 700),
} as const;
