import { beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { BrewDB, db, saveBean, useDatabase } from './db';
import { COFFEE_COUNTRIES, findCountry, findRegion, normaliseCountry, PANELS } from './origins';
import { MIN_SHADE, shade, summariseOrigins } from './beanMap';
import { topCafes, type CafeSummary } from './cafe';
import type { Bean, Brew, CafeTasting } from './types';
import mapData from '../data/bean-map.json';

const bean = (id: string, originCountry?: string, region?: string, extra: Partial<Bean> = {}): Bean => ({
  id, name: `Bean ${id}`, roaster: 'R', originCountry, region, initialWeightG: 250, remainingWeightG: 250,
  roasterNotes: [], discoveredNotes: [], isActive: true, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
});
const brew = (id: string, beanId: string) => ({ id, beanId, method: 'espresso', brewedAt: '2026-02-01' }) as unknown as Brew;
const out = (id: string, b: CafeTasting['bean'], beanId?: string): CafeTasting => ({
  id, cafe: 'Prufrock', method: 'espresso', bean: b, beanId, tastedAt: `2026-03-0${id.length}`, createdAt: '', updatedAt: '',
});

describe('origins', () => {
  it('tidies typed countries to one spelling and keeps unknown ones as typed', () => {
    expect(normaliseCountry(' ethiopia ')).toBe('Ethiopia');
    expect(normaliseCountry('Brasil')).toBe('Brazil');
    expect(normaliseCountry('Ivory Coast')).toBe("Côte d'Ivoire");
    expect(normaliseCountry('drc')).toBe('DR Congo');
    expect(normaliseCountry('Blend')).toBe('Blend');
    expect(normaliseCountry('  ')).toBeUndefined();
  });

  it('finds regions by name, alternative spelling, or inside longer text', () => {
    const eth = findCountry('Ethiopia');
    expect(findRegion(eth, 'yirgachefe')?.name).toBe('Yirgacheffe');
    expect(findRegion(eth, 'Gedeb, Yirgacheffe')?.name).toBe('Yirgacheffe');
    expect(findRegion(findCountry('Colombia'), 'Narino')?.name).toBe('Nariño');
    expect(findRegion(eth, 'Somewhere else')).toBeUndefined();
  });

  it('has a drawn shape for every country and a pin for every region', () => {
    for (const c of COFFEE_COUNTRIES) {
      const p = (mapData as Record<string, { countries: Record<string, unknown>; pins: Record<string, unknown[]> }>)[c.panel];
      expect(p.countries[c.iso], c.name).toBeDefined();
      expect(p.pins[c.iso]).toHaveLength(c.regions.length);
    }
    expect(Object.keys(mapData).sort()).toEqual(PANELS.map((p) => p.key).sort());
  });

  it('draws Hawaii (and its Kona pin) inside its box on the Americas map', () => {
    const am = (mapData as unknown as Record<string, { countries: Record<string, { box: number[] }>; pins: Record<string, { name: string; x: number; y: number }[]>; insets?: { x: number; y: number; w: number; h: number }[] }>).americas;
    const box = am.insets![0];
    const [x0, y0, x1, y1] = am.countries['840'].box;
    expect(x0).toBeGreaterThanOrEqual(box.x);
    expect(y0).toBeGreaterThanOrEqual(box.y);
    expect(x1).toBeLessThanOrEqual(box.x + box.w);
    expect(y1).toBeLessThanOrEqual(box.y + box.h);
    const kona = am.pins['840'].find((p) => p.name === 'Kona')!;
    expect(kona.x).toBeGreaterThan(box.x);
    expect(kona.y).toBeGreaterThan(box.y);
  });
});

describe('bean map counts', () => {
  const beans = [
    bean('a', 'Ethiopia', 'Yirgacheffe'), bean('b', 'ethiopia', 'Guji'), bean('c', 'Ethiopia'),
    bean('d', 'Kenya', 'Nyeri'), bean('e', 'Blend'),
    bean('w', 'Colombia', undefined, { wishlist: true, isActive: false }),
  ];

  it('counts bags per country, scaled to the top one, leaving out to-buy beans', () => {
    const s = summariseOrigins('beans', beans, [], []);
    expect(s.countries.map((c) => [c.country.name, c.count, c.share])).toEqual([['Ethiopia', 3, 1], ['Kenya', 1, 1 / 3]]);
    expect(s.max).toBe(3);
    expect(s.unmapped).toEqual([{ label: 'Blend', count: 1 }]);
    const eth = s.countries[0];
    expect(eth.regions.map((r) => [r.label, r.count, !!r.region])).toEqual([['Guji', 1, true], ['Yirgacheffe', 1, true]]);
    expect(eth.noRegion).toBe(1);
  });

  it('adds each different café bean once, but not café cups of your own beans', () => {
    const tastings = [
      out('1', { roaster: 'Square Mile', name: 'Red Brick', originCountry: 'Brazil' }),
      out('22', { roaster: 'square mile', name: 'Red Brick', originCountry: 'brazil' }),
      out('333', { originCountry: 'Kenya' }, 'd'),
    ];
    const s = summariseOrigins('beans', beans, [], tastings);
    expect(s.countries.find((c) => c.country.name === 'Brazil')?.count).toBe(1);
    expect(s.countries.find((c) => c.country.name === 'Kenya')?.count).toBe(1);
  });

  it('counts every cup in cup mode, home and out', () => {
    const s = summariseOrigins('cups', beans, [brew('x', 'd'), brew('y', 'd'), brew('z', 'a')], [out('1', { originCountry: 'Kenya' }), out('22', {}, 'a')]);
    expect(s.countries.map((c) => [c.country.name, c.count])).toEqual([['Kenya', 3], ['Ethiopia', 2]]);
  });

  it('gives tried countries a minimum shade', () => {
    expect(shade(0)).toBe(0);
    expect(shade(0.05)).toBe(MIN_SHADE);
    expect(shade(0.8)).toBe(0.8);
  });
});

describe('top cafés', () => {
  const c = (name: string, visits: number, rating: number | null, last: string): CafeSummary => ({ name, visits, rating, rated: rating ? 1 : 0, last, tastings: [] });
  it('ranks by cups, then rating, then most recent, and keeps five', () => {
    const list = [c('A', 2, 3, '2026-01'), c('B', 5, 2, '2026-01'), c('C', 2, 4, '2026-01'), c('D', 1, null, '2026-03'), c('E', 1, null, '2026-04'), c('F', 1, 1, '2026-01')];
    expect(topCafes(list).map((x) => x.name)).toEqual(['B', 'C', 'A', 'F', 'E']);
  });
});

describe('upgrading an existing database to v4', () => {
  it('keeps every record and only tidies the country spelling', async () => {
    const name = `upgrade-${Math.random()}`;
    const old = new Dexie(name);
    old.version(3).stores({
      beans: 'id, name, roaster, createdAt', brewers: 'id, method', grinders: 'id', profiles: 'id, method',
      brews: 'id, brewedAt, beanId, method, brewerId', drinks: 'id, name', cafeTastings: 'id, tastedAt, cafe, beanId',
    });
    await old.open();
    await old.table('beans').bulkAdd([bean('a', 'ethiopia', 'Guji'), bean('b', undefined), bean('c', 'Blend')]);
    await old.table('brews').add(brew('x', 'a'));
    await old.table('cafeTastings').add(out('1', { originCountry: 'brasil', roaster: 'SM' }));
    await old.table('brewers').add({ id: 'br', method: 'espresso', name: 'Flair' });
    old.close();

    const next = new BrewDB(name);
    await next.open();
    expect(next.verno).toBe(4);
    expect(await next.beans.count()).toBe(3);
    expect(await next.brews.count()).toBe(1);
    expect(await next.brewers.count()).toBe(1);
    expect((await next.beans.get('a'))?.originCountry).toBe('Ethiopia');
    expect((await next.beans.get('a'))?.region).toBe('Guji');
    expect((await next.beans.get('b'))?.originCountry).toBeUndefined();
    expect((await next.beans.get('c'))?.originCountry).toBe('Blend');
    expect((await next.cafeTastings.get('1'))?.bean).toEqual({ originCountry: 'Brazil', roaster: 'SM' });
    next.close();
  });
});

describe('saving origins', () => {
  beforeEach(async () => {
    const fresh = new BrewDB(`test-${Math.random()}`);
    useDatabase(fresh);
    await fresh.open();
  });
  it('stores the map spelling of a typed country', async () => {
    const id = await saveBean({ name: 'A', roaster: 'R', initialWeightG: 250, originCountry: ' brasil', roasterNotes: [], discoveredNotes: [], isActive: true });
    expect((await db.beans.get(id))?.originCountry).toBe('Brazil');
  });
});
