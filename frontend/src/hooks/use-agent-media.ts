import { useEffect, useRef, useState } from "react";
import { demoTtsUrl, uploadDemoAudio } from "@/lib/api";
import type { DemoState } from "@/lib/types";

function speakInBrowser(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis || !text.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.trim());
  u.rate = 1.02;
  window.speechSynthesis.speak(u);
}

export function useAgentVoice(
  token: string,
  agent: DemoState["agent"] | undefined,
  enabled = true,
  caption?: string | null,
) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const spoken = agent?.lastSpoken || caption || "";
    const key = agent?.ttsId || spoken;
    if (!key || key === last.current) return;
    last.current = key;
    if (token && agent?.ttsId) {
      const audio = new Audio(demoTtsUrl(token, agent.ttsId));
      const play = audio.play();
      void play.catch(() => speakInBrowser(spoken));
      return () => {
        audio.pause();
      };
    }
    if (agent?.tts && agent.speaking) return;
    if (spoken) speakInBrowser(spoken);
    return () => {
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, [agent?.lastSpoken, agent?.ttsId, caption, enabled, token]);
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
        void uploadDemoAudio(token, blob).then(onState).catch(() => undefined);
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
