import { z } from 'zod';
import type { ProductMap } from '../../database/entities';
import type { ChatClient } from '../agent/openrouter.client';
import type { PageDigest } from './browser-learner.service';

/** Models write a little over any limit now and then. Trim the text instead of throwing the whole answer away. */
const text = (n: number) => z.string().transform((s) => s.trim().slice(0, n));

const mapSchema = z.object({
  features: z.array(z.object({ name: text(80), purpose: text(300), screen: text(200).optional(), keywords: z.array(text(40)).default([]).transform((k) => k.slice(0, 12)) })).transform((a) => a.slice(0, 40)),
  workflows: z.array(z.object({ name: text(100), steps: z.array(text(120)).transform((s) => s.slice(0, 8)) })).default([]).transform((a) => a.filter((w) => w.steps.length).slice(0, 10)),
  vocabulary: z.array(z.object({ use: text(60), avoid: text(60) })).default([]).transform((a) => a.slice(0, 10)),
  avoid: z.array(text(160)).default([]).transform((a) => a.slice(0, 10)),
});

export interface Analysis {
  map: ProductMap;
  by: 'model' | 'heuristics';
  model?: string;
  note?: string;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

function digestText(pages: PageDigest[], practice: string[]): string {
  const notes = practice.length ? `\n\nHANDS-ON LOG (what was actually done in the product, in order, and what happened):\n${practice.map((p) => `- ${p}`).join('\n')}` : '';
  return (
    pages
    .map(
      (p, i) =>
        `PAGE ${i + 1}  path: ${p.path}  title: ${p.title}  ${p.afterLogin ? '(after sign-in)' : '(public)'}\n` +
        `headings: ${p.headings.join(' | ') || '-'}\nmenu: ${p.menu.join(' | ') || '-'}\nbuttons: ${p.buttons.join(' | ') || '-'}\nfields: ${p.fields.join(' | ') || '-'}\ntext: ${clip(p.text, 500)}`,
    )
    .join('\n\n')
    .slice(0, 14000) + notes.slice(0, 6000)
  );
}

/** The map without a model: page titles and headings. Honest but shallow. */
export function heuristicMap(pages: PageDigest[]): ProductMap {
  const features = pages
    .filter((p) => p.ok)
    .map((p) => ({
      name: p.title,
      purpose: clip(p.headings.slice(1, 3).join('. ') || p.text, 200),
      screen: p.path,
      keywords: [...new Set(`${p.title} ${p.headings.join(' ')} ${p.menu.join(' ')}`.toLowerCase().match(/[a-z]{4,}/g) ?? [])].slice(0, 12),
    }));
  return { source: 'crawled', pagesVisited: pages.length, features, workflows: [], vocabulary: [], avoid: [] };
}

/**
 * Asks the model to turn what the browser saw into a product map: what each screen is for,
 * the stories worth demoing, the words to use and what to keep off the screen. Only screens
 * the browser really visited are kept, so the agent can never "show" a page that does not exist.
 */
export async function analyseProduct(client: ChatClient | null, model: string, productName: string, pages: PageDigest[], practice: string[] = []): Promise<Analysis> {
  const fallback = (note: string): Analysis => ({ map: heuristicMap(pages), by: 'heuristics', note });
  if (!client) return fallback('No OpenRouter key is set, so page titles were used');
  const visited = new Map(pages.filter((p) => p.ok).map((p) => [p.path, p]));
  if (!visited.size) return fallback('No page loaded properly');

  const system = [
    `You are writing the knowledge base for a sales demo agent that will present the product "${productName}" to prospects.`,
    'You get notes taken by a browser that explored the product after signing in. Reply with ONE JSON object only, no prose, with this shape:',
    '{"features":[{"name":"","purpose":"","screen":"<path exactly as given>","keywords":[""]}],"workflows":[{"name":"","steps":[""]}],"vocabulary":[{"use":"","avoid":""}],"avoid":[""]}',
    'Rules:',
    '- One feature per meaningful screen. "name" is a plain, customer-friendly name (not the page title if that is generic). "purpose" is one or two sentences on what a person does there and why it helps them.',
    '- "screen" must be one of the paths in the notes. Never invent paths, features or numbers. If a page shows little, describe only what the notes support.',
    '- "workflows" are 2 to 5 short end-to-end stories a demo could tell, using only screens and actions in the notes. When a HANDS-ON LOG is present, base them on what really worked there (sign-up, sign-in, creating records) and note any step that failed or needed a specific field.',
    '- "vocabulary": the product\'s own words to use and generic words to avoid. "avoid": things not to show live (settings with secrets, personal data, destructive actions).',
  ].join('\n');

  try {
    const res = await client.chat({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: digestText(pages, practice) },
      ],
      temperature: 0.2,
      reasoning: { effort: 'low' },
      response_format: { type: 'json_object' },
    });
    const raw = (res.choices[0]?.message.content ?? '').replace(/^```(?:json)?|```$/gim, '').trim();
    const parsed = mapSchema.parse(JSON.parse(raw));
    const features = parsed.features
      .map((f) => ({ ...f, ...(f.screen && visited.has(f.screen) ? {} : { screen: undefined as string | undefined }) }))
      .map(({ screen, ...rest }) => (screen ? { ...rest, screen } : rest));
    if (!features.length) return fallback('The model returned no features');
    const map: ProductMap = { source: 'crawled', pagesVisited: pages.length, features, workflows: parsed.workflows, vocabulary: parsed.vocabulary, avoid: parsed.avoid };
    return { map, by: 'model', model: res.model ?? model };
  } catch (e) {
    return fallback(`The model could not be used (${e instanceof Error ? e.message.slice(0, 100) : 'error'}), so page titles were used`);
  }
}
