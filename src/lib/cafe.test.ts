import { beforeEach, describe, expect, it } from 'vitest';
import {
  BrewDB, db, deleteBean, saveBean, saveBrew, saveCafeBeanToWishlist, saveCafeTaste, saveCafeTasting, shelveWishlistBean, useDatabase,
} from './db';
import { exportAll, importAll, validateBackup } from './backup';
import { cafeKey, describeCafeBean, summariseCafes } from './cafe';
import {
  bottleneckCounts, correlation, describeCorrelation, filterCups, flavourStats, profileGaps, profileSplit, rankBy, ratingTrend,
  scatter, spotOnRate, sweetSpot, toCups, type Cup,
} from './insights';
import type { CafeTasting } from './types';

const now = '2026-12-06T10:00:00.000Z';

describe('café tastings', () => {
  beforeEach(async () => {
    const fresh = new BrewDB(`test-${Math.random()}`);
    useDatabase(fresh);
    await fresh.open();
  });

  const tasting = (extra: Partial<CafeTasting> = {}) => ({
    cafe: ' Prufrock ', method: 'espresso' as const, drink: 'Flat white', tastedAt: now,
    bean: { roaster: 'Square Mile', name: 'Red Brick', roasterNotes: ['Plum'] }, tasting: { stars: 4, notes: ['Cocoa'] }, ...extra,
  });

  it('saves tidily and never touches stock', async () => {
    const beanId = await saveBean({ name: 'Kochere', roaster: 'Roaster', initialWeightG: 250, roasterNotes: [], discoveredNotes: [], isActive: true });
    const id = await saveCafeTasting({ ...tasting(), beanId, bean: { roaster: '  ' } });
    const t = (await db.cafeTastings.get(id))!;
    expect(t.cafe).toBe('Prufrock');
    expect(t.bean).toBeUndefined();
    const bean = (await db.beans.get(beanId))!;
    expect(bean.remainingWeightG).toBe(250);
    expect(bean.discoveredNotes).toEqual(['Cocoa']);
  });

  it('saves a liked bean to a to-buy list, then onto the shelf', async () => {
    const id = await saveCafeTasting(tasting());
    const beanId = (await saveCafeBeanToWishlist(id))!;
    const bean = (await db.beans.get(beanId))!;
    expect(bean).toMatchObject({ name: 'Red Brick', roaster: 'Square Mile', wishlist: true, isActive: false, remainingWeightG: 0 });
    expect(bean.discoveredNotes).toEqual(['Cocoa']);
    expect((await db.cafeTastings.get(id))!.beanId).toBe(beanId);
    // A second tap does not make another bean.
    expect(await saveCafeBeanToWishlist(id)).toBe(beanId);
    expect(await db.beans.count()).toBe(1);
    await shelveWishlistBean(beanId, 250);
    expect(await db.beans.get(beanId)).toMatchObject({ wishlist: false, isActive: true, remainingWeightG: 250 });
  });

  it('unlinks tastings when their bean is deleted', async () => {
    const id = await saveCafeTasting(tasting());
    const beanId = (await saveCafeBeanToWishlist(id))!;
    expect(await deleteBean(beanId)).toBe(true);
    const t = (await db.cafeTastings.get(id))!;
    expect(t.beanId).toBeUndefined();
    expect(t.bean?.name).toBe('Red Brick');
  });

  it('updates just the taste', async () => {
    const id = await saveCafeTasting(tasting());
    await saveCafeTaste(id, { notes: [] });
    expect((await db.cafeTastings.get(id))!.tasting).toBeUndefined();
  });

  it('round-trips through a backup, and older backups import with none', async () => {
    await saveCafeTasting(tasting());
    const doc = await exportAll();
    expect(doc.cafeTastings).toHaveLength(1);
    await db.cafeTastings.clear();
    expect((await importAll(JSON.parse(JSON.stringify(doc)))).cafeTastings).toBe(1);
    const { cafeTastings: _drop, ...v2 } = { ...doc, version: 2 };
    expect(validateBackup(v2).cafeTastings).toEqual([]);
  });

  it('summarises cafés whatever the capitalisation', () => {
    const mk = (cafe: string, stars: number | undefined, at: string): CafeTasting => ({
      id: `${cafe}${at}`, cafe, method: 'espresso', tastedAt: at, createdAt: at, updatedAt: at, tasting: stars ? { stars, notes: [] } : undefined,
    });
    const s = summariseCafes([mk('Prufrock', 4, '2026-01-01'), mk('prufrock ', 3, '2026-02-01'), mk('Kiss the Hippo', undefined, '2026-01-15')]);
    expect(s.map((c) => c.name)).toEqual(['prufrock ', 'Kiss the Hippo']);
    expect(s[0]).toMatchObject({ visits: 2, rating: 3.5, rated: 2 });
    expect(s[1].rating).toBeNull();
    expect(cafeKey('  Kiss  the Hippo ')).toBe('kiss the hippo');
    expect(describeCafeBean({ roaster: 'Square Mile', originCountry: 'Kenya', process: 'Washed' })).toBe('Square Mile · Kenya Washed');
  });
});

describe('insights', () => {
  const cup = (i: number, extra: Partial<Cup>): Cup => ({
    id: `c${i}`, kind: 'brew', at: `2026-11-${String(i + 1).padStart(2, '0')}T08:00:00.000Z`, method: 'espresso', ...extra,
  });

  it('flattens brews and café tastings into cups', async () => {
    const fresh = new BrewDB(`test-${Math.random()}`);
    useDatabase(fresh);
    await fresh.open();
    const beanId = await saveBean({ name: 'Kochere', roaster: 'R', originCountry: 'Ethiopia', roastDate: '2026-11-20', initialWeightG: 250, roasterNotes: [], discoveredNotes: [], isActive: true });
    await saveBrew({ method: 'espresso', beanId, brewerId: 'x', doseG: 18, outG: 36, stages: [], brewedAt: '2026-11-30T08:00:00.000Z', tasting: { stars: 4, notes: [] } });
    await saveCafeTasting({ cafe: 'Prufrock', method: 'filter', bean: { originCountry: 'Kenya' }, tastedAt: '2026-12-01T08:00:00.000Z' });
    const cups = toCups(await db.brews.toArray(), await db.cafeTastings.toArray(), { beans: new Map((await db.beans.toArray()).map((b) => [b.id, b])), brewers: new Map() });
    expect(cups.map((c) => [c.kind, c.origin])).toEqual([['brew', 'Ethiopia'], ['out', 'Kenya']]);
    expect(cups[0]).toMatchObject({ ratio: 2, daysOff: 10, stars: 4 });
  });

  it('filters by scope and period', () => {
    const cups = [cup(0, {}), cup(20, { kind: 'out', method: 'filter' })];
    const at = new Date('2026-12-06T00:00:00Z');
    expect(filterCups(cups, 'out', 'all', at)).toHaveLength(1);
    expect(filterCups(cups, 'home', 'all', at)).toHaveLength(1);
    expect(filterCups(cups, 'filter', 'all', at)).toHaveLength(1);
    expect(filterCups(cups, 'all', 30, at)).toHaveLength(1);
    expect(filterCups(cups, 'all', 'all', at)).toHaveLength(2);
    expect(filterCups([cup(0, { at: '2026-01-01T00:00:00Z' })], 'all', 30, at)).toHaveLength(0);
  });

  it('ranks by average rating, then by number of cups', () => {
    const cups = [
      cup(0, { origin: 'Kenya', stars: 4 }), cup(1, { origin: 'kenya', stars: 5 }),
      cup(2, { origin: 'Brazil', stars: 4.5 }), cup(3, { origin: 'Peru', stars: 4.5 }), cup(4, { origin: 'Peru', stars: 4.5 }),
      cup(5, { origin: 'Colombia' }),
    ];
    expect(rankBy(cups, 'origin')).toEqual([
      { label: 'Peru', avg: 4.5, n: 2 }, { label: 'Kenya', avg: 4.5, n: 2 }, { label: 'Brazil', avg: 4.5, n: 1 },
    ].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)));
  });

  it('keeps a running average of the last five', () => {
    const t = ratingTrend([1, 2, 3, 4, 5, 5].map((s, i) => cup(i, { stars: s })), 5);
    expect(t.map((p) => p.rolling)).toEqual([1, 1.5, 2, 2.5, 3, 3.8]);
  });

  it('compares loved cups with the rest', () => {
    const s = profileSplit([
      cup(0, { stars: 5, tasting: { notes: [], sweetness: 5, acidity: 3 } }),
      cup(1, { stars: 2, tasting: { notes: [], sweetness: 2, acidity: 3.2 } }),
    ]);
    expect(s).toMatchObject({ nLoved: 1, nRest: 1 });
    expect(profileGaps(s.loved, s.rest)).toEqual([{ key: 'sweetness', diff: 3 }]);
  });

  it('counts flavour families once per cup', () => {
    const f = flavourStats([cup(0, { stars: 4, tasting: { notes: ['Blueberry', 'Raspberry', 'Cocoa', 'Mystery'] } })]);
    expect(f.families.map((x) => [x.name, x.count])).toEqual([['Fruity', 1], ['Nutty / Cocoa', 1]]);
    expect(f.notes).toHaveLength(4);
  });

  it('reads bottlenecks and the spot-on rate from home brews only', () => {
    const cups = [cup(0, { bottleneck: 'spot_on' }), cup(1, { bottleneck: 'too_sour' }), cup(2, { bottleneck: 'too_sour' }), cup(3, { kind: 'out', bottleneck: 'too_sour' })];
    expect(spotOnRate(cups)).toBe(33);
    expect(bottleneckCounts(cups)[0]).toMatchObject({ value: 'too_sour', count: 2 });
  });

  it('compares grind only on one grinder, and finds the sweet spot', () => {
    const cups = [
      cup(0, { grinderId: 'opus', grind: 1.2, ratio: 2, stars: 4 }),
      cup(1, { grinderId: 'opus', grind: 1.6, ratio: 2.4, stars: 4.5 }),
      cup(2, { grinderId: 'opus', grind: 2.2, ratio: 2.8, stars: 2 }),
      cup(3, { grinderId: 'normcore', grind: 10, ratio: 2.1, stars: 3 }),
    ];
    const s = scatter(cups, 'espresso', 'grind');
    expect(s.grinderId).toBe('opus');
    expect(s.points.map((p) => p.x)).toEqual([1.2, 1.6, 2.2]);
    expect(correlation(s.points)!).toBeLessThan(-0.5);
    expect(sweetSpot(cups, 'espresso')!.ranges).toEqual([
      { axis: 'ratio', min: 2, max: 2.4 },
      { axis: 'grind', min: 1.2, max: 1.6 },
    ]);
    expect(describeCorrelation(-0.8, 3, 'Grind')).toMatch(/at least 5/);
    expect(describeCorrelation(-0.8, 6, 'Grind')).toBe('You clearly rate cups with a lower grind better (6 brews).');
    expect(describeCorrelation(0.1, 6, 'Ratio')).toMatch(/No clear link/);
  });
});
