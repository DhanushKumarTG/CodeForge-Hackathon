import * as deepgram from "@livekit/agents-plugin-deepgram";
import * as openai from "@livekit/agents-plugin-openai";

export interface SttOptions {
  /** Deepgram language code. Default `en-IN` (Indian English); use `multi` for mixed-language calls. */
  language?: string;
  /** Words to recognise exactly, e.g. the product's and the prospect's names. */
  keyterms?: string[];
}

export interface TtsOptions {
  /** A Deepgram Aura voice, e.g. `aura-2-andromeda-en`. */
  voice?: string;
}

/** Read at call time, not import time, so env loaded after import still counts. */
function envKey(name: string) {
  const key = process.env[name];
  if (!key)
    throw new Error(`${name} is not set. Add it to voice/.env.local or the worker's environment.`);
  return key;
}

/** Speech-to-text: the prospect's voice in the call becomes text for the LLM. */
export function createStt({ language = "en-IN", keyterms = ["MetaMate"] }: SttOptions = {}) {
  return new deepgram.STT({
    apiKey: envKey("DEEPGRAM_API_KEY"),
    model: "nova-3",
    language,
    keyterm: keyterms,
  });
}

/** Text-to-speech: MetaMate's replies become audio in the call. */
export function createTts({ voice = "aura-2-andromeda-en" }: TtsOptions = {}) {
  return new deepgram.TTS({ apiKey: envKey("DEEPGRAM_API_KEY"), model: voice });
}

export const NEMOTRON_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

/**
 * NVIDIA's hosted Nemotron through its OpenAI-compatible API, with thinking off: a spoken reply
 * can't wait for a reasoning trace. The plugin has no option for this field, so every request adds it.
 */
class Nemotron extends openai.LLM {
  override chat(args: Parameters<openai.LLM["chat"]>[0]) {
    return super.chat({
      ...args,
      extraKwargs: { chat_template_kwargs: { enable_thinking: false }, ...args.extraKwargs },
    });
  }
}

/** The language model: turns what the prospect said into MetaMate's reply. */
export function createLlm() {
  return new Nemotron({
    model: NEMOTRON_MODEL,
    baseURL: "https://integrate.api.nvidia.com/v1",
    apiKey: envKey("NVIDIA_API_KEY"),
  });
}

/** Spread into `new voice.AgentSession({ ...voiceConfig(), ... })`. */
export function voiceConfig(opts: { stt?: SttOptions; tts?: TtsOptions } = {}) {
  return { stt: createStt(opts.stt), tts: createTts(opts.tts), llm: createLlm() };
}
