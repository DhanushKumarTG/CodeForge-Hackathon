import { AudioFrame } from "@livekit/rtc-node";

/** Parses a 16-bit PCM WAV file (what most recorders and `npm run speak` produce). */
export function readWav(buf: Buffer): AudioFrame {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Not a WAV file.");
  }
  let pos = 12;
  let channels = 0;
  let sampleRate = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === "fmt ") {
      const format = buf.readUInt16LE(body);
      channels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      const bits = buf.readUInt16LE(body + 14);
      if (format !== 1 || bits !== 16)
        throw new Error(
          "Only 16-bit PCM WAV is supported. Convert with: ffmpeg -i in -ac 1 -ar 16000 out.wav",
        );
    } else if (id === "data") {
      if (!channels) throw new Error("WAV data chunk came before its format chunk.");
      const end = Math.min(body + size, buf.length);
      const samples = new Int16Array(Math.floor((end - body) / 2));
      for (let i = 0; i < samples.length; i++) samples[i] = buf.readInt16LE(body + i * 2);
      return new AudioFrame(samples, sampleRate, channels, samples.length / channels);
    }
    pos = body + size + (size % 2); // chunks are padded to even length
  }
  throw new Error("WAV file has no audio data.");
}

export function writeWav(frame: AudioFrame): Buffer {
  const dataSize = frame.data.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVEfmt ", 8, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(frame.channels, 22);
  buf.writeUInt32LE(frame.sampleRate, 24);
  buf.writeUInt32LE(frame.sampleRate * frame.channels * 2, 28);
  buf.writeUInt16LE(frame.channels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < frame.data.length; i++) buf.writeInt16LE(frame.data[i]!, 44 + i * 2);
  return buf;
}
