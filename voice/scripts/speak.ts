// Usage: npm run speak -- Text to say   (saves speech.wav and plays it; set OUT=file.wav to rename)
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { initializeLogger } from "@livekit/agents";
import { createTts } from "../src/index.ts";
import { writeWav } from "../src/wav.ts";

initializeLogger({ pretty: true, level: "warn" });
// Join every argument: npm on Windows drops the quotes, so a sentence arrives as separate words.
const text =
  process.argv.slice(2).join(" ") ||
  "Hi, I'm MetaMate, an AI assistant. Let me show you how approvals work.";
const out = process.env["OUT"] ?? "speech.wav";

const tts = createTts();
tts.on("error", ({ error, recoverable }) => {
  console.error(`Deepgram error: ${error.message}${recoverable ? " (retrying)" : ""}`);
  if (!recoverable) process.exit(1);
});
const started = performance.now();
const frame = await tts.synthesize(text).collect();
writeFileSync(out, writeWav(frame));
console.log(
  `Wrote ${out}: ${(frame.samplesPerChannel / frame.sampleRate).toFixed(1)}s of audio in ${Math.round(performance.now() - started)} ms`,
);
await tts.close();

// Play it and wait until it finishes. Windows: built-in SoundPlayer (needs no app); macOS afplay; Linux aplay.
const players: Record<string, [string, string[]]> = {
  win32: [
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `(New-Object Media.SoundPlayer '${out.replaceAll("'", "''")}').PlaySync()`,
    ],
  ],
  darwin: ["afplay", [out]],
  linux: ["aplay", ["-q", out]],
};
const player = players[process.platform];
if (player) {
  console.log("Playing…");
  spawnSync(player[0], player[1], { stdio: "inherit" });
}
