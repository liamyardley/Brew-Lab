// Phase 5 analytics. Brews and café tastings are flattened into one list of
// "cups" so every question (what do I rate highest, how is it trending, where
// is my sweet spot) is a small pure function over that list.

import type { Bean, Brew, Brewer, Bottleneck, CafeTasting, MethodKind, Tasting } from './types';
import { averageBalance, BOTTLENECKS, type BalanceKey } from './tasting';
import { FLAVOUR_WHEEL, locateFlavour } from './flavours';
import { daysOffRoast } from './util';
import { normaliseCountry } from './origins';

export interface Cup {
  id: string;
  kind: 'brew' | 'out';
  at: string;
  method: MethodKind;
  stars?: number;
  tasting?: Tasting;
  bottleneck?: Bottleneck;
  beanId?: string;
  bean?: string;
  roaster?: string;
  origin?: string;
  process?: string;
  roast?: string;
  brewer?: string;
  cafe?: string;
  drink?: string;
  grinderId?: string;
  grind?: number;
  doseG?: number;
  ratio?: number;
  tempC?: number;
  timeS?: number;
  daysOff?: number;
}

const tidy = (s?: string) => (s?.trim() ? s.trim() : undefined);

export const toCups = (
  brews: Brew[], out: CafeTasting[],
  lookups: { beans: Map<string, Bean>; brewers: Map<string, Brewer> },
): Cup[] => {
  const home = brews.map((b): Cup => {
    const bean = lookups.beans.get(b.beanId);
    return {
      id: b.id, kind: 'brew', at: b.brewedAt, method: b.method, stars: b.tasting?.stars, tasting: b.tasting,
      bottleneck: b.tasting?.bottleneck, beanId: b.beanId, bean: bean?.name, roaster: tidy(bean?.roaster),
      origin: tidy(normaliseCountry(bean?.originCountry)), process: tidy(bean?.process), roast: bean?.roastLevel,
      brewer: lookups.brewers.get(b.brewerId)?.name, drink: b.drink?.name, grinderId: b.grinderId, grind: b.grindSetting,
      doseG: b.doseG, ratio: b.doseG > 0 && b.outG > 0 ? Math.round((b.outG / b.doseG) * 10) / 10 : undefined,
      tempC: b.waterTempC, timeS: b.totalTimeS, daysOff: daysOffRoast(bean?.roastDate, b.brewedAt) ?? undefined,
    };
  });
  const cafe = out.map((t): Cup => {
    const bean = t.beanId ? lookups.beans.get(t.beanId) : undefined;
    return {
      id: t.id, kind: 'out', at: t.tastedAt, method: t.method, stars: t.tasting?.stars, tasting: t.tasting,
      beanId: t.beanId, bean: bean?.name ?? tidy(t.bean?.name), roaster: tidy(bean?.roaster ?? t.bean?.roaster),
      origin: tidy(normaliseCountry(bean?.originCountry ?? t.bean?.originCountry)), process: tidy(bean?.process ?? t.bean?.process),
      roast: bean?.roastLevel, cafe: t.cafe, drink: t.drink,
    };
  });
  return [...home, ...cafe].sort((a, b) => a.at.localeCompare(b.at));
};

// ---- Filters ---------------------------------------------------------------

export type Scope = 'all' | 'home' | 'out' | MethodKind;
export type Period = 30 | 90 | 365 | 'all';

export const filterCups = (cups: Cup[], scope: Scope, period: Period, now = new Date()): Cup[] => {
  const since = period === 'all' ? '' : new Date(now.getTime() - period * 86_400_000).toISOString();
  return cups.filter((c) => {
    if (c.at < since) return false;
    if (scope === 'all') return true;
    if (scope === 'home') return c.kind === 'brew';
    if (scope === 'out') return c.kind === 'out';
    return c.method === scope;
  });
};

// ---- Basics ----------------------------------------------------------------

export const mean = (xs: number[]): number | null =>
  xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;

export const rated = (cups: Cup[]) => cups.filter((c): c is Cup & { stars: number } => c.stars !== undefined);

/** Share of rated home brews tagged "spot on", 0–100; null with none tagged. */
export const spotOnRate = (cups: Cup[]): number | null => {
  const tagged = cups.filter((c) => c.kind === 'brew' && c.bottleneck);
  if (!tagged.length) return null;
  return Math.round((tagged.filter((c) => c.bottleneck === 'spot_on').length / tagged.length) * 100);
};

// ---- Rankings --------------------------------------------------------------

export type Dimension = 'origin' | 'process' | 'roast' | 'roaster' | 'bean' | 'brewer' | 'cafe' | 'drink';

export const DIMENSIONS: { value: Dimension; label: string }[] = [
  { value: 'origin', label: 'Origin' },
  { value: 'process', label: 'Process' },
  { value: 'roast', label: 'Roast' },
  { value: 'roaster', label: 'Roaster' },
  { value: 'bean', label: 'Bean' },
  { value: 'brewer', label: 'Brewer' },
  { value: 'cafe', label: 'Café' },
  { value: 'drink', label: 'Drink' },
];

export interface Ranked { label: string; avg: number; n: number }

/** Average rating per value of a dimension, best first (ties: more cups first). */
export const rankBy = (cups: Cup[], dim: Dimension): Ranked[] => {
  const groups = new Map<string, { label: string; stars: number[] }>();
  for (const c of rated(cups)) {
    const v = c[dim];
    if (!v) continue;
    const k = v.toLowerCase();
    const g = groups.get(k) ?? { label: v, stars: [] };
    g.stars.push(c.stars);
    groups.set(k, g);
  }
  return [...groups.values()]
    .map((g) => ({ label: g.label, avg: mean(g.stars)!, n: g.stars.length }))
    .sort((a, b) => b.avg - a.avg || b.n - a.n || a.label.localeCompare(b.label));
};

// ---- Over time -------------------------------------------------------------

export interface TrendPoint { id: string; kind: Cup['kind']; at: string; stars: number; rolling: number; label: string }

/** Each rated cup, plus the average of it and the cups just before it. */
export const ratingTrend = (cups: Cup[], window = 5): TrendPoint[] => {
  const list = rated(cups);
  return list.map((c, i) => {
    const slice = list.slice(Math.max(0, i - window + 1), i + 1).map((x) => x.stars);
    return {
      id: c.id, kind: c.kind, at: c.at, stars: c.stars,
      rolling: Math.round((slice.reduce((a, b) => a + b, 0) / slice.length) * 100) / 100,
      label: [c.drink ?? c.bean, c.cafe ?? c.brewer].filter(Boolean).join(' · ') || 'Cup',
    };
  });
};

// ---- Taste -----------------------------------------------------------------

export const LOVED = 4;

/** The average taste profile of cups you loved (4+ beans) against the rest. */
export const profileSplit = (cups: Cup[]) => {
  const r = rated(cups);
  const loved = r.filter((c) => c.stars >= LOVED);
  const rest = r.filter((c) => c.stars < LOVED);
  return {
    loved: averageBalance(loved.map((c) => c.tasting)),
    rest: averageBalance(rest.map((c) => c.tasting)),
    nLoved: loved.filter((c) => Object.keys(averageBalance([c.tasting])).length).length,
    nRest: rest.filter((c) => Object.keys(averageBalance([c.tasting])).length).length,
  };
};

/** Axes where loved cups differ most from the rest, biggest gap first. */
export const profileGaps = (loved: Partial<Record<BalanceKey, number>>, rest: Partial<Record<BalanceKey, number>>) =>
  (Object.keys(loved) as BalanceKey[])
    .filter((k) => rest[k] !== undefined)
    .map((k) => ({ key: k, diff: Math.round((loved[k]! - rest[k]!) * 10) / 10 }))
    .filter((g) => Math.abs(g.diff) >= 0.5)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

export interface FamilyCount { name: string; colour: string; count: number; avg: number | null }
export interface NoteCount { note: string; count: number; colour?: string }

/** How often each flavour family (and note) turns up in your cups. */
export const flavourStats = (cups: Cup[]) => {
  const fam = new Map<string, { count: number; stars: number[] }>();
  const notes = new Map<string, NoteCount>();
  for (const c of cups) {
    const seen = new Set<string>();
    for (const n of c.tasting?.notes ?? []) {
      const k = n.toLowerCase();
      const hit = locateFlavour(n);
      const existing = notes.get(k);
      notes.set(k, { note: existing?.note ?? n, count: (existing?.count ?? 0) + 1, colour: hit?.family.colour });
      if (hit && !seen.has(hit.family.name)) {
        seen.add(hit.family.name);
        const f = fam.get(hit.family.name) ?? { count: 0, stars: [] };
        f.count++;
        if (c.stars !== undefined) f.stars.push(c.stars);
        fam.set(hit.family.name, f);
      }
    }
  }
  const families: FamilyCount[] = FLAVOUR_WHEEL
    .filter((f) => fam.has(f.name))
    .map((f) => ({ name: f.name, colour: f.colour, count: fam.get(f.name)!.count, avg: mean(fam.get(f.name)!.stars) }))
    .sort((a, b) => b.count - a.count);
  const top = [...notes.values()].sort((a, b) => b.count - a.count || a.note.localeCompare(b.note));
  return { families, notes: top };
};

/** What went wrong, most common first (home brews only). */
export const bottleneckCounts = (cups: Cup[]) =>
  BOTTLENECKS
    .map((b) => ({ value: b.value, label: b.label, count: cups.filter((c) => c.kind === 'brew' && c.bottleneck === b.value).length }))
    .filter((b) => b.count > 0)
    .sort((a, b) => b.count - a.count);

// ---- Dial-in ---------------------------------------------------------------

export type Axis = 'grind' | 'ratio' | 'tempC' | 'daysOff' | 'doseG' | 'timeS';

export const AXES: { value: Axis; label: string; unit: string }[] = [
  { value: 'grind', label: 'Grind', unit: '' },
  { value: 'ratio', label: 'Ratio', unit: '1:' },
  { value: 'tempC', label: 'Temp', unit: '°C' },
  { value: 'daysOff', label: 'Days off roast', unit: 'd' },
  { value: 'doseG', label: 'Dose', unit: 'g' },
  { value: 'timeS', label: 'Time', unit: 's' },
];

export interface ScatterPoint { id: string; x: number; y: number }

/**
 * Rated home brews of one method with a value on this axis. Grind settings
 * only compare on the same grinder, so grind uses the grinder you rated most.
 */
export const scatter = (cups: Cup[], method: MethodKind, axis: Axis): { points: ScatterPoint[]; grinderId?: string } => {
  let list = rated(cups).filter((c) => c.kind === 'brew' && c.method === method && c[axis] !== undefined);
  let grinderId: string | undefined;
  if (axis === 'grind') {
    const counts = new Map<string, number>();
    for (const c of list) if (c.grinderId) counts.set(c.grinderId, (counts.get(c.grinderId) ?? 0) + 1);
    grinderId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    list = list.filter((c) => c.grinderId === grinderId);
  }
  return { points: list.map((c) => ({ id: c.id, x: c[axis] as number, y: c.stars })), grinderId };
};

/** Pearson correlation; null when there is too little spread to say. */
export const correlation = (pts: ScatterPoint[]): number | null => {
  if (pts.length < 3) return null;
  const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
  const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  let sxy = 0, sxx = 0, syy = 0;
  for (const p of pts) {
    sxy += (p.x - mx) * (p.y - my);
    sxx += (p.x - mx) ** 2;
    syy += (p.y - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
};

/** Plain-words reading of a correlation, cautious with few cups. */
export const describeCorrelation = (r: number | null, n: number, axisLabel: string): string => {
  if (r === null || n < 5) return `Log and rate at least 5 brews with different ${axisLabel.toLowerCase()} settings to see a pattern.`;
  const a = Math.abs(r);
  if (a < 0.2) return `No clear link between ${axisLabel.toLowerCase()} and your rating yet.`;
  const strength = a >= 0.6 ? 'clearly' : a >= 0.4 ? 'tend to' : 'slightly';
  const dir = r > 0 ? 'higher' : 'lower';
  return strength === 'clearly'
    ? `You clearly rate cups with a ${dir} ${axisLabel.toLowerCase()} better (${n} brews).`
    : `You ${strength} rate cups with a ${dir} ${axisLabel.toLowerCase()} better (${n} brews).`;
};

export interface SweetSpot { n: number; ranges: { axis: Axis; min: number; max: number }[]; grinderId?: string }

/** The settings range of the brews you loved, per method. Needs two loved brews. */
export const sweetSpot = (cups: Cup[], method: MethodKind): SweetSpot | null => {
  const loved = rated(cups).filter((c) => c.kind === 'brew' && c.method === method && c.stars >= LOVED);
  if (loved.length < 2) return null;
  const ranges: SweetSpot['ranges'] = [];
  const grinder = scatter(loved, method, 'grind').grinderId;
  for (const axis of ['ratio', 'grind', 'tempC', 'doseG', 'timeS'] as Axis[]) {
    const vals = loved.filter((c) => (axis === 'grind' ? c.grinderId === grinder : true)).map((c) => c[axis]).filter((v): v is number => typeof v === 'number');
    if (vals.length >= 2) ranges.push({ axis, min: Math.min(...vals), max: Math.max(...vals) });
  }
  return { n: loved.length, ranges, grinderId: grinder };
};

/** The method with the most rated home brews, to open the dial-in chart on. */
export const busiestMethod = (cups: Cup[]): MethodKind | undefined => {
  const counts = new Map<MethodKind, number>();
  for (const c of rated(cups)) if (c.kind === 'brew') counts.set(c.method, (counts.get(c.method) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
};
