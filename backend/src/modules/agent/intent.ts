import { Catalog, matchScreen, matchWorkflow } from './catalog';

export type Intent =
  | { type: 'quit' | 'stop' | 'pause' | 'resume' | 'start' | 'question' | 'unknown' }
  | { type: 'goto' | 'reexplain'; screenId: string | null }
  | { type: 'workflow'; workflowId: string };

export function isQuitRequest(text: string): boolean {
  const t = String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[!.?]+$/g, '');
  if (!t) return false;
  if (/^(quit|exit)$/.test(t)) return true;
  return /\b(end (the )?(demo|session|tour)|close (the )?demo|we('re| are) done)\b/.test(t);
}

export function parseIntent(text: string, catalog: Catalog): Intent {
  const t = String(text ?? '').trim().toLowerCase();
  if (!t) return { type: 'unknown' };
  if (isQuitRequest(t)) return { type: 'quit' };
  if (/^(stop|cancel)\b/.test(t)) return { type: 'stop' };
  if (/^(pause|hold|wait)\b/.test(t) || /hold on|wait a (sec|minute|moment)/.test(t)) return { type: 'pause' };
  if (/^(resume|continue)\b/.test(t) || /keep going|go on|carry on/.test(t)) return { type: 'resume' };

  const named = matchScreen(t, catalog);
  const flow = matchWorkflow(t, catalog);
  const wantsExplain = /re-?explain|explain (this|that|again|more)|tell me more|what is this|what('s| is) that|say that again|this feature/.test(t);
  if (wantsExplain) return { type: 'reexplain', screenId: named?.id ?? null };

  const wantsProcess = /\b(how (do i|to)|walk me|walkthrough|set up|configure)\b/.test(t);
  if (flow && (wantsProcess || /\b(show|demo|tour)\b/.test(t))) return { type: 'workflow', workflowId: flow.id };

  const wantsGoto = /\b(show|open|go to|goto|take me|jump|navigate|switch to)\b/.test(t);
  if (named && (wantsGoto || t.split(/\s+/).length <= 4)) return { type: 'goto', screenId: named.id };

  if (
    /^(start|begin|tour|demo)\b/.test(t) ||
    /start (the )?(tour|demo)|full tour|show (the )?(tour|demo)|start again|from the (start|beginning)/.test(t) ||
    /^(reshow|restart|repeat)\b/.test(t)
  ) {
    return { type: 'start' };
  }

  if (flow) return { type: 'workflow', workflowId: flow.id };
  if (/\?|what |how |tell me|explain/.test(t)) return { type: 'question' };
  return { type: 'unknown' };
}
