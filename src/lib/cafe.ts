// Coffees tasted while out: drink quick picks, map links and per-café summaries.

import type { CafeBean, CafeTasting, MethodKind } from './types';

/** Starting quick picks per method; drinks you have typed before are added to these. */
export const CAFE_DRINKS: Record<MethodKind, string[]> = {
  espresso: ['Espresso', 'Flat white', 'Cortado', 'Cappuccino', 'Latte', 'Macchiato', 'Piccolo', 'Americano', 'Long black', 'Iced latte'],
  filter: ['Batch brew', 'V60', 'Chemex', 'Kalita', 'Iced filter'],
  immersion: ['AeroPress', 'French press', 'Clever', 'Siphon'],
  coldbrew: ['Cold brew', 'Nitro cold brew', 'Cold brew tonic'],
  moka: ['Moka', 'Café con leche', 'Cafecito'],
};

/** Opens the spot in whatever maps app the phone uses. No API key needed. */
export const mapLink = (p: { lat: number; lng: number }) =>
  `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

/** "Square Mile · Red Brick" or the origin, for list rows. */
export const describeCafeBean = (b?: CafeBean): string =>
  b ? [b.roaster, b.name ?? [b.originCountry, b.process].filter(Boolean).join(' ')].filter(Boolean).join(' · ') : '';

/** Same café whatever the capitalisation or stray spaces. */
export const cafeKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

export interface CafeSummary {
  name: string;
  visits: number;
  /** Average bean rating, rounded to 0.1; null if nothing rated. */
  rating: number | null;
  rated: number;
  last: string;
  place?: { lat: number; lng: number };
  tastings: CafeTasting[];
}

/** Your most-visited cafés: most cups first, then higher rated, then most recent. */
export const topCafes = (cafes: CafeSummary[], n = 5): CafeSummary[] =>
  [...cafes]
    .sort((a, b) => b.visits - a.visits || (b.rating ?? -1) - (a.rating ?? -1) || b.last.localeCompare(a.last))
    .slice(0, n);

/** One entry per café, most recently visited first. */
export const summariseCafes = (list: CafeTasting[]): CafeSummary[] => {
  const byKey = new Map<string, CafeTasting[]>();
  for (const t of list) {
    const k = cafeKey(t.cafe);
    byKey.set(k, [...(byKey.get(k) ?? []), t]);
  }
  return [...byKey.values()]
    .map((ts) => {
      const sorted = [...ts].sort((a, b) => b.tastedAt.localeCompare(a.tastedAt));
      const stars = sorted.map((t) => t.tasting?.stars).filter((s): s is number => s !== undefined);
      return {
        name: sorted[0].cafe,
        visits: sorted.length,
        rating: stars.length ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10 : null,
        rated: stars.length,
        last: sorted[0].tastedAt,
        place: sorted.find((t) => t.place)?.place,
        tastings: sorted,
      };
    })
    .sort((a, b) => b.last.localeCompare(a.last));
};
