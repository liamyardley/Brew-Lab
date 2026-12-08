// bArIsta's "line of the day" on the Beans, History, Bean map and Home pages.
// Each spot shows one line that stays all day; dismissing it brings the next.
// Lines about your own coffee (an old bag, last brew's result) come before
// facts. Everything is worked out from the log; what's been shown or
// dismissed is kept on the device only. Respects Settings → Brew tips.

import type { Bean, Brew, Brewer, CafeTasting, Grinder, MethodKind } from './types';
import { METHODS } from './profiles';
import { daysOffRoast } from './util';
import { COFFEE_COUNTRIES, findCountries, findRegion, type CoffeeCountry } from './origins';
import { COUNTRY_STYLE, REGION_FACTS, beanFacts, countryFacts, generalFacts, methodFacts, regionFacts, type Fact } from './facts';
import { processIdsOf } from './badges';
import { applicableTips, emptyHistory } from './tips';

export interface Line extends Fact {
  /** "mine" lines are about your coffee and come first; facts and ideas (places to try) fill in. */
  kind: 'mine' | 'fact' | 'idea';
}

export interface DailyState {
  /** Spot → the line chosen today. */
  spots: Record<string, { day: string; key: string }>;
  /** Line key → when it was last shown. */
  shown: Record<string, string>;
  /** Line key → when it was dismissed (rests for a month). */
  dismissed: Record<string, string>;
}

const DAY = 86_400_000;
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hash = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * Today's line for a spot. Keeps today's pick if it's still relevant; otherwise
 * picks afresh: your-coffee lines first, then the facts shown longest ago (or
 * never), in an order that changes each day.
 */
export const pickDaily = (spot: string, lines: Line[], s: DailyState, now = new Date()): { line: Line | null; state: DailyState } => {
  const day = dayKey(now);
  const resting = (k: string) => !!s.dismissed[k] && now.getTime() - new Date(s.dismissed[k]).getTime() < 30 * DAY;
  const live = lines.filter((l) => !resting(l.key));
  const cur = s.spots[spot];
  const kept = cur?.day === day ? live.find((l) => l.key === cur.key) : undefined;
  if (kept) return { line: kept, state: s };
  if (!live.length) return { line: null, state: s };
  const mine = live.filter((l) => l.kind === 'mine');
  const pool = mine.length ? mine : live;
  const line = [...pool].sort((a, b) =>
    (s.shown[a.key] ?? '').localeCompare(s.shown[b.key] ?? '') || hash(day + spot + a.key) - hash(day + spot + b.key))[0];
  return {
    line,
    state: { ...s, spots: { ...s.spots, [spot]: { day, key: line.key } }, shown: { ...s.shown, [line.key]: now.toISOString() } },
  };
};

/** Dismiss today's line: it rests for a month, and the spot picks another. */
export const dismissDaily = (spot: string, key: string, s: DailyState, now = new Date()): DailyState => {
  const spots = { ...s.spots };
  delete spots[spot];
  return { ...s, spots, dismissed: { ...s.dismissed, [key]: now.toISOString() } };
};

// ---- What each page can say ---------------------------------------------------------

export interface DailyData {
  beans: Bean[];
  brews: Brew[];
  out: CafeTasting[];
  brewers: Brewer[];
  grinders: Grinder[];
  now: Date;
}

const mine = (key: string, text: string): Line => ({ key, text, kind: 'mine' });
const facts = (list: Fact[]): Line[] => list.map((f) => ({ ...f, kind: 'fact' }));
const usualDose = (brews: Brew[], beanId: string) =>
  [...brews].filter((b) => b.beanId === beanId).sort((a, b) => b.brewedAt.localeCompare(a.brewedAt))[0]?.doseG ?? 18;

/** Beans page: the state of your shelf, then facts about what's on it. */
export const beansLines = (d: DailyData): Line[] => {
  const shelf = d.beans.filter((b) => b.isActive && !b.wishlist && b.remainingWeightG > 0);
  const toBuy = d.beans.find((b) => b.wishlist);
  const out: Line[] = [];
  for (const b of shelf) {
    const days = daysOffRoast(b.roastDate, d.now);
    const dose = usualDose(d.brews, b.id);
    if (days !== null && days > 35) out.push(mine(`old:${b.id}`, `${b.name} is ${Math.floor(days / 7)} weeks off roast and fading. Use it up in milk drinks or cold brew.`));
    else if (days !== null && days < 5) out.push(mine(`rest:${b.id}`, `${b.name} was roasted ${days} day${days === 1 ? '' : 's'} ago. Give it a few more days before espresso; filter is fine now.`));
    if (b.remainingWeightG < 2 * dose) {
      const n = Math.max(1, Math.floor(b.remainingWeightG / dose));
      out.push(mine(`low:${b.id}`, `About ${n} dose${n === 1 ? '' : 's'} of ${b.name} left.${toBuy ? ` ${toBuy.roaster} ${toBuy.name} is on your To buy list.` : ''}`));
    }
  }
  if (shelf.length >= 3) out.push(mine(`many:${shelf.length}`, `${shelf.length} bags open. Freeze some in airtight single doses to keep them fresh.`));
  return [...out, ...facts(shelf.flatMap(beanFacts)), ...facts(generalFacts())];
};

/** History page: what and how you've been drinking, then facts about your usual method. */
export const historyLines = (d: DailyData): Line[] => {
  const byId = new Map(d.beans.map((b) => [b.id, b]));
  type C = { at: Date; method: MethodKind; bean?: Bean; origin?: string; process?: string; stars?: number };
  const cups: C[] = [
    ...d.brews.map((b) => { const bean = byId.get(b.beanId); return { at: new Date(b.brewedAt), method: b.method, bean, origin: bean?.originCountry, process: bean?.process, stars: b.tasting?.stars }; }),
    ...d.out.map((t) => { const bean = t.beanId ? byId.get(t.beanId) : undefined; return { at: new Date(t.tastedAt), method: t.method, bean, origin: bean?.originCountry ?? t.bean?.originCountry, process: bean?.process ?? t.bean?.process, stars: t.tasting?.stars }; }),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const out: Line[] = [];

  // This week.
  const week = cups.filter((c) => d.now.getTime() - c.at.getTime() < 7 * DAY);
  if (week.length >= 3) {
    const per = Object.entries(week.reduce<Record<string, number>>((m, c) => ({ ...m, [c.method]: (m[c.method] ?? 0) + 1 }), {}))
      .sort((a, b) => b[1] - a[1]).map(([m, n]) => `${n} ${METHODS[m as MethodKind].label.toLowerCase()}`);
    out.push(mine(`week:${dayKey(d.now)}`, `This week: ${week.length} cups (${per.join(', ')}).`));
  }
  // All one process lately.
  const last5 = cups.slice(0, 5).map((c) => processIdsOf(c.process)[0]);
  if (last5.length === 5 && last5[0] && last5.every((p) => p === last5[0]) && ['washed', 'natural', 'honey'].includes(last5[0])) {
    const other = last5[0] === 'washed' ? 'natural' : 'washed';
    out.push(mine(`same:${last5[0]}`, `Your last 5 cups were all ${last5[0]} coffees. Fancy a ${other} one for contrast?`));
  }
  // The origin you rate highest.
  const byOrigin = new Map<string, number[]>();
  for (const c of cups) {
    const cs = findCountries(c.origin);
    if (cs.length === 1 && c.stars !== undefined) byOrigin.set(cs[0].name, [...(byOrigin.get(cs[0].name) ?? []), c.stars]);
  }
  const best = [...byOrigin.entries()].filter(([, s]) => s.length >= 3).map(([n, s]) => ({ n, avg: s.reduce((a, b) => a + b, 0) / s.length, k: s.length }))
    .sort((a, b) => b.avg - a.avg)[0];
  if (best && byOrigin.size >= 2) out.push(mine(`best:${best.n}`, `You rate coffee from ${best.n} highest: ${best.avg.toFixed(1)} on average over ${best.k} cups.`));
  // A streak.
  const days = new Set(cups.map((c) => dayKey(c.at)));
  let streak = 0;
  for (let i = 0; days.has(dayKey(new Date(d.now.getFullYear(), d.now.getMonth(), d.now.getDate() - i))); i++) streak++;
  if (streak >= 3) out.push(mine(`streak:${dayKey(d.now)}`, `${streak} days in a row with coffee logged.`));

  const usual = Object.entries(cups.reduce<Record<string, number>>((m, c) => ({ ...m, [c.method]: (m[c.method] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0]?.[0];
  return [...out, ...facts(usual ? methodFacts(usual) : []), ...facts(generalFacts())];
};

/** Bean map overview: facts about the countries and regions you've tried, then places to try. */
export const mapLines = (d: DailyData): Line[] => {
  const tried = new Map<string, CoffeeCountry>();
  const regions: Fact[] = [];
  for (const b of d.beans.filter((x) => !x.wishlist)) {
    for (const c of findCountries(b.originCountry)) {
      tried.set(c.iso, c);
      const r = findRegion(c, b.region);
      if (r) regions.push(...regionFacts(c, r.name));
    }
  }
  for (const t of d.out) for (const c of findCountries(t.bean?.originCountry)) tried.set(c.iso, c);
  const untried = Object.keys(COUNTRY_STYLE).filter((n) => ![...tried.values()].some((c) => c.name === n));
  return [
    ...facts([...tried.values()].flatMap(countryFacts)),
    ...facts(regions),
    ...untried.map((n) => ({ key: `try:${n}`, text: `Nothing from ${n} on your map yet: ${COUNTRY_STYLE[n]}.`, kind: 'idea' as const })),
  ];
};

/** One country's page: its facts and its regions' facts. */
export const countryLines = (c: CoffeeCountry): Line[] =>
  facts([
    ...countryFacts(c),
    ...Object.keys(REGION_FACTS).filter((k) => k.startsWith(`${c.name}|`)).flatMap((k) => regionFacts(c, k.split('|')[1])),
  ]);

/** Home, above Brew again: what to do next with your last brew. */
export const homeLines = (d: DailyData): Line[] => {
  const last = [...d.brews].sort((a, b) => b.brewedAt.localeCompare(a.brewedAt))[0];
  if (!last) return [];
  const bean = d.beans.find((b) => b.id === last.beanId);
  if (!bean) return [];
  const out: Line[] = [];
  if (!last.tasting?.stars && !last.tasting?.bottleneck && d.now.getTime() - new Date(last.brewedAt).getTime() < 2 * DAY) {
    out.push(mine(`rate:${last.id}`, `How was your last ${bean.name}? Rate it and bArIsta can suggest what to change.`));
  }
  // The brew-form tips that act on last time's result or the bag's freshness (never recorded as shown here).
  const tips = applicableTips({
    now: d.now, method: last.method, bean, brewer: d.brewers.find((b) => b.id === last.brewerId),
    grinder: d.grinders.find((g) => g.id === last.grinderId), beans: d.beans, brews: d.brews, brewers: d.brewers, grinders: d.grinders, out: d.out,
  }, emptyHistory()).filter((t) => t.urgent && t.id !== 'A1');
  out.push(...tips.map((t) => mine(`home:${t.key}`, t.text)));
  return [...out, ...facts(beanFacts(bean))];
};

/** For the tests: every coffee country has a page. */
export const countryOf = (iso: string) => COFFEE_COUNTRIES.find((c) => c.iso === iso);

// ---- Storage on this device -----------------------------------------------------------

const STORE = 'brewlab:daily';
export const loadDaily = (): DailyState => {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<DailyState>;
    return { spots: s.spots ?? {}, shown: s.shown ?? {}, dismissed: s.dismissed ?? {} };
  } catch {
    return { spots: {}, shown: {}, dismissed: {} };
  }
};
export const saveDaily = (s: DailyState) => {
  try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private mode */ }
};
