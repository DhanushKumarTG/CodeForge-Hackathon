import { Catalog } from './catalog';
import { fastCommand } from './fast-command';
import { parseIntent } from './intent';

const GREETING =
  /^(hi|hii+|hello|hey|yo|hiya|hi there|hello there|hey there|good (morning|afternoon|evening)|how are you|how're you|what'?s up|sup)( (there|metamate|meta mate))?$/i;

export type UtteranceKind = 'ignore' | 'quit' | 'stop' | 'pause' | 'resume' | 'goto' | 'reexplain' | 'start' | 'workflow' | 'question';

export interface ClassifiedUtterance {
  kind: UtteranceKind;
  reason?: string;
  screenId?: string | null;
  workflowId?: string | null;
}

export function normalizeUtterance(text: string): string {
  return String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[!.?,…]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isGreeting(text: string): boolean {
  return GREETING.test(normalizeUtterance(text));
}

/** Conductor classification. Greetings and short noise must not touch Navigator. */
export function classifyUtterance(text: string, catalog: Catalog, { speaking = false } = {}): ClassifiedUtterance {
  const t = normalizeUtterance(text);
  if (!t) return { kind: 'ignore', reason: 'empty' };

  const fast = fastCommand(t);
  if (fast === 'pause' || fast === 'stop' || fast === 'resume' || fast === 'quit') return { kind: fast };

  if (speaking) return { kind: 'ignore', reason: 'echo' };
  if (isGreeting(t)) return { kind: 'ignore', reason: 'greeting' };

  const intent = parseIntent(t, catalog);
  if (intent.type === 'quit') return { kind: 'quit' };
  if (intent.type === 'pause' || intent.type === 'stop' || intent.type === 'resume') return { kind: intent.type };
  if (intent.type === 'goto') return { kind: 'goto', screenId: intent.screenId };
  if (intent.type === 'reexplain') return { kind: 'reexplain', screenId: intent.screenId };
  if (intent.type === 'workflow') return { kind: 'workflow', workflowId: intent.workflowId };
  if (intent.type === 'start') return { kind: 'start' };
  if (intent.type === 'question') return { kind: 'question' };

  if (/^(go to|goto|show|open|take me|take me to|jump|jump to)$/.test(t)) {
    return { kind: 'ignore', reason: 'incomplete' };
  }
  if (t.split(' ').length <= 2) return { kind: 'ignore', reason: 'short' };
  return { kind: 'question' };
}

export function shouldAbortNavigator(kind: UtteranceKind): boolean {
  return ['pause', 'stop', 'quit', 'goto', 'reexplain', 'question', 'start', 'workflow'].includes(kind);
}

export function sanitizePresenterSpeech(text: string, userText: string): string {
  const line = String(text ?? '').trim();
  if (!line) return '';
  const user = normalizeUtterance(userText);
  if (/^(quit|exit)$/.test(user) || /\bend the demo\b/.test(user)) return line;
  if (/^\s*goodbye[.!]?\s*$/i.test(line)) return '';
  return line.replace(/\bgoodbye[.!]?\s*/gi, '').trim();
}

export function isUsableTranscript(text: string, lastSpoken?: string | null): boolean {
  const t = normalizeUtterance(text);
  if (!t || t.length < 2) return false;
  if (/thanks for watching|thank you for watching|subscribe/.test(t)) return false;
  const spoken = normalizeUtterance(lastSpoken ?? '');
  if (spoken && (t === spoken || (spoken.length > 12 && t.includes(spoken.slice(0, 24))))) return false;
  return true;
}
