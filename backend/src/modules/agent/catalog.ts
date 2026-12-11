import type { ProductMap } from '../../database/entities';

export interface CatalogScreen {
  id: string;
  path: string;
  aliases: string[];
  short: string;
  long: string;
  navLabel?: string;
}

export interface CatalogWorkflow {
  id: string;
  name: string;
  persona?: string;
  status: 'passed' | 'failed' | 'avoid';
  note?: string | null;
  steps: string[];
}

export interface Catalog {
  productName: string;
  productUrl: string | null;
  source: string;
  screens: CatalogScreen[];
  workflows: CatalogWorkflow[];
  vocabulary: { use: string; avoid: string }[];
  avoid: string[];
}

export const pausedLine = 'Paused here. Say resume, re-explain, or go to another screen.';
export const tourStartLine = 'Starting the product walkthrough.';
export const tourEndCancel = 'Stopped. Say resume, go to a screen, or start to begin again.';
export const helpLine = 'Say start for a walkthrough, pause, resume, or ask me to show a screen from this product.';
export const emptyMapLine =
  'This product does not have an approved map yet. Ask the seller to run Learn and approve the product, then I can demo the real screens.';

export function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'screen'
  );
}

function screenIdFor(feature: { name: string; screen?: string }): string {
  if (feature.screen?.startsWith('/')) return slug(feature.screen);
  return slug(feature.screen || feature.name);
}

function screensFromMap(map: ProductMap | null | undefined): CatalogScreen[] {
  const out: CatalogScreen[] = [];
  const seen = new Set<string>();
  for (const feature of map?.features ?? []) {
    const id = screenIdFor(feature);
    if (seen.has(id)) continue;
    seen.add(id);
    const path = feature.screen?.startsWith('/') ? feature.screen : feature.screen || id;
    const aliases = [feature.name, id, path, feature.navLabel, ...(feature.keywords ?? [])]
      .map((x) => String(x ?? '').toLowerCase().trim())
      .filter((x) => x.length > 1);
    out.push({
      id,
      path,
      aliases: [...new Set(aliases)],
      short: `${feature.name} — ${feature.purpose}`.slice(0, 180),
      long: feature.purpose,
      navLabel: feature.navLabel,
    });
  }
  return out;
}

function resolveStep(step: string, screens: CatalogScreen[]): string {
  const lower = step.toLowerCase().trim();
  const exact = screens.find((s) => s.id === step || s.path === step || s.aliases.includes(lower));
  if (exact) return exact.id;
  const contained = screens
    .flatMap((s) => s.aliases.filter((a) => a.length > 2).map((alias) => ({ alias, screen: s })))
    .sort((a, b) => b.alias.length - a.alias.length)
    .find(({ alias }) => lower.includes(alias));
  return contained?.screen.id ?? slug(step);
}

function workflowsFrom(
  map: ProductMap | null | undefined,
  routes: CatalogRoute[] | undefined,
  screens: CatalogScreen[],
): CatalogWorkflow[] {
  const fromRoutes = (routes ?? [])
    .filter((r) => (r.steps ?? []).length)
    .map((r, i) => ({
      id: slug(r.name) || `route-${i + 1}`,
      name: r.name,
      persona: r.persona,
      status: (r.status as CatalogWorkflow['status']) || 'passed',
      note: r.note ?? null,
      steps: r.steps.map((s) => resolveStep(s, screens)).filter((id) => screens.some((x) => x.id === id)),
    }))
    .filter((w) => w.steps.length);

  if (fromRoutes.length) return fromRoutes;

  return (map?.workflows ?? [])
    .map((w, i) => ({
      id: w.id || slug(w.name) || `flow-${i + 1}`,
      name: w.name,
      status: (w.status as CatalogWorkflow['status']) || 'passed',
      steps: (w.steps ?? []).map((s) => resolveStep(s, screens)).filter(Boolean),
    }))
    .filter((w) => w.steps.length);
}

export interface CatalogRoute {
  name: string;
  persona?: string;
  steps: string[];
  status?: string;
  note?: string | null;
}

/** Build the live demo playbook from this product only. No S2P / TaskNest fallback catalog. */
export function catalogFromProduct(opts: {
  name: string;
  url?: string | null;
  map?: ProductMap | null;
  routes?: CatalogRoute[];
}): Catalog {
  const screens = screensFromMap(opts.map);
  return {
    productName: opts.name,
    productUrl: opts.url ?? null,
    source: opts.map?.source ?? 'empty',
    screens,
    workflows: workflowsFrom(opts.map, opts.routes, screens),
    vocabulary: opts.map?.vocabulary ?? [],
    avoid: opts.map?.avoid ?? [],
  };
}

export function screenIds(catalog: Catalog): string[] {
  return catalog.screens.map((s) => s.id);
}

export function workflowIds(catalog: Catalog): string[] {
  return catalog.workflows.filter((w) => w.status === 'passed').map((w) => w.id);
}

export function getScreen(catalog: Catalog, id: string | null | undefined): CatalogScreen | null {
  if (!id) return null;
  const lower = id.toLowerCase();
  return (
    catalog.screens.find((s) => s.id === id || s.path === id || s.aliases.includes(lower)) ?? null
  );
}

export function getWorkflow(catalog: Catalog, id: string | null | undefined): CatalogWorkflow | null {
  if (!id) return null;
  return catalog.workflows.find((w) => w.id === id || w.name.toLowerCase() === id.toLowerCase()) ?? null;
}

export function primaryWorkflow(catalog: Catalog): CatalogWorkflow | null {
  return catalog.workflows.find((w) => w.status === 'passed') ?? catalog.workflows[0] ?? null;
}

export function nextScreenId(catalog: Catalog, id: string | null | undefined): string | null {
  const i = catalog.screens.findIndex((s) => s.id === id);
  if (i < 0 || i + 1 >= catalog.screens.length) return null;
  return catalog.screens[i + 1]!.id;
}

export function nextWorkflowStep(workflow: CatalogWorkflow, currentScreenId: string | null | undefined): string | null {
  if (!currentScreenId) return workflow.steps[0] ?? null;
  const i = workflow.steps.indexOf(currentScreenId);
  if (i < 0) return workflow.steps[0] ?? null;
  return workflow.steps[i + 1] ?? null;
}

export function matchScreen(text: string, catalog: Catalog): CatalogScreen | null {
  const t = String(text ?? '').toLowerCase();
  const pairs = catalog.screens
    .flatMap((s) => s.aliases.map((alias) => ({ alias, screen: s })))
    .sort((a, b) => b.alias.length - a.alias.length);
  for (const { alias, screen } of pairs) {
    if (alias.length > 2 && t.includes(alias)) return screen;
  }
  return null;
}

export function matchWorkflow(text: string, catalog: Catalog): CatalogWorkflow | null {
  const t = String(text ?? '').toLowerCase();
  let best: { wf: CatalogWorkflow; score: number } | null = null;
  for (const wf of catalog.workflows.filter((w) => w.status === 'passed')) {
    const name = wf.name.toLowerCase();
    let score = 0;
    if (t.includes(name)) score += 10;
    for (const word of name.split(/[^a-z0-9]+/).filter((w) => w.length > 3)) {
      if (t.includes(word)) score += 2;
    }
    if (score > 0 && (!best || score > best.score)) best = { wf, score };
  }
  return best && best.score >= 4 ? best.wf : null;
}

export function shortLine(catalog: Catalog, id: string | null | undefined): string {
  return getScreen(catalog, id)?.short ?? '';
}

export function longLine(catalog: Catalog, id: string | null | undefined): string {
  return getScreen(catalog, id)?.long ?? '';
}

export function knowledgeBlock(catalog: Catalog): string {
  const screens = catalog.screens.map((s) => `- ${s.id} (${s.path}): ${s.short} ${s.long}`).join('\n');
  const flows = catalog.workflows
    .filter((w) => w.status === 'passed')
    .map((w) => `- ${w.id}: ${w.name} [${w.steps.join(' → ')}]`)
    .join('\n');
  const vocab = catalog.vocabulary.map((v) => `say "${v.use}", not "${v.avoid}"`).join('; ');
  const avoid = catalog.avoid.length ? catalog.avoid.join(', ') : 'none listed';
  return `SCREENS:\n${screens || '(none)'}\n\nWORKFLOWS:\n${flows || '(none)'}\n\nVOCABULARY: ${vocab || 'use the product’s own words'}\nDO NOT SHOW: ${avoid}`;
}

export function answerQuestion(text: string, catalog: Catalog): string | null {
  const screen = matchScreen(text, catalog);
  if (screen) return screen.long;
  const wf = matchWorkflow(text, catalog);
  if (wf) return `${wf.name}. I can walk it: ${wf.steps.map((id) => getScreen(catalog, id)?.short || id).join('; ')}`;
  if (/what can you show|help/.test(text.toLowerCase())) {
    const names = catalog.screens.slice(0, 6).map((s) => s.id).join(', ');
    return names ? `I can show ${names}, or start a walkthrough.` : emptyMapLine;
  }
  return null;
}

export function resolveScreenPath(catalog: Catalog, idOrPath: string): string {
  const screen = getScreen(catalog, idOrPath);
  if (screen) return screen.path;
  return idOrPath;
}
