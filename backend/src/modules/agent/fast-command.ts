export type FastCommand = 'quit' | 'stop' | 'resume' | 'pause';

/** Instant barge-in. These must not wait on the language model. */
export function fastCommand(text: string): FastCommand | null {
  const t = String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[!.?,]+$/g, '')
    .replace(/\s+/g, ' ');
  if (!t) return null;
  if (/^(quit|exit)$/.test(t) || /^end the (demo|tour|session)$/.test(t)) return 'quit';
  if (/^(stop|cancel)( the (demo|tour))?$/.test(t)) return 'stop';
  if (/^(resume|continue|keep going|go on|carry on)$/.test(t)) return 'resume';
  if (
    /^(please |can you |could you )?(pause|puase|paus)( (the )?(demo|tour|please))?$/.test(t) ||
    /^(pause|puase|hold on)( \1)*$/.test(t) ||
    t === 'pause please' ||
    t === 'hold on'
  ) {
    return 'pause';
  }
  return null;
}
