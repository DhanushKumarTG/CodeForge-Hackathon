// Usage: npm run listen   then speak; Ctrl+C to stop. Streams the microphone to Deepgram, the same path a LiveKit call uses.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { initializeLogger, stt as sttTypes } from "@livekit/agents";
import { AudioFrame } from "@livekit/rtc-node";
import { createStt } from "../src/index.ts";

const RATE = 16000;
const FRAME_BYTES = (RATE / 10) * 2; // 100 ms of 16-bit mono

/** ffmpeg on PATH, else winget's install folder (a terminal opened before the install has a stale PATH), else FFMPEG. */
function findFfmpeg() {
  if (process.env["FFMPEG"]) return process.env["FFMPEG"];
  if (!spawnSync("ffmpeg", ["-version"]).error) return "ffmpeg";
  const root = join(process.env["LOCALAPPDATA"] ?? "", "Microsoft", "WinGet", "Packages");
  for (const pkg of existsSync(root)
    ? readdirSync(root).filter((d) => d.startsWith("Gyan.FFmpeg"))
    : []) {
    for (const build of readdirSync(join(root, pkg))) {
      const exe = join(root, pkg, build, "bin", "ffmpeg.exe");
      if (existsSync(exe)) return exe;
    }
  }
  throw new Error("ffmpeg is not installed. Run: winget install Gyan.FFmpeg");
}
const FFMPEG = findFfmpeg();

// shortcut: Windows microphones only (ffmpeg dshow); set MIC to pick a device. Add avfoundation/pulse inputs for Mac/Linux teammates.
function microphone() {
  if (process.env["MIC"]) return process.env["MIC"];
  // The device list arrives on stderr; the exit code differs between ffmpeg versions, so ignore it.
  const list = spawnSync(
    FFMPEG,
    ["-hide_banner", "-list_devices", "true", "-f", "dshow", "-i", "dummy"],
    { encoding: "utf8" },
  );
  const out = list.stderr ?? "";
  const name = /"([^"]+)" \(audio\)/.exec(out)?.[1];
  if (!name)
    throw new Error(
      "No microphone found. Set MIC to a device name from: ffmpeg -list_devices true -f dshow -i dummy",
    );
  return name;
}

initializeLogger({ pretty: true, level: "warn" });
const mic = microphone();
const stt = createStt();
stt.on("error", ({ error, recoverable }) => {
  console.error(`Deepgram error: ${error.message}${recoverable ? " (retrying)" : ""}`);
  if (!recoverable) process.exit(1);
});
const stream = stt.stream();
const ffmpeg = spawn(FFMPEG, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-f",
  "dshow",
  "-i",
  `audio=${mic}`,
  "-ac",
  "1",
  "-ar",
  String(RATE),
  "-f",
  "s16le",
  "-",
]);
ffmpeg.stderr.pipe(process.stderr);

let pending = Buffer.alloc(0);
ffmpeg.stdout.on("data", (chunk: Buffer) => {
  pending = Buffer.concat([pending, chunk]);
  while (pending.length >= FRAME_BYTES) {
    const samples = new Int16Array(FRAME_BYTES / 2);
    for (let i = 0; i < samples.length; i++) samples[i] = pending.readInt16LE(i * 2);
    stream.pushFrame(new AudioFrame(samples, RATE, 1, samples.length));
    pending = pending.subarray(FRAME_BYTES);
  }
});

process.on("SIGINT", () => {
  ffmpeg.kill();
  stream.endInput();
});
console.log(`Listening on "${mic}". Speak; Ctrl+C to stop.\n`);

for await (const event of stream) {
  const text = event.alternatives?.[0]?.text;
  if (!text) continue;
  if (event.type === sttTypes.SpeechEventType.INTERIM_TRANSCRIPT)
    process.stdout.write(`\r\x1b[2K… ${text}`);
  if (event.type === sttTypes.SpeechEventType.FINAL_TRANSCRIPT)
    process.stdout.write(`\r\x1b[2K✔ ${text}\n`);
}
process.exit(0);
