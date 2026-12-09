import { describe, expect, it } from 'vitest';
import { MENU, cautionFor, drinkFromMenu, menuDrink, menuFor, usesMilk } from './drinkMenu';
import { BUILT_IN_PROFILES, brewerKinds, machineStages, pressureControl, profilesFor } from './profiles';
import { buildContext } from './advice';
import { badgeStates } from './badges';
import type { Bean, Brew, Brewer } from './types';

describe('drinks menu', () => {
  it('has unique ids, steps and a base method for every drink', () => {
    expect(new Set(MENU.map((d) => d.id)).size).toBe(MENU.length);
    for (const d of MENU) {
      expect(d.steps.length).toBeGreaterThan(0);
      expect(d.methods.length).toBeGreaterThan(0);
    }
  });
  it('offers Vietnamese drinks for a phin (filter) and moka, but not a cortado', () => {
    const filter = menuFor('filter').map((d) => d.id);
    expect(filter).toContain('trung');
    expect(filter).not.toContain('cortado');
    expect(menuFor('moka').map((d) => d.id)).toEqual(expect.arrayContaining(['conleche', 'suada', 'cubano']));
  });
  it('warns about sugar in the basket except on a lever', () => {
    const d = menuDrink('cubano-basket')!;
    expect(cautionFor(d, { manualLever: false })).toMatch(/clog/);
    expect(cautionFor(d, { manualLever: true })).toBeUndefined();
    expect(cautionFor(menuDrink('trung')!, { manualLever: true })).toMatch(/egg/);
  });
  it('fills the drink layer and asks about milk only when there is some', () => {
    const d = drinkFromMenu(menuDrink('flatwhite')!);
    expect(d).toMatchObject({ name: 'Flat white', menuId: 'flatwhite' });
    expect(d.notes).toMatch(/^1\. /);
    expect(usesMilk(d)).toBe('steamed');
    expect(usesMilk(drinkFromMenu(menuDrink('suada')!))).toBeUndefined();
    expect(usesMilk({ ingredients: [{ id: 'a', item: 'Oat milk' }] })).toBe('steamed');
  });
});

describe('presets for your brewer', () => {
  it('recognises brewers by name', () => {
    expect(brewerKinds({ name: 'Hario V60 02' })).toEqual(['v60']);
    expect(brewerKinds({ name: 'Bialetti Moka Express 6 cup' })).toEqual(['moka']);
    expect(brewerKinds({ name: 'Vietnamese phin' })).toEqual(['phin']);
    expect(brewerKinds({ name: 'My machine', manualLever: true })).toEqual(['lever']);
  });
  it('lists the presets written for your brewer first', () => {
    const { suggested, rest } = profilesFor(BUILT_IN_PROFILES.filter((p) => p.method === 'filter'), { name: 'Phin filter' });
    expect(suggested.map((p) => p.id)).toEqual(['builtin-filter-phin']);
    expect(rest.length).toBeGreaterThan(3);
    expect(suggested[0].recipe).toMatchObject({ doseG: 20, outG: 100 });
  });
  it('keeps built-in ids unique', () => {
    expect(new Set(BUILT_IN_PROFILES.map((p) => p.id)).size).toBe(BUILT_IN_PROFILES.length);
  });
});

describe('machines without full pressure control', () => {
  const meraki: Brewer = { id: 'm', name: 'Meraki', method: 'espresso', pressure: 'preinfusion', pumpBar: 6, isActive: true, createdAt: '', updatedAt: '' };
  it('knows what each machine can do', () => {
    expect(pressureControl(meraki)).toBe('preinfusion');
    expect(pressureControl({ ...meraki, manualLever: true })).toBe('profile');
    expect(pressureControl({ ...meraki, method: 'filter' })).toBe('profile');
    expect(pressureControl(undefined)).toBe('profile');
  });
  it('turns pre-infusion and shot time into stages', () => {
    expect(machineStages(6, 8, 30).map((s) => [s.type, s.values])).toEqual([['preinfusion', { bar: 2, seconds: 8 }], ['hold', { bar: 6, seconds: 22 }]]);
    expect(machineStages(9, 0, 28).map((s) => s.type)).toEqual(['hold']);
  });
  it('tells bArIsta not to suggest profiles', () => {
    const bean = { id: 'b', name: 'X', roaster: 'R', initialWeightG: 250, remainingWeightG: 250, roasterNotes: [], discoveredNotes: [], isActive: true, createdAt: '', updatedAt: '' } as Bean;
    const ctx = buildContext({ method: 'espresso', bean, brewer: meraki, brews: [], profiles: [] });
    expect(ctx).toMatch(/fixed 6 bar pump with adjustable pre-infusion only/);
  });
});

describe('drink badges', () => {
  const brew = (id: string, drink: string): Brew => ({
    id, method: 'filter', beanId: 'b', brewerId: 'p', doseG: 20, outG: 100, stages: [], drink: { name: drink, ingredients: [] },
    brewedAt: '2026-12-08T08:00:00.000Z', createdAt: '', updatedAt: '',
  } as Brew);
  it('counts egg coffee and Vietnamese variety', () => {
    const states = badgeStates({ beans: [], out: [], drinks: [], brews: [brew('1', 'Cà phê trứng'), brew('2', 'Cà phê sữa đá'), brew('3', 'Bạc xỉu')] });
    const got = (id: string) => states.find((b) => b.def.id === id)?.unlocked;
    expect(got('drink:egg')).toBe(true);
    expect(got('drink:suada')).toBe(true);
    expect(got('drink:vietnam3')).toBe(true);
    expect(got('drink:cubano')).toBe(false);
  });
});

describe('the usual preset comes first', () => {
  it('starts a V60 on the single-cup recipe and a lever on ramp and taper', () => {
    expect(profilesFor(BUILT_IN_PROFILES, { name: 'Hario V60' }).suggested[0].id).toBe('builtin-filter-v60');
    expect(profilesFor(BUILT_IN_PROFILES, { name: 'Flair 58' }).suggested[0].id).toBe('builtin-espresso-lever');
    expect(profilesFor(BUILT_IN_PROFILES, { name: 'Bialetti' }).suggested[0].id).toBe('builtin-moka-hot');
  });
});
