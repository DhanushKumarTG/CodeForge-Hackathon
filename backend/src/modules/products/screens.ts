import type { ProductMap } from '../../database/entities';
import { screenLabel } from '../calls/report';
import { DEMO_SCREENS } from './sample-map';

export interface ScreenRef {
  key: string;
  label: string;
}

/** The pages that can be shown for a product: its real pages when learned from a live site, otherwise the built-in sample screens. */
export function screensForMap(map: ProductMap | null | undefined): ScreenRef[] {
  if (map?.source === 'crawled' || map?.source === 'learned') {
    return (map.features ?? []).filter((f) => f.screen).map((f) => ({ key: f.screen as string, label: f.name }));
  }
  return DEMO_SCREENS.map((s) => ({ key: s as string, label: screenLabel(s) }));
}
