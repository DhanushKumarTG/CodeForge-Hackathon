import { useEffect, useRef, useState } from "react";
import { demoTtsUrl, uploadDemoAudio } from "@/lib/api";
import type { DemoState } from "@/lib/types";

function speakInBrowser(text: string, setPlaying: (v: boolean) => void) {
  if (typeof window === "undefined" || !window.speechSynthesis || !text.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.trim());
  u.rate = 1.02;
  u.onstart = () => setPlaying(true);
  u.onend = () => setPlaying(false);
  u.onerror = () => setPlaying(false);
  window.speechSynthesis.speak(u);
}

/** Plays MetaMate's server voice (or reads its last line in the browser). `playing` is true while audio is audible. */
export function useAgentVoice(
  token: string,
  agent: DemoState["agent"] | undefined,
  enabled = true,
  caption?: string | null,
) {
  const last = useRef<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const spoken = agent?.lastSpoken || caption || "";
    const key = agent?.ttsId || spoken;
    if (!key || key === last.current) return;
    last.current = key;
    if (token && agent?.ttsId) {
      // A new clip replaces the one playing; unrelated state updates must not cut it off.
      audio.current?.pause();
      const clip = new Audio(demoTtsUrl(token, agent.ttsId));
      audio.current = clip;
      const done = () => {
        if (audio.current === clip) setPlaying(false);
      };
      clip.onplay = () => setPlaying(true);
      clip.onended = done;
      clip.onerror = done;
      void clip.play().catch(() => {
        done();
        speakInBrowser(spoken, setPlaying);
      });
      return;
    }
    if (agent?.tts && agent.speaking) return;
    if (spoken) speakInBrowser(spoken, setPlaying);
  }, [agent?.lastSpoken, agent?.ttsId, agent?.tts, agent?.speaking, caption, enabled, token]);

  // Silence everything when the voice is switched off or the page closes.
  useEffect(() => {
    if (enabled) return;
    audio.current?.pause();
    audio.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setPlaying(false);
  }, [enabled]);
  useEffect(
    () => () => {
      audio.current?.pause();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    },
    [],
  );

  /** Silences MetaMate right now, whether it is a server clip or the browser voice. */
  const stop = () => {
    audio.current?.pause();
    audio.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setPlaying(false);
  };

  return { playing, stop };
}

export function useDemoMic(token: string, onState: (s: DemoState) => void, enabled: boolean) {
  const [listening, setListening] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);

  useEffect(() => () => rec.current?.stop(), []);

  const toggle = async () => {
    if (!enabled) return;
    if (listening) {
      rec.current?.stop();
      rec.current = null;
      setListening(false);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (blob.size > 800) {
        void uploadDemoAudio(token, blob)
          .then(onState)
          .catch(() => undefined);
      }
    };
    rec.current = recorder;
    recorder.start();
    setListening(true);
    window.setTimeout(() => {
      if (rec.current === recorder && recorder.state === "recording") recorder.stop();
      setListening(false);
    }, 4000);
  };

  return { listening, toggle };
}
