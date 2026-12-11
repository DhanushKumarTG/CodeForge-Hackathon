import { VOICE } from "@/lib/voice-config";
import { useCallback, useEffect, useRef, useState } from "react";

/** The browser speech APIs are not in the TypeScript DOM lib everywhere, so they are typed loosely here. */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<
          ArrayLike<{ transcript: string; confidence?: number }> & { isFinal: boolean }
        >;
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
  /** True while MetaMate is heard some other way (server voice), so the mic must not listen. */
  agentBusy?: boolean;
  /** Listens whenever true, for a host that owns the mic button. */
  listen?: boolean;
  /** Keep listening while MetaMate talks, so the person can interrupt. */
  alwaysListen?: boolean;
  /** Every phrase heard, including unfinished ones, so "stop" works the moment it is said. */
  onHeard?: (text: string) => void;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * True when what the mic heard is MetaMate's own line coming back through the speakers.
 * Short phrases always count as the person's, so "show the board" or "yes" are never dropped.
 */
export function isEcho(heard: string, said: string | undefined): boolean {
  const h = words(heard);
  if (!said || h.length < 4) return false;
  // A run of 4+ words in the same order as MetaMate's line is its own voice, not a reply.
  return ` ${words(said).join(" ")} `.includes(` ${h.join(" ")} `);
}

/** What browser speech recognition hears instead of "MetaMate", a word it does not know. */
const METAMATE_MISHEARD = [
  "mathematics",
  "mathematic",
  "met a mate",
  "meet a mate",
  "made a mate",
  "metal mate",
  "meta mate",
  "metamate",
];

/**
 * Puts product names back into what the mic heard: the browser has no custom vocabulary,
 * so "TaskNest" arrives as "task nest" and "MetaMate" as "mathematics".
 */
export function fixNames(text: string, names: string[]): string {
  let out = text;
  for (const name of new Set(["MetaMate", ...names])) {
    const spaced = name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
    const heard = [spaced, name.toLowerCase(), ...(name === "MetaMate" ? METAMATE_MISHEARD : [])];
    for (const h of heard) {
      const pattern = h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
      out = out.replace(new RegExp(`\\b${pattern}\\b`, "gi"), name);
    }
  }
  return out;
}

/** How long to wait after MetaMate stops talking before listening, so the room's echo dies down. */
const ECHO_TAIL_MS = VOICE.echoTailMs;

/**
 * The call's audio, using only what the browser provides (no cloud service, no key):
 * - speaker: MetaMate's replies are read aloud
 * - mic: what the person says is turned into a message
 * Both are off-switchable at any time, and either is simply unavailable if the browser lacks it.
 */
export function useCallVoice({
  agentLines,
  onTranscript,
  agentBusy = false,
  listen: forced,
  alwaysListen = false,
  onHeard,
}: Options) {
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const Ctor = recognitionCtor();
  const canListen = !!Ctor;

  const [speakerOn, setSpeakerOn] = useState(true);
  const [micSwitch, setMicOn] = useState(false);
  const micOn = micSwitch || !!forced;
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
    // Mark speaking now, not on the first onstart, so the mic closes before any sound plays.
    setAgentSpeaking(true);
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
  const heardCb = useRef(onHeard);
  heardCb.current = onHeard;
  useEffect(() => {
    if (!micOn || (!alwaysListen && (agentSpeaking || agentBusy)) || !Ctor) return;
    let rec: Recognition | null = null;
    let keep = true;
    const listen = () => {
      rec = new Ctor();
      rec.lang = navigator.language || "en-US";
      rec.continuous = false;
      rec.interimResults = true;
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]!;
          const t = r[0]?.transcript ?? "";
          if (t.trim()) heardCb.current?.(t.trim());
          if (r.isFinal) {
            setHeard("");
            // Chrome reports 0 when it has no score; a low score is noise or a cough, not speech.
            const score = r[0]?.confidence ?? 0;
            if (t.trim() && (score === 0 || score >= VOICE.minConfidence)) latest.current(t.trim());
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
            rec?.start();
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
    };
    const timer = window.setTimeout(listen, ECHO_TAIL_MS);
    return () => {
      keep = false;
      window.clearTimeout(timer);
      if (rec) {
        rec.onend = null;
        rec.abort();
      }
      setHeard("");
    };
  }, [micOn, agentSpeaking, agentBusy, alwaysListen, Ctor]);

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
