import { describe, expect, it } from 'vitest';
import type { Bean, Brew, Brewer, Grinder, MethodKind } from './types';
import { applicableTips, countriesWithFacts, emptyHistory, pickTip, recordDismissed, recordShown, tipForBrew, type TipContext, type TipHistory } from './tips';
import { COFFEE_COUNTRIES } from './origins';
import { COUNTRY_FACTS } from './facts';

const NOW = new Date('2026-12-08T08:00:00');
const daysAgo = (n: number) => {
  const d = new Date(NOW.getTime() - n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const bean = (extra: Partial<Bean> = {}): Bean => ({
  id: 'pao', name: 'Pa-O', roaster: "Toby's Estate", initialWeightG: 250, remainingWeightG: 200, roastDate: daysAgo(20),
  roasterNotes: [], discoveredNotes: [], isActive: true, createdAt: '2026-11-01', updatedAt: '2026-11-01', ...extra,
});
let n = 0;
const brew = (extra: Partial<Brew> = {}): Brew => ({
  id: `b${++n}`, method: 'espresso', beanId: 'pao', brewerId: 'flair', grinderId: 'opus', grindSetting: 3.4,
  doseG: 18, outG: 36, waterTempC: 93, totalTimeS: 28, stages: [], brewedAt: new Date(NOW.getTime() - n * 3_600_000).toISOString(),
  createdAt: '', updatedAt: '', ...extra,
} as Brew);
const flair: Brewer = { id: 'flair', name: 'Flair PRO 2', method: 'espresso', isActive: true, createdAt: '', updatedAt: '' };
const opus: Grinder = { id: 'opus', name: 'Fellow Opus 2', scale: { min: 0, max: 10, step: 0.1, unit: '' }, isActive: true, createdAt: '', updatedAt: '' };

const ctx = (extra: Partial<TipContext> = {}): TipContext => {
  const b = extra.bean ?? bean();
  return {
    now: NOW, method: 'espresso' as MethodKind, bean: b, brewer: flair, grinder: opus,
    beans: [b], brews: [], brewers: [flair], grinders: [opus], out: [], ...extra,
  };
};
const ids = (c: TipContext, h: TipHistory = emptyHistory()) => applicableTips(c, h).map((t) => t.id);

describe('freshness and stock', () => {
  it('greets a new bag once, then never again for that bean', () => {
    const c = ctx();
    const first = applicableTips(c, emptyHistory()).find((t) => t.id === 'A1')!;
    expect(first.text).toContain('New bag of Pa-O');
    const h = recordShown(emptyHistory(), first, 0, NOW);
    expect(ids(c, h)).not.toContain('A1');
    expect(ids(ctx({ bean: bean({ id: 'other', name: 'Other' }) }), h)).toContain('A1');
  });

  it('warns about very fresh beans for espresso but not filter', () => {
    expect(ids(ctx({ bean: bean({ roastDate: daysAgo(3) }) }))).toContain('A2');
    expect(ids(ctx({ method: 'filter', bean: bean({ roastDate: daysAgo(3) }) }))).not.toContain('A2');
    expect(ids(ctx({ method: 'filter', bean: bean({ roastDate: daysAgo(3) }) }))).toContain('A3');
  });

  it('knows the peak window and fading beans', () => {
    const peak = ctx({ bean: bean({ roastDate: daysAgo(12) }), brews: [brew()] });
    expect(ids(peak)).toContain('A5');
    const old = ids(ctx({ bean: bean({ roastDate: daysAgo(42) }), brews: [brew()] }));
    expect(old).toContain('A6');
    expect(old).not.toContain('A7');
    expect(ids(ctx({ bean: bean({ roastDate: daysAgo(70) }), brews: [brew()] }))).toContain('A7');
  });

  it('points at the To buy list when running low, and notices the last dose', () => {
    const toBuy = bean({ id: 'kenya', name: 'Kiambu AA', roaster: 'Square Mile', wishlist: true, isActive: false, remainingWeightG: 0 });
    const low = bean({ remainingWeightG: 40 });
    const c = ctx({ bean: low, beans: [low, toBuy], brews: [brew()] });
    expect(applicableTips(c, emptyHistory()).find((t) => t.id === 'A10')?.text).toBe('About 2 doses of Pa-O left. Square Mile Kiambu AA is on your To buy list.');
    const last = bean({ remainingWeightG: 18 });
    const ids2 = ids(ctx({ bean: last, beans: [last], brews: [brew()] }));
    expect(ids2).toContain('A12');
    expect(ids2).not.toContain('A11');
  });
});

describe('last time on this bean', () => {
  it('suggests a fix after a sour brew, once per brew', () => {
    const sour = brew({ tasting: { stars: 2.5, bottleneck: 'too_sour', notes: [] } });
    const c = ctx({ brews: [sour] });
    const tip = applicableTips(c, emptyHistory()).find((t) => t.id === 'B1')!;
    expect(tip.text).toContain('too sour');
    const h = recordShown(emptyHistory(), tip, 1, NOW);
    expect(ids(c, h)).not.toContain('B1');
    // A new sour brew is a new reason to say it.
    expect(ids(ctx({ brews: [sour, brew({ brewedAt: NOW.toISOString(), tasting: { stars: 2, bottleneck: 'too_sour', notes: [] } })] }), h)).toContain('B1');
  });

  it('offers "same again" with the grind on your grinder’s scale', () => {
    const good = brew({ grindSetting: 3.4, tasting: { stars: 4.5, bottleneck: 'spot_on', notes: [] } });
    expect(applicableTips(ctx({ brews: [good] }), emptyHistory()).find((t) => t.id === 'B5')?.text)
      .toBe('Last Pa-O brew was spot on (4.5 beans) at 3.4. Same again?');
  });

  it('shares your best recipe for this method when starting a new bean', () => {
    const best = brew({ beanId: 'old', doseG: 18, outG: 40, waterTempC: 94, tasting: { stars: 5, notes: [] } });
    // Not on the very first brew (that's the new-bag greeting's)…
    expect(ids(ctx({ brews: [best] }))).not.toContain('B8');
    // …but on the second.
    const t = applicableTips(ctx({ brews: [best, brew({ tasting: { stars: 3, notes: [] } })] }), emptyHistory()).find((x) => x.id === 'B8');
    expect(t?.text).toBe('Your best espresso so far was 5 beans at 1:2.2, 94 °C. A good starting point for Pa-O.');
  });
});

describe('method tips', () => {
  it('only reminds lever users to preheat, guessing from the name until you tick the box', () => {
    const gaggia: Brewer = { ...flair, id: 'g', name: 'Gaggia Classic' };
    expect(ids(ctx({ brewer: gaggia }))).not.toContain('C5');
    expect(ids(ctx({ brewer: flair }))).toContain('C5');
    expect(ids(ctx({ brewer: { ...flair, manualLever: false } }))).not.toContain('C5');
    expect(ids(ctx({ brewer: { ...gaggia, manualLever: true } }))).toContain('C5');
  });
  it('keeps espresso tips to espresso and filter tips to filter', () => {
    const f = ids(ctx({ method: 'filter', brewer: { ...flair, method: 'filter', name: 'Chemex' }, brews: [brew()] }));
    expect(f).toContain('D1');
    expect(f).toContain('D7');
    expect(f.some((x) => x.startsWith('C'))).toBe(false);
  });
});

describe('badge nudges', () => {
  it('says when this cup levels up a country badge, or is close to it', () => {
    const kenya = bean({ originCountry: 'Kenya' });
    const k = (count: number) => ctx({ bean: kenya, beans: [kenya], brews: Array.from({ length: count }, () => brew()) });
    expect(applicableTips(k(4), emptyHistory()).find((t) => t.id === 'F7')?.text).toBe('This Kenya cup takes your “Kenya Dig It?” badge to level ×5.');
    expect(applicableTips(k(7), emptyHistory()).find((t) => t.id === 'F7')?.text).toBe('Two more Kenya cups after this one for the next level of “Kenya Dig It?”.');
    expect(ids(k(5))).not.toContain('F7');
  });
});

describe('choosing one tip', () => {
  it('lets urgent tips through every time but spaces the rest', () => {
    const c = ctx({ brews: [brew(), brew(), brew()], bean: bean({ roastDate: daysAgo(20) }) });
    const h: TipHistory = { ...emptyHistory(), lastNormalAt: 2 };
    // Nothing urgent applies and only one brew since the last ordinary tip.
    expect(pickTip(c, h, () => 0)).toBeNull();
    // Three brews on, ordinary tips are back.
    expect(pickTip({ ...c, brews: [...c.brews, brew(), brew()] }, h, () => 0)).not.toBeNull();
    // An urgent one shows regardless.
    const sour = ctx({ brews: [brew({ tasting: { stars: 2, bottleneck: 'too_sour', notes: [] } })] });
    expect(pickTip(sour, { ...emptyHistory(), lastNormalAt: 1 }, () => 0)?.id).toBe('B1');
  });

  it('puts last time’s result first, then freshness', () => {
    expect(pickTip(ctx(), emptyHistory(), () => 0)?.id).toBe('A1');
    const sourAndOld = ctx({ bean: bean({ roastDate: daysAgo(42) }), brews: [brew({ tasting: { stars: 2, bottleneck: 'too_sour', notes: [] } })] });
    expect(pickTip(sourAndOld, emptyHistory(), () => 0)?.id).toBe('B1');
  });

  it('rests a tip after it shows, and for a month after it is dismissed', () => {
    const c = ctx({ brews: [brew()] });
    const wdt = applicableTips(c, emptyHistory()).find((t) => t.id === 'C1')!;
    const shown = recordShown(emptyHistory(), wdt, 1, new Date(NOW.getTime() - 3 * 86_400_000));
    expect(ids(c, shown)).not.toContain('C1');
    const later = recordShown(emptyHistory(), wdt, 1, new Date(NOW.getTime() - 8 * 86_400_000));
    expect(ids(c, later)).toContain('C1');
    const dismissed = recordDismissed(emptyHistory(), wdt, new Date(NOW.getTime() - 20 * 86_400_000));
    expect(ids(c, dismissed)).not.toContain('C1');
  });

  it('keeps the same tip until a brew is logged, and none once it is dismissed', () => {
    const c = ctx({ brews: [brew()] });
    const first = tipForBrew(c, emptyHistory(), () => 0);
    expect(first.tip).not.toBeNull();
    // Reopening the form: same tip, nothing new recorded.
    const again = tipForBrew(c, first.history, () => 0.99);
    expect(again.tip?.key).toBe(first.tip!.key);
    expect(again.history).toBe(first.history);
    // Dismissed: nothing for the rest of this brew.
    const gone = recordDismissed(first.history, first.tip!, new Date(NOW.getTime() + 1000));
    expect(tipForBrew(c, gone).tip).toBeNull();
    // After logging a brew, a fresh pick.
    const next = tipForBrew({ ...c, brews: [...c.brews, brew()] }, gone, () => 0);
    expect(next.history.current?.count).toBe(2);
  });

  it('stays quiet when switched off', () => {
    expect(pickTip(ctx(), { ...emptyHistory(), enabled: false })).toBeNull();
  });
});

describe('did you know?', () => {
  // Everything ordinary has just been shown, so only facts are left.
  const quiet = (c: TipContext): TipHistory => {
    let h = emptyHistory();
    for (const t of applicableTips(c, h)) h = recordShown(h, t, 0, NOW);
    return { ...h, lastNormalAt: undefined };
  };

  it('tells a fact about the bean’s country, working through them in turn', () => {
    const kenya = bean({ originCountry: 'Kenya' });
    const c = ctx({ bean: kenya, beans: [kenya], brews: [brew()] });
    let h = quiet(c);
    const seen: string[] = [];
    for (let i = 0; i < COUNTRY_FACTS.Kenya.length; i++) {
      const t = pickTip(c, h, () => 0)!;
      expect(t.kind).toBe('fact');
      seen.push(t.key);
      h = { ...recordShown(h, t, 1, new Date(NOW.getTime() - (10 - i) * 1000)), lastNormalAt: undefined };
    }
    expect(new Set(seen).size).toBe(COUNTRY_FACTS.Kenya.length);
  });

  it('has facts for every coffee country on the map', () => {
    expect(countriesWithFacts()).toHaveLength(COFFEE_COUNTRIES.length);
    for (const name of Object.keys(COUNTRY_FACTS)) expect(COFFEE_COUNTRIES.some((c) => c.name === name), name).toBe(true);
  });
});
