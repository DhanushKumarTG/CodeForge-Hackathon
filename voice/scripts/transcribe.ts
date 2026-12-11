// Usage: npm run transcribe -- recording.wav   (16-bit PCM WAV)
import { readFileSync } from "node:fs";
import { initializeLogger } from "@livekit/agents";
import { createStt } from "../src/index.ts";
import { readWav } from "../src/wav.ts";

initializeLogger({ pretty: true, level: "warn" });
const file = process.argv[2];
if (!file) throw new Error("Pass a WAV file: npm run transcribe -- recording.wav");

const stt = createStt();
stt.on("error", ({ error, recoverable }) => {
  console.error(`Deepgram error: ${error.message}${recoverable ? " (retrying)" : ""}`);
  if (!recoverable) process.exit(1);
});
const started = performance.now();
const event = await stt.recognize(readWav(readFileSync(file)));
const best = event.alternatives?.[0];
console.log(
  best ? `"${best.text}" (confidence ${best.confidence.toFixed(2)})` : "No speech found.",
);
console.log(`Took ${Math.round(performance.now() - started)} ms`);
await stt.close();
