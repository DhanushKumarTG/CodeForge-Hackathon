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
  const utterance = useRef<string | null>(null);
  const queued = useRef<Set<string>>(new Set());
  const queue = useRef<string[]>([]);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  // Plays the reply's clips back to back; the first starts as soon as its sentence is synthesised.
  const playNext = useRef<() => void>(() => undefined);
  playNext.current = () => {
    if (audio.current && !audio.current.paused && !audio.current.ended) return;
    const id = queue.current.shift();
    if (!id) {
      setPlaying(false);
      return;
    }
    const clip = new Audio(demoTtsUrl(token, id));
    audio.current = clip;
    const next = () => {
      if (audio.current === clip) {
        audio.current = null;
        playNext.current();
      }
    };
    clip.onplay = () => setPlaying(true);
    clip.onended = next;
    clip.onerror = next;
    void clip.play().catch(next);
  };

  useEffect(() => {
    if (!enabled) return;
    const spoken = agent?.lastSpoken || caption || "";
    const ids = agent?.ttsIds?.length ? agent.ttsIds : agent?.ttsId ? [agent.ttsId] : [];
    if (spoken && spoken !== utterance.current) {
      // A new reply replaces the old one, but unrelated state updates must not cut it off.
      utterance.current = spoken;
      queued.current = new Set();
      queue.current = [];
      audio.current?.pause();
      audio.current = null;
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
      setPlaying(false);
      if (!ids.length && !(agent?.tts && agent.speaking)) speakInBrowser(spoken, setPlaying);
    }
    if (token && ids.length) {
      for (const id of ids) {
        if (queued.current.has(id)) continue;
        queued.current.add(id);
        queue.current.push(id);
      }
      playNext.current();
    }
  }, [
    agent?.lastSpoken,
    agent?.ttsId,
    agent?.ttsIds,
    agent?.tts,
    agent?.speaking,
    caption,
    enabled,
    token,
  ]);

  // Silence everything when the voice is switched off or the page closes.
  useEffect(() => {
    if (enabled) return;
    queue.current = [];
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
    queue.current = [];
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
