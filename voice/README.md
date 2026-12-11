# MetaMate voice

Speech-to-text (STT), text-to-speech (TTS) and the language model (LLM) for MetaMate's LiveKit agent worker (Node), through the official LiveKit plugins.

- **STT:** Deepgram Nova-3, Indian English (`en-IN`) by default, with key terms so product names come through spelled right.
- **TTS:** Deepgram Aura-2, voice `aura-2-andromeda-en`, 24 kHz.
- **LLM:** NVIDIA Nemotron 3.5 Lightning (`nvidia/nemotron-3.5-lightning-30b-a3b`) on NVIDIA's hosted, OpenAI-compatible API, with thinking turned off so replies start quickly.

## Run the meeting agent

`src/agent.ts` is the MetaMate agent worker. It joins every new room in the LiveKit project, so it joins each meeting the backend creates (`backend/MEETINGS.md`). It greets the visitor, says it is an AI, and answers by voice from the product's learned map. The backend puts that map in the room's metadata when it creates the room.

1. Add `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` to `voice/.env.local`. Use the same LiveKit Cloud project as `backend/.env`.
2. Run `npm run agent`. In production, run `npm run agent:start`.
3. Create a meeting from the product's Integrations page and open its link. "MetaMate (AI)" joins and starts talking.

The agent doesn't drive the product screen yet. The visitor clicks through the product themselves while MetaMate explains.

## Plug it into the agent worker

Copy this folder into the worker repo (or install it with `npm install ../voice`), then:

```ts
import { voice } from "@livekit/agents";
import { voiceConfig } from "@metamate/voice";

const session = new voice.AgentSession({
  ...voiceConfig({ stt: { keyterms: ["MetaMate", "TaskNest"] } }),
});
await session.start({ agent, room: ctx.room });
```

LiveKit takes care of the call audio: it feeds the prospect's microphone to STT and plays TTS output into the room. The worker needs `DEEPGRAM_API_KEY` and `NVIDIA_API_KEY` in its environment.

| Export                                | What it does                                                   |
| ------------------------------------- | -------------------------------------------------------------- |
| `voiceConfig({ stt?, tts? })`         | Returns `{ stt, tts, llm }` ready to spread into `AgentSession` |
| `createLlm()`                         | NVIDIA Nemotron with thinking off                              |
| `createStt({ language?, keyterms? })` | Deepgram STT. `language: "multi"` for calls that mix languages |
| `createTts({ voice? })`               | Deepgram TTS. Any `aura-2-*-en` voice                          |

Swapping provider later means changing the plugin import in `src/index.ts`; the worker code stays the same.

## Test it live (no call needed)

1. **Get a key:** sign up at console.deepgram.com (new accounts get free credit), then API Keys → Create a new API key.
2. **Save it:** `cp .env.example .env.local` and paste the key after `DEEPGRAM_API_KEY=`.
   For the language model, get a key at build.nvidia.com (sign in, open the Nemotron 3.5 Lightning model, Get API Key) and paste it after `NVIDIA_API_KEY=`.
3. **Install:** `npm install` in this folder.

**Text-to-speech.** Writes the audio to a file and plays it:

```sh
npm run speak -- "Hi, I'm MetaMate, an AI assistant. Let me show you how approvals work."
```

**Speech-to-text, live from your microphone.** This streams exactly like a LiveKit call does. It needs ffmpeg once (`winget install Gyan.FFmpeg`, then open a new terminal):

```sh
npm run listen
```

Speak: grey `…` lines are words as you say them; `✔` lines are the finished sentence. Ctrl+C stops. If the wrong microphone is used, list devices with `ffmpeg -list_devices true -f dshow -i dummy` and set `MIC="device name"` (Windows only for now).

**Language model.** Streams MetaMate's reply and shows how long the first words took, the delay a caller would hear:

```sh
npm run chat -- "What does TaskNest do?"
```

**Speech-to-text from a file:** `npm run transcribe -- speech.wav` (16-bit PCM WAV; `speak` makes one).

A `401` error means the key is wrong or missing.

## Checks

```sh
npm run typecheck
npm test          # WAV round trip, missing-key errors, Nemotron request shape; no network
```

Needs Node 22.18 or later, which runs the TypeScript directly. `.env.local` and generated `.wav` files are git-ignored.
