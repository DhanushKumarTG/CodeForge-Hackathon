import assert from "node:assert/strict";
import { test } from "node:test";
import { AudioFrame } from "@livekit/rtc-node";
import { readWav, writeWav } from "./wav.ts";

test("a WAV written then read gives back the same audio", () => {
  const samples = Int16Array.from([0, 1200, -1200, 32767, -32768, 7]);
  const back = readWav(writeWav(new AudioFrame(samples, 24000, 2, 3)));
  assert.equal(back.sampleRate, 24000);
  assert.equal(back.channels, 2);
  assert.equal(back.samplesPerChannel, 3);
  assert.deepEqual([...back.data], [...samples]);
});

test("rejects files that are not 16-bit PCM WAV", () => {
  assert.throws(() => readWav(Buffer.from("not audio at all, just text....")), /Not a WAV/);
  const float = writeWav(new AudioFrame(new Int16Array(2), 16000, 1, 2));
  float.writeUInt16LE(3, 20); // format 3 = float
  assert.throws(() => readWav(float), /16-bit PCM/);
});

test("voice factories explain a missing key", async () => {
  delete process.env["DEEPGRAM_API_KEY"];
  const { createStt } = await import("./index.ts");
  assert.throws(() => createStt(), /DEEPGRAM_API_KEY is not set/);
});
