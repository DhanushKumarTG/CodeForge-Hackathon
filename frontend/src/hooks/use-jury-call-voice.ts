import { useEffect, useRef, useState } from "react";
import type { Speaker } from "@/components/visuals/CallWindow";
import { JURY_DEMO_BEATS } from "@/lib/jury-mock";

function pickVoice(speaker: Speaker): SpeechSynthesisUtterance["voice"] | undefined {
  if (typeof window === "undefined" || !window.speechSynthesis) return undefined;
  const voices = window.speechSynthesis.getVoices();
  const prefer =
    speaker === "agent"
      ? /google uk english male|microsoft david|english.*male/i
      : speaker === "teammate"
        ? /microsoft mark|english.*male/i
        : /google uk english female|microsoft zira|english.*female/i;
  return voices.find((v) => prefer.test(v.name)) ?? voices.find((v) => v.lang.startsWith("en"));
}

function speakLine(
  text: string,
  speaker: Speaker,
  setSpeaking: (s: Speaker | null) => void,
  onEnd: () => void,
) {
  if (typeof window === "undefined" || !window.speechSynthesis || !text.trim()) {
    onEnd();
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.trim());
  const voice = pickVoice(speaker);
  if (voice) u.voice = voice;
  u.rate = speaker === "agent" ? 1.02 : speaker === "prospect" ? 1.08 : 0.98;
  u.pitch = speaker === "agent" ? 1 : speaker === "prospect" ? 1.12 : 0.92;
  u.onstart = () => setSpeaking(speaker);
  u.onend = () => {
    setSpeaking(null);
    onEnd();
  };
  u.onerror = () => {
    setSpeaking(null);
    onEnd();
  };
  window.speechSynthesis.speak(u);
}

/** Reads each jury demo beat aloud (browser TTS) and reports when a line finishes. */
export function useJuryCallVoice(
  beat: number,
  { enabled, active, onLineEnd }: { enabled: boolean; active: boolean; onLineEnd?: () => void },
) {
  const [speaking, setSpeaking] = useState<Speaker | null>(null);
  const lastBeat = useRef(-1);
  const onLineEndRef = useRef(onLineEnd);
  onLineEndRef.current = onLineEnd;

  useEffect(() => {
    if (typeof window !== "undefined" && window.speechSynthesis.getVoices().length === 0) {
      const load = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener("voiceschanged", load);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!enabled || !active) return;
    if (lastBeat.current === beat) return;
    lastBeat.current = beat;
    const line = JURY_DEMO_BEATS[beat];
    if (!line) return;
    speakLine(line.caption, line.speaker, setSpeaking, () => onLineEndRef.current?.());
  }, [beat, enabled, active]);

  useEffect(() => {
    if (enabled && active) return;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setSpeaking(null);
  }, [enabled, active]);

  useEffect(
    () => () => {
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    },
    [],
  );

  const reset = () => {
    lastBeat.current = -1;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setSpeaking(null);
  };

  const stop = () => {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setSpeaking(null);
  };

  return { speaking, reset, stop };
}