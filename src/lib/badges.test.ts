import { describe, expect, it } from 'vitest';
import type { Bean, Brew, CafeTasting } from './types';
import { BADGES, GROUPS, badgeStates, flag, nextUp, seenKey, tierFor, type BadgeData } from './badges';

const bean = (id: string, extra: Partial<Bean> = {}): Bean => ({
  id, name: `Bean ${id}`, roaster: 'Roaster', initialWeightG: 250, remainingWeightG: 100, roasterNotes: [], discoveredNotes: [],
  isActive: true, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
});
let n = 0;
const brew = (beanId: string, at: string, extra: Partial<Brew> = {}): Brew => ({
  id: `b${++n}`, method: 'espresso', beanId, brewerId: 'x', doseG: 18, outG: 36, stages: [], brewedAt: at, createdAt: '', updatedAt: '', ...extra,
} as Brew);
const cafe = (name: string, at: string, extra: Partial<CafeTasting> = {}): CafeTasting => ({
  id: `c${++n}`, cafe: name, method: 'espresso', tastedAt: at, createdAt: '', updatedAt: '', ...extra,
});
const data = (d: Partial<BadgeData>): BadgeData => ({ beans: [], brews: [], out: [], drinks: [], ...d });
const get = (d: BadgeData, id: string) => badgeStates(d).find((b) => b.def.id === id)!;
const day = (i: number, h = 8) => new Date(2026, 10, 1 + i, h, 0).toISOString();

describe('badge levels', () => {
  it('unlocks on the first cup, then levels up every 5', () => {
    const beans = [bean('a')];
    const at = (k: number) => get(data({ beans, brews: Array.from({ length: k }, (_, i) => brew('a', day(i))) }), 'cups');
    expect(at(0).unlocked).toBe(false);
    expect([at(1).level, at(1).tier, at(1).next]).toEqual([1, 'crema', 5]);
    expect([at(4).level, at(4).next]).toEqual([1, 5]);
    expect([at(7).level, at(7).tier, at(7).next]).toEqual([5, 'bronze', 10]);
    expect([at(27).level, at(27).tier]).toEqual([25, 'silver']);
  });

  it('colours rings by size', () => {
    expect([1, 5, 25, 50, 100].map(tierFor)).toEqual(['crema', 'bronze', 'silver', 'gold', 'dark']);
  });

  it('treats each new level as new for the "new badge" notice', () => {
    const beans = [bean('a')];
    const five = get(data({ beans, brews: Array.from({ length: 5 }, (_, i) => brew('a', day(i))) }), 'cups');
    expect(seenKey(five)).toBe('cups@5');
    expect(seenKey(get(data({ beans, brews: [brew('a', day(0))] }), 'method-all'))).toBe('method-all');
  });

  it('has unique ids and a group for every badge', () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    for (const b of BADGES) expect(GROUPS.some((g) => g.key === b.group), b.id).toBe(true);
  });
});

describe('origins', () => {
  it('stamps countries from home and café cups, with flags and puns', () => {
    const beans = [bean('k', { originCountry: 'kenya' })];
    const d = data({ beans, brews: [brew('k', day(0))], out: [cafe('Prufrock', day(1), { bean: { originCountry: 'Brasil' } })] });
    const kenya = get(d, 'country:404');
    expect(kenya.unlocked).toBe(true);
    expect(kenya.def.name).toBe('Kenya Dig It?');
    expect(get(d, 'country:076').unlocked).toBe(true);
    expect(get(d, 'area:Africa').unlocked).toBe(true);
    expect(get(d, 'area:South America').unlocked).toBe(true);
    expect(get(d, 'countries-tourist').count).toBe(2);
    expect(flag('Kenya')).toBe('🇰🇪');
    expect(get(d, 'country:068').def.name).toBe('Passport Stamp: Bolivia');
  });

  it('matches processes and varietals however they are spelt', () => {
    const beans = [
      bean('a', { process: 'Anaerobic Natural', varietal: 'SL-28, SL34' }),
      bean('b', { process: 'Pulped natural', varietal: 'Pink Bourbon' }),
      bean('c', { process: 'Washed', varietal: 'Red Bourbon & Caturra' }),
      bean('d', { process: 'Wet-hulled', varietal: 'Geisha' }),
    ];
    const d = data({ beans, brews: beans.map((b, i) => brew(b.id, day(i))) });
    expect(get(d, 'process:anaerobic').count).toBe(1);
    expect(get(d, 'process:natural').count).toBe(1); // not the pulped natural
    expect(get(d, 'process:honey').count).toBe(1);
    expect(get(d, 'process:washed').count).toBe(1); // not the wet-hulled
    expect(get(d, 'process:wethulled').count).toBe(1);
    expect(get(d, 'process-trio').unlocked).toBe(true);
    expect(get(d, 'varietal:sl').count).toBe(1);
    expect(get(d, 'varietal:pinkbourbon').count).toBe(1);
    expect(get(d, 'varietal:bourbon').count).toBe(1); // red bourbon, not pink
    expect(get(d, 'varietal:gesha').count).toBe(1);
    expect(get(d, 'varietal-5').count).toBe(6);
  });
});

describe('tasting, cafés and habits', () => {
  it('spots a god shot, a run of spot-on brews and a bean dialled in', () => {
    const beans = [bean('a')];
    const t = (stars: number, spot = true) => ({ stars, bottleneck: spot ? 'spot_on' as const : 'too_sour' as const, notes: [] });
    const brews = [2, 3, 3.5, 4, 5].map((s, i) => brew('a', day(i), { tasting: t(s) }));
    const d = data({ beans, brews });
    expect(get(d, 'god-shot').unlocked).toBe(true);
    expect(get(d, 'in-the-zone').count).toBe(5);
    expect(get(d, 'dialled-in').unlocked).toBe(true);
    expect(get(d, 'comeback').unlocked).toBe(true);
    const broken = data({ beans, brews: [...brews, brew('a', day(2, 12), { tasting: t(3, false) })] });
    expect(get(broken, 'in-the-zone').count).toBeLessThan(5);
  });

  it('counts cafés, regulars and far-apart spots', () => {
    const london = { lat: 51.5, lng: -0.12 };
    const bristol = { lat: 51.45, lng: -2.59 };
    const out = [
      ...Array.from({ length: 5 }, (_, i) => cafe(i % 2 ? 'Prufrock ' : 'prufrock', day(i), { place: london })),
      cafe('Small Street', day(6), { place: bristol, tasting: { stars: 5, notes: [] } }),
    ];
    const d = data({ out, beans: [bean('a')], brews: [brew('a', day(6, 9))] });
    expect(get(d, 'cafe-regular').unlocked).toBe(true);
    expect(get(d, 'cafes-crawler').count).toBe(2);
    expect(get(d, 'travel-mug').unlocked).toBe(true);
    expect(get(d, 'hidden-gem').unlocked).toBe(true);
    expect(get(d, 'double-life').unlocked).toBe(true);
  });

  it('finds streaks, early mornings and a five-a-day', () => {
    const beans = [bean('a')];
    const week = Array.from({ length: 7 }, (_, i) => brew('a', day(i)));
    const busy = Array.from({ length: 5 }, (_, i) => brew('a', day(20, 7 + i)));
    const d = data({ beans, brews: [...week, ...busy, brew('a', new Date(2026, 10, 25, 6, 0).toISOString())] });
    expect(get(d, 'streak-7').unlocked).toBe(true);
    expect(get(d, 'streak-30').unlocked).toBe(false);
    expect(get(d, 'five-a-day').unlocked).toBe(true);
    expect(get(d, 'early').unlocked).toBe(true);
  });

  it('keeps rare finds hidden until earned, then celebrates them', () => {
    const beans = [bean('a', { originCountry: 'Brazil' })];
    const plain = badgeStates(data({ beans, brews: [brew('a', day(0))] }));
    expect(nextUp(plain, 50).some((x) => x.b.def.group === 'rare')).toBe(false);
    const rare = [bean('h', { originCountry: 'Hawaii', varietal: 'Mokka' }), bean('s', { originCountry: 'Sierra Leone', varietal: 'Stenophylla' }), bean('m', { originCountry: 'Mauritius' })];
    const d = data({ beans: rare, brews: rare.map((b, i) => brew(b.id, day(i))) });
    expect(get(d, 'rare-origin')).toMatchObject({ unlocked: true, tier: 'gold' });
    expect(get(d, 'rare-origin').def.name).toBe('Un-bean-lievable find!');
    expect(get(d, 'rare-origin-3').unlocked).toBe(true);
    expect(get(d, 'rare-varietal').count).toBe(2);
    expect(get(d, 'country:840').def.name).toBe('Aloha Kona');
    expect(get(d, 'country:840').def.emoji).toBe('🇺🇸');
  });

  it('suggests what is closest to unlocking', () => {
    const beans = [bean('a')];
    const d = data({ beans, brews: Array.from({ length: 4 }, (_, i) => brew('a', day(i))) });
    const up = nextUp(badgeStates(d));
    expect(up[0].left).toBe(1);
  });
});
