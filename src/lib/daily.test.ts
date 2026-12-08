import { describe, expect, it } from 'vitest';
import type { Bean, Brew, CafeTasting } from './types';
import { findCountries, normaliseCountry, splitOrigin } from './origins';
import { summariseOrigins } from './beanMap';
import { badgeStates } from './badges';
import { beanFacts, countryFacts, generalFacts, methodFacts } from './facts';
import { COFFEE_COUNTRIES } from './origins';
import { beansLines, countryLines, dismissDaily, historyLines, homeLines, mapLines, pickDaily, type DailyData, type DailyState, type Line } from './daily';
import { cleanReasons } from './advice';

const NOW = new Date('2026-12-08T09:00:00');
const daysAgo = (n: number) => { const d = new Date(NOW.getTime() - n * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const bean = (id: string, extra: Partial<Bean> = {}): Bean => ({
  id, name: `Bean ${id}`, roaster: 'R', initialWeightG: 250, remainingWeightG: 200, roasterNotes: [], discoveredNotes: [],
  isActive: true, createdAt: '2026-11-01', updatedAt: '', ...extra,
});
let n = 0;
const brew = (beanId: string, hoursAgo: number, extra: Partial<Brew> = {}): Brew => ({
  id: `b${++n}`, method: 'espresso', beanId, brewerId: 'x', doseG: 18, outG: 36, stages: [],
  brewedAt: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(), createdAt: '', updatedAt: '', ...extra,
} as Brew);
const data = (d: Partial<DailyData>): DailyData => ({ beans: [], brews: [], out: [], brewers: [], grinders: [], now: NOW, ...d });
const empty = (): DailyState => ({ spots: {}, shown: {}, dismissed: {} });

describe('blends', () => {
  it('reads several countries from one origin, however they are separated', () => {
    expect(findCountries('Brazil, Colombia').map((c) => c.name)).toEqual(['Brazil', 'Colombia']);
    expect(findCountries('ethiopia / kenya').map((c) => c.name)).toEqual(['Ethiopia', 'Kenya']);
    expect(findCountries('Brasil & India; Uganda').map((c) => c.name)).toEqual(['Brazil', 'India', 'Uganda']);
    expect(findCountries('Kenya-Rwanda').map((c) => c.name)).toEqual(['Kenya', 'Rwanda']);
    expect(findCountries('Papua New Guinea and Brazil').map((c) => c.name)).toEqual(['Papua New Guinea', 'Brazil']);
    // Names with their own hyphen or space stay whole.
    expect(findCountries('Timor-Leste').map((c) => c.name)).toEqual(['Timor-Leste']);
    expect(splitOrigin('Costa Rica')).toEqual(['Costa Rica']);
  });

  it('tidies each part of a blend and keeps unknown parts as typed', () => {
    expect(normaliseCountry('brasil/ethiopia')).toBe('Brazil, Ethiopia');
    expect(normaliseCountry('Brazil, Ethopia')).toBe('Brazil, Ethopia');
    expect(normaliseCountry('House blend')).toBe('House blend');
  });

  it('counts a blend for each country on the map, shading each by its share', () => {
    const beans = [bean('a', { originCountry: 'Brazil' }), bean('b', { originCountry: 'Brazil, Colombia' })];
    const s = summariseOrigins('beans', beans, [], []);
    const brazil = s.countries.find((c) => c.country.name === 'Brazil')!;
    const colombia = s.countries.find((c) => c.country.name === 'Colombia')!;
    expect([brazil.count, brazil.blends, brazil.share]).toEqual([2, 1, 1]);
    expect([colombia.count, colombia.blends, colombia.share]).toEqual([1, 1, 0.5 / 1.5]);
    expect(colombia.items[0].blend).toBe(true);
  });

  it('stamps every country of a blend in the passport', () => {
    const d = { beans: [bean('b', { originCountry: 'Ethiopia / Kenya' })], brews: [brew('b', 1)], out: [], drinks: [] };
    const states = badgeStates(d);
    expect(states.find((s) => s.def.id === 'country:231')?.unlocked).toBe(true);
    expect(states.find((s) => s.def.id === 'country:404')?.unlocked).toBe(true);
  });
});

describe('facts', () => {
  it('finds facts for a bean’s country, region, process, varietal and altitude', () => {
    const keys = beanFacts({ originCountry: 'Kenya', region: 'Nyeri', process: 'Washed', varietal: 'SL28', altitudeMasl: 1800 }).map((f) => f.key.split(':')[0]);
    expect(new Set(keys)).toEqual(new Set(['I', 'R', 'P', 'V', 'A']));
  });

  it('has facts for every coffee country and unique keys everywhere', () => {
    for (const c of COFFEE_COUNTRIES) expect(countryFacts(c).length, c.name).toBeGreaterThan(0);
    const all = [...COFFEE_COUNTRIES.flatMap(countryFacts), ...generalFacts(), ...['espresso', 'filter', 'immersion', 'coldbrew'].flatMap(methodFacts)];
    expect(new Set(all.map((f) => f.key)).size).toBe(all.length);
  });
});

describe('the line of the day', () => {
  const lines: Line[] = [
    { key: 'f1', text: 'one', kind: 'fact' }, { key: 'f2', text: 'two', kind: 'fact' }, { key: 'f3', text: 'three', kind: 'fact' },
  ];

  it('stays the same all day, then moves on to one not shown yet', () => {
    const a = pickDaily('beans', lines, empty(), NOW);
    const again = pickDaily('beans', lines, a.state, new Date(NOW.getTime() + 5 * 3_600_000));
    expect(again.line?.key).toBe(a.line?.key);
    const tomorrow = pickDaily('beans', lines, a.state, new Date(NOW.getTime() + 24 * 3_600_000));
    expect(tomorrow.line?.key).not.toBe(a.line?.key);
  });

  it('shows the next one straight away when dismissed, and rests the dismissed one', () => {
    const a = pickDaily('beans', lines, empty(), NOW);
    const s = dismissDaily('beans', a.line!.key, a.state, NOW);
    const b = pickDaily('beans', lines, s, NOW);
    expect(b.line?.key).not.toBe(a.line?.key);
    expect(pickDaily('beans', [lines.find((l) => l.key === a.line!.key)!], dismissDaily('beans', b.line!.key, b.state, NOW), NOW).line).toBeNull();
  });

  it('puts lines about your own coffee before facts', () => {
    const r = pickDaily('beans', [...lines, { key: 'm', text: 'mine', kind: 'mine' }], empty(), NOW);
    expect(r.line?.key).toBe('m');
  });

  it('knows when the shelf has an old bag, a nearly empty one, or too many open', () => {
    const beans = [bean('old', { roastDate: daysAgo(45) }), bean('low', { remainingWeightG: 20 }), bean('c')];
    const keys = beansLines(data({ beans })).filter((l) => l.kind === 'mine').map((l) => l.key);
    expect(keys).toEqual(expect.arrayContaining(['old:old', 'low:low', 'many:3']));
  });

  it('describes how you have been drinking', () => {
    const k = bean('k', { originCountry: 'Kenya', process: 'Natural' });
    const c = bean('c', { originCountry: 'Colombia', process: 'Natural' });
    const t = (stars: number) => ({ stars, notes: [] });
    const brews = [
      brew('k', 1, { tasting: t(4.5) }), brew('k', 25, { tasting: t(4.5) }), brew('k', 49, { tasting: t(4) }),
      brew('c', 50, { tasting: t(3) }), brew('c', 70, { tasting: t(3) }), brew('c', 75, { tasting: t(3), method: 'filter' }),
    ];
    const texts = historyLines(data({ beans: [k, c], brews })).filter((l) => l.kind === 'mine').map((l) => l.text);
    expect(texts).toEqual(expect.arrayContaining([
      'This week: 6 cups (5 espresso, 1 filter).',
      'Your last 5 cups were all natural coffees. Fancy a washed one for contrast?',
      'You rate coffee from Kenya highest: 4.3 on average over 3 cups.',
      '4 days in a row with coffee logged.',
    ]));
  });

  it('nudges you to rate your last brew, or acts on how it went', () => {
    const b = bean('a');
    expect(homeLines(data({ beans: [b], brews: [brew('a', 2)] }))[0].key).toMatch(/^rate:/);
    const sour = homeLines(data({ beans: [b], brews: [brew('a', 3, { tasting: { stars: 2, bottleneck: 'too_sour', notes: [] } })] }));
    expect(sour.some((l) => l.kind === 'mine' && /too sour/.test(l.text))).toBe(true);
  });

  it('has country facts for every map page, and ideas for countries not tried yet', () => {
    expect(countryLines(COFFEE_COUNTRIES.find((c) => c.name === 'Colombia')!).some((l) => l.key.startsWith('R:'))).toBe(true);
    const lines = mapLines(data({ beans: [bean('k', { originCountry: 'Kenya', region: 'Nyeri' })] }));
    expect(lines.some((l) => l.key.startsWith('I:404'))).toBe(true);
    expect(lines.some((l) => l.key.startsWith('R:404'))).toBe(true);
    expect(lines.some((l) => l.key === 'try:Ethiopia')).toBe(true);
  });
});

describe('bArIsta’s reasons', () => {
  it('keeps short reasons for known settings only', () => {
    expect(cleanReasons({ grind: ' 0.2 finer: it ran fast ', temp: null, nonsense: 'x', dose: '' })).toEqual({ grind: '0.2 finer: it ran fast' });
    expect(cleanReasons('nope')).toBeUndefined();
    expect(cleanReasons({ grind: 'x'.repeat(300) })!.grind!.length).toBe(198);
  });
});

// Café tastings play no part above but keep the type in use for the data helper.
export type _C = CafeTasting;
