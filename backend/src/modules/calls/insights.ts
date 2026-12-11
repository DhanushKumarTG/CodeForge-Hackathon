import { z } from 'zod';
import type { ChatClient } from '../agent/openrouter.client';
import { EventLike, buildReport, screenLabel } from './report';

/** Models write a little over any limit now and then. Trim the text instead of throwing the whole answer away. */
const text = (n: number) => z.string().transform((s) => s.trim().slice(0, n));
const sec = z.coerce.number().int().min(0).max(86_400);

const schema = z.object({
  summary: z.array(text(220)).min(1).transform((a) => a.slice(0, 4)),
  interestScore: z.object({ value: z.coerce.number().min(0).max(100).transform((n) => Math.round(n)), reason: text(240), evidence: z.array(sec).default([]).transform((a) => a.slice(0, 5)) }),
  questions: z
    .array(z.object({ atSec: sec, text: text(200), topic: text(40).nullable().default(null), answeredBy: z.enum(['agent', 'human', 'unanswered']).default('agent') }))
    .default([])
    .transform((a) => a.slice(0, 12)),
  confusionPoints: z.array(z.object({ atSec: sec, screen: text(80).nullable().default(null), note: text(200) })).default([]).transform((a) => a.slice(0, 6)),
  objections: z.array(z.object({ atSec: sec, text: text(200), severity: z.enum(['low', 'medium', 'high']).default('medium') })).default([]).transform((a) => a.slice(0, 6)),
  featureRequests: z.array(z.object({ atSec: sec, feature: text(100), note: text(200).default('') })).default([]).transform((a) => a.slice(0, 6)),
  handoffs: z.array(z.object({ atSec: sec, reason: text(200), who: text(80).nullable().default(null) })).default([]).transform((a) => a.slice(0, 4)),
  productActions: z.array(z.object({ action: text(200), why: text(200), evidence: z.array(sec).default([]).transform((a) => a.slice(0, 4)) })).default([]).transform((a) => a.slice(0, 5)),
  followUpEmail: z.object({ subject: text(120), body: text(1800) }),
});

export type InsightsBody = z.infer<typeof schema>;
export interface Insights extends InsightsBody {
  /** Who wrote it: the model, or the built-in rules when no model was available. */
  by: 'model' | 'rules';
  model?: string;
  generatedAt: string;
  note?: string;
}

export interface InsightsInput {
  prospectName: string;
  prospectCompany: string | null;
  goal: string | null;
  product: string;
  entityName: string;
  durationSec: number;
  rating: number | null;
  /** The teammate who joined or was booked, if any. */
  ownerName: string | null;
  nextStep: string | null;
  events: EventLike[];
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const first = (name: string) => name.trim().split(/\s+/)[0] || name;

/** The moments a claim may point at: every second at which something was recorded. */
export function citableSeconds(events: EventLike[]): number[] {
  return [...new Set(events.map((e) => e.at_sec))].sort((a, b) => a - b);
}

/**
 * Every claim must cite a moment in the call so it can be checked. A citation the model made up is moved to the
 * nearest recorded moment, and a claim with nothing near it at all is dropped.
 */
export function anchorToCall(body: InsightsBody, valid: number[]): InsightsBody {
  const near = (s: number): number | null => {
    if (!valid.length) return null;
    let best = valid[0]!;
    for (const v of valid) if (Math.abs(v - s) < Math.abs(best - s)) best = v;
    return Math.abs(best - s) <= 20 ? best : null;
  };
  const cite = <T extends { atSec: number }>(a: T[]) => a.flatMap((x) => { const n = near(x.atSec); return n === null ? [] : [{ ...x, atSec: n }]; });
  const evidence = (a: number[]) => [...new Set(a.flatMap((s) => { const n = near(s); return n === null ? [] : [n]; }))];
  return {
    ...body,
    interestScore: { ...body.interestScore, evidence: evidence(body.interestScore.evidence) },
    questions: cite(body.questions),
    confusionPoints: cite(body.confusionPoints),
    objections: cite(body.objections),
    featureRequests: cite(body.featureRequests),
    handoffs: cite(body.handoffs),
    productActions: body.productActions.map((p) => ({ ...p, evidence: evidence(p.evidence) })),
  };
}

// ---------------------------------------------------------------------------------------------- rules

const OBJECTION = /\b(too (expensive|much|costly|complicated|slow)|expensive|costly|budget|already (use|have|using)|competitor|alternative|worried|concern\w*|not sure|hard to|complicated|can'?t afford|security risk|lock.?in|switch(ing)? cost)\b/i;
const BUYING = /\b(price|pricing|cost|quote|trial|demo account|buy|purchase|sign ?up|onboard\w*|contract|licen[cs]e|per user|how soon|go live|start)\b/i;

/** A score and report from the recorded events alone, used when no model is available. */
export function rulesInsights(i: InsightsInput): InsightsBody {
  const r = buildReport(i.events);
  const said = i.events.filter((e) => e.type === 'prospect_said');
  const answeredByHuman = (at: number) => i.events.some((e) => e.type === 'teammate_said' && e.at_sec >= at);
  const buying = said.filter((e) => BUYING.test(e.body));
  const objections = said.filter((e) => OBJECTION.test(e.body));
  const joined = i.events.filter((e) => e.type === 'handoff' && e.meta?.stage === 'joined');
  let score = 35 + Math.min(20, r.counts.questions * 5) + Math.min(20, buying.length * 10) + (joined.length ? 10 : 0);
  score += i.rating === 1 ? 10 : i.rating === -1 ? -20 : 0;
  score -= Math.min(15, r.counts.confusions * 5) + Math.min(10, objections.length * 5);
  if (i.durationSec < 90) score -= 10;
  score = Math.max(5, Math.min(95, score));
  const reasonBits = [
    buying.length ? `${buying.length} buying question${buying.length === 1 ? '' : 's'}` : null,
    r.counts.questions ? `${r.counts.questions} question${r.counts.questions === 1 ? '' : 's'} asked` : null,
    joined.length ? 'asked for a person' : null,
    r.counts.confusions ? `${r.counts.confusions} moment${r.counts.confusions === 1 ? '' : 's'} of confusion` : null,
    i.rating === 1 ? 'rated the demo helpful' : i.rating === -1 ? 'rated the demo poorly' : null,
  ].filter(Boolean);

  const productActions: InsightsBody['productActions'] = [
    ...r.gaps.slice(0, 3).map((g) => ({ action: `Review demand for "${g.feature}"`, why: `${first(i.prospectName)} asked for it and the product does not have it.`, evidence: [g.atSec] })),
    ...r.confused.slice(0, 2).map((c) => ({ action: `Simplify ${screenLabel(c.screen ?? 'that screen')}`, why: 'The prospect hesitated or repeated a question there.', evidence: [c.atSec] })),
  ].slice(0, 5);

  const owner = i.ownerName ?? 'our team';
  const recap = r.covered.length ? r.covered.map(screenLabel).join(', ') : i.product;
  const open = r.gaps.length ? `\n\nYou asked about ${r.gaps.map((g) => g.feature).join(', ')}. ${owner === 'our team' ? 'We' : owner} will come back to you on ${r.gaps.length === 1 ? 'that' : 'those'}.` : '';
  return {
    summary: [
      `${i.prospectName}${i.prospectCompany ? ` from ${i.prospectCompany}` : ''} saw ${recap} in a ${Math.max(1, Math.round(i.durationSec / 60))}-minute demo.`,
      `${r.counts.questions} question${r.counts.questions === 1 ? '' : 's'} and ${r.counts.confusions} moment${r.counts.confusions === 1 ? '' : 's'} of confusion were recorded.`,
      joined.length ? `${i.ownerName ?? 'A teammate'} joined the call.` : 'No teammate was needed.',
    ],
    interestScore: { value: score, reason: reasonBits.length ? `Based on ${reasonBits.join(', ')}.` : 'Based on how long the prospect stayed.', evidence: [...buying.map((e) => e.at_sec), ...joined.map((e) => e.at_sec)].slice(0, 5) },
    questions: r.asked.slice(0, 12).map((a) => ({ atSec: a.atSec, text: a.text, topic: a.topic, answeredBy: answeredByHuman(a.atSec) ? ('human' as const) : ('agent' as const) })),
    confusionPoints: r.confused.slice(0, 6).map((c) => ({ atSec: c.atSec, screen: c.screen ? screenLabel(c.screen) : null, note: c.text })),
    objections: objections.slice(0, 6).map((e) => ({ atSec: e.at_sec, text: e.body.slice(0, 200), severity: 'medium' as const })),
    featureRequests: r.gaps.slice(0, 6).map((g) => ({ atSec: g.atSec, feature: g.feature, note: 'Asked for during the call; not in the product today.' })),
    handoffs: joined.slice(0, 4).map((e) => ({ atSec: e.at_sec, reason: e.topic ? `Needed a person for ${e.topic.replace(/_/g, ' ')}` : 'Prospect needed a person', who: (e.meta?.name as string | undefined) ?? null })),
    productActions,
    followUpEmail: {
      subject: `Thanks for seeing ${i.product}, ${first(i.prospectName)}`,
      body: `Hi ${first(i.prospectName)},\n\nThanks for taking the time to see ${i.product} today. We looked at ${recap}${i.goal ? `, with your goal of "${i.goal}" in mind` : ''}.${open}\n\n${i.nextStep ?? 'We will follow up shortly.'}\n\nBest,\n${i.ownerName ?? `The ${i.entityName} team`}`,
    },
  };
}

// ---------------------------------------------------------------------------------------------- model

/** The call as numbered lines the model can cite by their timestamp. */
export function transcriptFor(events: EventLike[]): string {
  const lines: string[] = [];
  for (const e of events) {
    const t = `[${e.at_sec}s ${mmss(e.at_sec)}]`;
    if (e.type === 'prospect_said') lines.push(`${t} PROSPECT: ${e.body}`);
    else if (e.type === 'agent_said') lines.push(`${t} METAMATE (AI): ${e.body}`);
    else if (e.type === 'teammate_said') lines.push(`${t} TEAMMATE ${String(e.meta?.name ?? '')}: ${e.body}`);
    else if (e.type === 'action') lines.push(`${t} SCREEN: ${e.body}`);
    else if (e.type === 'handoff' && ['invited', 'joined', 'completed', 'booked', 'no_answer', 'declined'].includes(e.meta?.stage)) lines.push(`${t} HANDOFF (${e.meta?.stage}): ${e.body}`);
    else if (e.type === 'question') lines.push(`${t} DETECTED QUESTION${e.topic ? ` [${e.topic}]` : ''}: ${e.body}`);
    else if (e.type === 'confusion') lines.push(`${t} DETECTED CONFUSION${e.screen ? ` on ${e.screen}` : ''}: ${e.body}`);
    else if (e.type === 'feature_gap') lines.push(`${t} DETECTED FEATURE GAP: ${String(e.meta?.feature ?? e.body)}`);
  }
  return lines.join('\n').slice(0, 24_000);
}

const SYSTEM = [
  'You are the Insights agent of MetaMate, an AI demo assistant. You turn one finished demo call into a report for the sales and product teams.',
  'Reply with ONE JSON object only, no prose, in this shape:',
  '{"summary":["<four short lines>"],"interestScore":{"value":0-100,"reason":"","evidence":[<seconds>]},"questions":[{"atSec":0,"text":"","topic":"","answeredBy":"agent|human|unanswered"}],"confusionPoints":[{"atSec":0,"screen":"","note":""}],"objections":[{"atSec":0,"text":"","severity":"low|medium|high"}],"featureRequests":[{"atSec":0,"feature":"","note":""}],"handoffs":[{"atSec":0,"reason":"","who":""}],"productActions":[{"action":"","why":"","evidence":[<seconds>]}],"followUpEmail":{"subject":"","body":""}}',
  'Rules:',
  '- EVERY claim must cite the call. "atSec" and every number in "evidence" is the number of seconds shown in square brackets at the start of a transcript line, copied exactly. Never cite a time that is not in the transcript.',
  '- Use only what the transcript shows. Never invent questions, prices, features, names or numbers. If something did not happen, return an empty list for it.',
  '- interestScore: 0 to 100 from real buying signals (pricing, trial, timeline, asked for a person, rating) against doubts (objections, confusion, short call). The reason is one sentence naming the signals.',
  '- "answeredBy" is "human" if a TEAMMATE line answers it, "agent" if METAMATE answered it, "unanswered" if neither did.',
  '- productActions: three to five concrete follow-ups for the product team (a fix, a feature to consider, a screen to simplify) taken from confusion, feature requests and objections.',
  '- followUpEmail: written for the sales or account owner to send to the prospect. Warm and short, under 150 words, mention what they saw and their goal, answer or acknowledge open questions honestly (never promise features or prices), and end with the agreed next step. Sign off with the owner name given, or the team.',
  '- Plain, specific language. No marketing words.',
].join('\n');

function userPrompt(i: InsightsInput): string {
  return [
    `Product: ${i.product} (company: ${i.entityName})`,
    `Prospect: ${i.prospectName}${i.prospectCompany ? `, ${i.prospectCompany}` : ''}. Stated goal: ${i.goal ?? 'not given'}.`,
    `Call length: ${i.durationSec}s. Prospect rating: ${i.rating === 1 ? 'helpful' : i.rating === -1 ? 'not helpful' : 'none'}.`,
    `Teammate who joined or was booked: ${i.ownerName ?? 'none'}. Agreed next step: ${i.nextStep ?? 'none recorded'}.`,
    '',
    'TRANSCRIPT AND EVENTS:',
    transcriptFor(i.events) || '(nothing was recorded)',
  ].join('\n');
}

function parse(raw: string): InsightsBody {
  const cleaned = raw.replace(/^```(?:json)?|```$/gim, '').trim();
  return schema.parse(JSON.parse(cleaned));
}

/**
 * Writes the report with the model, then checks every citation against the call. A bad answer gets one more
 * try with the problem spelled out; after that the rule-based report is used, so the page is never empty.
 */
export async function generateInsights(client: ChatClient | null, model: string, input: InsightsInput): Promise<Insights> {
  const now = new Date().toISOString();
  const valid = citableSeconds(input.events);
  const rules = (note: string): Insights => ({ ...anchorToCall(rulesInsights(input), valid), by: 'rules', generatedAt: now, note });
  if (!client) return rules('No OpenRouter key is set, so the built-in rules wrote this report');
  if (!input.events.some((e) => e.type === 'prospect_said' || e.type === 'agent_said')) return rules('The call has no conversation to analyse');

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: userPrompt(input) },
  ];
  let lastError = 'unknown error';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await client.chat({ model, messages, temperature: 0.2, max_tokens: 2800, reasoning: { effort: 'low' }, response_format: { type: 'json_object' } });
      const raw = res.choices[0]?.message.content ?? '';
      const body = anchorToCall(parse(raw), valid);
      return { ...body, by: 'model', model: res.model ?? model, generatedAt: now };
    } catch (e) {
      lastError = e instanceof Error ? e.message.slice(0, 200) : 'error';
      // Only a badly formed answer is worth a second try. A network or key problem will fail again.
      if (!(e instanceof SyntaxError) && !(e instanceof z.ZodError)) break;
      messages.push({ role: 'user', content: `Your last answer was not valid: ${lastError}. Reply again with ONE valid JSON object in the exact shape given.` });
    }
  }
  return rules(`The model could not be used (${lastError}), so the built-in rules wrote this report`);
}
