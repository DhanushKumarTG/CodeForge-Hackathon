import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.service';

const WHISPER_PROMPT =
  'Live product demo. Short commands: pause, resume, stop, quit, show the board, show users, show reports.';

/** Treat commented / placeholder secrets as missing so we fall through to the next provider. */
export function usableSecret(value: string | undefined | null): string | undefined {
  const v = String(value ?? '').trim();
  if (!v) return undefined;
  if (/^(\.{2,}|x+|your[-_]?key|changeme|placeholder|todo|none|null|undefined)$/i.test(v)) return undefined;
  return v;
}

@Injectable()
export class SpeechService {
  private readonly logger = new Logger(SpeechService.name);

  constructor(private readonly cfg: AppConfig) {}

  get ttsReady(): boolean {
    return Boolean(
      usableSecret(this.cfg.get('ELEVENLABS_API_KEY')) ||
        usableSecret(this.cfg.get('OPENAI_API_KEY')) ||
        usableSecret(this.cfg.get('OPENROUTER_API_KEY')),
    );
  }

  get sttReady(): boolean {
    return Boolean(
      usableSecret(this.cfg.get('OPENAI_API_KEY')) ||
        usableSecret(this.cfg.get('GROQ_API_KEY')) ||
        usableSecret(this.cfg.get('OPENROUTER_API_KEY')),
    );
  }

  async synthesize(text: string, signal?: AbortSignal): Promise<{ buf: Buffer; mime: string } | null> {
    const line = text.trim();
    if (!line) return null;
    const errors: string[] = [];
    const tryProvider = async (name: string, run: () => Promise<Buffer>): Promise<{ buf: Buffer; mime: string } | null> => {
      try {
        return { buf: await run(), mime: 'audio/mpeg' };
      } catch (error) {
        errors.push(`${name}: ${error instanceof Error ? error.message : error}`);
        return null;
      }
    };

    const provider = (this.cfg.get('TTS_PROVIDER') || '').trim().toLowerCase();
    const openrouter = usableSecret(this.cfg.get('OPENROUTER_API_KEY'));
    const openai = usableSecret(this.cfg.get('OPENAI_API_KEY'));
    const eleven = usableSecret(this.cfg.get('ELEVENLABS_API_KEY'));

    // Prefer OpenRouter so ElevenLabs voices work with the existing OpenRouter key.
    if (openrouter && provider !== 'openai' && provider !== 'elevenlabs') {
      const audio = await tryProvider('OpenRouter ElevenLabs', () => this.openRouterTts(line, openrouter, signal));
      if (audio) return audio;
    }
    if (eleven && provider !== 'openai') {
      const audio = await tryProvider('ElevenLabs', () => this.elevenLabs(line, eleven, signal));
      if (audio) return audio;
    }
    if (openai) {
      const audio = await tryProvider('OpenAI', () => this.openAiTts(line, openai, signal));
      if (audio) return audio;
    }
    if (openrouter) {
      const audio = await tryProvider('OpenRouter ElevenLabs', () => this.openRouterTts(line, openrouter, signal));
      if (audio) return audio;
    }
    if (errors.length) this.logger.warn(`TTS failed: ${errors.join('; ')}`);
    return null;
  }

  async transcribe(buf: Buffer, mime = 'audio/webm', signal?: AbortSignal): Promise<string> {
    const openai = this.cfg.get('OPENAI_API_KEY');
    if (openai) {
      return this.whisperCompatible({
        url: 'https://api.openai.com/v1/audio/transcriptions',
        apiKey: openai,
        model: this.cfg.get('STT_MODEL') || 'whisper-1',
        buf,
        mime,
        filename: this.filename(mime),
        signal,
      });
    }
    const groq = this.cfg.get('GROQ_API_KEY');
    if (groq) {
      return this.whisperCompatible({
        url: 'https://api.groq.com/openai/v1/audio/transcriptions',
        apiKey: groq,
        model: this.cfg.get('STT_MODEL') || 'whisper-large-v3-turbo',
        buf,
        mime,
        filename: this.filename(mime),
        signal,
      });
    }
    const openrouter = this.cfg.get('OPENROUTER_API_KEY');
    if (openrouter) {
      const format = mime.includes('mp3') || mime.includes('mpeg') ? 'mp3' : mime.includes('wav') ? 'wav' : 'wav';
      const response = await fetch('https://openrouter.ai/api/v1/audio/transcriptions', {
        method: 'POST',
        signal,
        headers: {
          Authorization: `Bearer ${openrouter}`,
          'Content-Type': 'application/json',
          'X-Title': 'MetaMate Presenter STT',
        },
        body: JSON.stringify({
          model: this.cfg.get('STT_MODEL') || 'openai/whisper-1',
          language: 'en',
          prompt: WHISPER_PROMPT,
          input_audio: { data: buf.toString('base64'), format },
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { text?: string };
      if (!response.ok) throw new Error(`STT HTTP ${response.status}`);
      return String(body.text ?? '').trim();
    }
    throw new Error('Speech-to-text is not configured');
  }

  private filename(mime: string): string {
    if (mime.includes('mp3') || mime.includes('mpeg')) return 'clip.mp3';
    if (mime.includes('wav')) return 'clip.wav';
    if (mime.includes('ogg')) return 'clip.ogg';
    return 'clip.webm';
  }

  private async elevenLabs(text: string, apiKey: string, signal?: AbortSignal): Promise<Buffer> {
    const voice = this.cfg.get('TTS_VOICE') || 'george';
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}`, {
      method: 'POST',
      signal,
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: this.cfg.get('ELEVENLABS_MODEL') || 'eleven_turbo_v2_5',
      }),
    });
    if (!response.ok) throw new Error(`ElevenLabs HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }

  private async openAiTts(text: string, apiKey: string, signal?: AbortSignal): Promise<Buffer> {
    const response = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.cfg.get('OPENAI_TTS_MODEL') || 'gpt-4o-mini-tts',
        voice: this.cfg.get('OPENAI_TTS_VOICE') || 'alloy',
        input: text,
      }),
    });
    if (!response.ok) throw new Error(`OpenAI TTS HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }

  private async openRouterTts(text: string, apiKey: string, signal?: AbortSignal): Promise<Buffer> {
    const model = this.cfg.get('TTS_MODEL') || 'elevenlabs/eleven-v4-turbo';
    const voice = this.cfg.get('TTS_VOICE') || 'george';
    const response = await fetch('https://openrouter.ai/api/v1/audio/speech', {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': this.cfg.get('PUBLIC_APP_URL') || 'http://localhost:5173',
        'X-Title': 'MetaMate Presenter TTS',
      },
      body: JSON.stringify({
        model,
        input: text,
        voice,
        response_format: 'mp3',
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`OpenRouter TTS HTTP ${response.status}${detail ? `: ${detail.slice(0, 240)}` : ''}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  private async whisperCompatible(opts: {
    url: string;
    apiKey: string;
    model: string;
    buf: Buffer;
    mime: string;
    filename: string;
    signal?: AbortSignal;
  }): Promise<string> {
    const blob = new Blob([new Uint8Array(opts.buf)], { type: opts.mime });
    const form = new FormData();
    form.set('model', opts.model);
    form.set('language', 'en');
    form.set('prompt', WHISPER_PROMPT);
    form.set('file', blob, opts.filename);
    const response = await fetch(opts.url, {
      method: 'POST',
      signal: opts.signal,
      headers: { Authorization: `Bearer ${opts.apiKey}` },
      body: form,
    });
    const body = (await response.json().catch(() => ({}))) as { text?: string };
    if (!response.ok) throw new Error(`STT HTTP ${response.status}`);
    return String(body.text ?? '').trim();
  }
}
