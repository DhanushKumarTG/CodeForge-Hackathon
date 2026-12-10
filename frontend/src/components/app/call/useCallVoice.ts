import { useCallback, useEffect, useRef, useState } from "react";

/** The browser speech APIs are not in the TypeScript DOM lib everywhere, so they are typed loosely here. */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

const recognitionCtor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export interface AgentLine {
  id: number;
  text: string;
}

interface Options {
  /** What MetaMate has said, oldest first. New lines are read aloud while the speaker is on. */
  agentLines: AgentLine[];
  /** Called with each finished phrase the person speaks while the mic is on. */
  onTranscript: (text: string) => void;
}

/**
 * The call's audio, using only what the browser provides (no cloud service, no key):
 * - speaker: MetaMate's replies are read aloud
 * - mic: what the person says is turned into a message
 * Both are off-switchable at any time, and either is simply unavailable if the browser lacks it.
 */
export function useCallVoice({ agentLines, onTranscript }: Options) {
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const Ctor = recognitionCtor();
  const canListen = !!Ctor;

  const [speakerOn, setSpeakerOn] = useState(true);
  const [micOn, setMicOn] = useState(false);
  const [agentSpeaking, setAgentSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const [micError, setMicError] = useState<string | null>(null);

  /* ---- speaker: read new MetaMate lines aloud, never the history that was already there ---- */
  const spoken = useRef<number | null>(null);
  useEffect(() => {
    const last = agentLines[agentLines.length - 1]?.id ?? 0;
    if (spoken.current === null) {
      spoken.current = last;
      return;
    }
    const fresh = agentLines.filter((l) => l.id > (spoken.current ?? 0));
    spoken.current = last;
    if (!speakerOn || !canSpeak || fresh.length === 0) return;
    for (const line of fresh) {
      const u = new SpeechSynthesisUtterance(line.text);
      u.lang = navigator.language || "en-US";
      u.onstart = () => setAgentSpeaking(true);
      u.onend = () =>
        setAgentSpeaking(window.speechSynthesis.speaking || window.speechSynthesis.pending);
      u.onerror = () => setAgentSpeaking(false);
      window.speechSynthesis.speak(u);
    }
  }, [agentLines, speakerOn, canSpeak]);

  // Muting the speaker stops anything being read right now.
  useEffect(() => {
    if (!speakerOn && canSpeak) {
      window.speechSynthesis.cancel();
      setAgentSpeaking(false);
    }
  }, [speakerOn, canSpeak]);
  useEffect(() => () => (canSpeak ? window.speechSynthesis.cancel() : undefined), [canSpeak]);

  /* ---- mic: listen while on, but pause while MetaMate is talking so it does not hear itself ---- */
  const latest = useRef(onTranscript);
  latest.current = onTranscript;
  useEffect(() => {
    if (!micOn || agentSpeaking || !Ctor) return;
    const rec = new Ctor();
    rec.lang = navigator.language || "en-US";
    rec.continuous = false;
    rec.interimResults = true;
    let keep = true;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        const t = r[0]?.transcript ?? "";
        if (r.isFinal) {
          setHeard("");
          if (t.trim()) latest.current(t.trim());
        } else interim += t;
      }
      if (interim) setHeard(interim);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        keep = false;
        setMicOn(false);
        setMicError("Microphone access was blocked. Allow it in your browser to speak.");
      }
    };
    // The browser ends each phrase; start again for as long as the mic is on.
    rec.onend = () => {
      setHeard("");
      if (keep) {
        try {
          rec.start();
        } catch {
          /* already starting */
        }
      }
    };
    try {
      rec.start();
      setMicError(null);
    } catch {
      /* ignore a double start */
    }
    return () => {
      keep = false;
      rec.onend = null;
      rec.abort();
      setHeard("");
    };
  }, [micOn, agentSpeaking, Ctor]);

  const toggleMic = useCallback(() => {
    if (!canListen) {
      setMicError("Speaking to MetaMate needs Chrome or Edge. You can type instead.");
      return;
    }
    setMicError(null);
    setMicOn((v) => !v);
  }, [canListen]);

  return {
    speakerOn,
    toggleSpeaker: () => setSpeakerOn((v) => !v),
    micOn,
    toggleMic,
    agentSpeaking,
    /** Live words as the person speaks, before they are sent. */
    heard,
    micError,
    canSpeak,
    canListen,
  };
}
