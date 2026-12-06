import { beforeEach, describe, expect, it } from 'vitest';
import { BrewDB, db, saveBean, saveBrew, saveDrinkRecipe, saveTasting, useDatabase } from './db';
import { exportAll, importAll, validateBackup } from './backup';
import { BALANCE, anchorFor, describeIngredients, hasTasting, mergeNotes, normaliseDrink, normaliseTasting } from './tasting';
import { FLAVOUR_WHEEL, flavourColour, searchFlavours } from './flavours';

describe('tasting helpers', () => {
  it('treats an untouched tasting as no tasting', () => {
    expect(hasTasting({ notes: [] })).toBe(false);
    expect(normaliseTasting({ notes: [] })).toBeUndefined();
    expect(hasTasting({ notes: [], stars: 3.5 })).toBe(true);
  });
  it('names balance positions by their food anchors', () => {
    const acidity = BALANCE.find((b) => b.key === 'acidity')!;
    expect(anchorFor(acidity, 3)).toBe('Juicy mandarin');
    expect(anchorFor(acidity, 3.5)).toBe('Juicy mandarin → Crisp green apple');
  });
  it('merges notes case-insensitively', () => {
    expect(mergeNotes(['Blueberry'], ['blueberry', 'Jasmine'])).toEqual(['Blueberry', 'Jasmine']);
  });
  it('tidies drinks and drops empty ones', () => {
    expect(normaliseDrink({ ingredients: [{ id: 'a', item: '  ' }] })).toBeUndefined();
    const d = normaliseDrink({ name: ' Espresso tonic ', ingredients: [{ id: 'a', item: 'Tonic water', amount: '120 ml' }, { id: 'b', item: '' }] })!;
    expect(d.name).toBe('Espresso tonic');
    expect(d.ingredients).toHaveLength(1);
    expect(describeIngredients(d)).toBe('120 ml Tonic water');
  });
});

describe('flavour wheel', () => {
  it('has nine families', () => {
    expect(FLAVOUR_WHEEL).toHaveLength(9);
  });
  it('searches across all three rings, prefix matches first', () => {
    const hits = searchFlavours('berry');
    expect(hits[0].note).toBe('Berry');
    expect(hits.map((h) => h.note)).toContain('Blueberry');
    expect(searchFlavours('choc').map((h) => h.note)).toEqual(['Milk chocolate', 'Dark chocolate']);
  });
  it('colours notes by family', () => {
    expect(flavourColour('blueberry')).toBe(flavourColour('Fruity'));
    expect(flavourColour('Unicorn')).toBeUndefined();
  });
});

describe('tasting in the database', () => {
  beforeEach(async () => {
    const fresh = new BrewDB(`test-${Math.random()}`);
    useDatabase(fresh);
    await fresh.open();
  });

  const bean = () =>
    saveBean({ name: 'A', roaster: 'R', initialWeightG: 250, roasterNotes: ['Blueberry'], discoveredNotes: [], isActive: true });

  it('remembers new notes on the bean, but not the roaster’s own', async () => {
    const beanId = await bean();
    await saveBrew({
      method: 'filter', beanId, brewerId: 'x', doseG: 15, outG: 250, stages: [], brewedAt: new Date().toISOString(),
      tasting: { stars: 4, notes: ['blueberry', 'Jasmine'] },
    });
    expect((await db.beans.get(beanId))!.discoveredNotes).toEqual(['Jasmine']);
  });

  it('saves a quick rating without touching stock', async () => {
    const beanId = await bean();
    const id = await saveBrew({ method: 'espresso', beanId, brewerId: 'x', doseG: 18, outG: 36, stages: [], brewedAt: new Date().toISOString() });
    await saveTasting(id, { stars: 3, bottleneck: 'too_sour', notes: ['Lemon'] });
    const brew = (await db.brews.get(id))!;
    expect(brew.tasting).toMatchObject({ stars: 3, bottleneck: 'too_sour' });
    const b = (await db.beans.get(beanId))!;
    expect(b.remainingWeightG).toBe(232);
    expect(b.discoveredNotes).toEqual(['Lemon']);
    await saveTasting(id, { notes: [] });
    expect((await db.brews.get(id))!.tasting).toBeUndefined();
  });

  it('backs up drink recipes and still reads v1 backups', async () => {
    await saveDrinkRecipe({ name: 'Espresso tonic', ingredients: [{ id: 'i', item: 'Tonic', amount: '120 ml' }], favourite: true });
    const doc = JSON.parse(JSON.stringify(await exportAll()));
    expect(doc.version).toBe(2);
    expect(doc.drinks).toHaveLength(1);

    const v1 = { format: 'brewlab', version: 1, exportedAt: '', beans: [], brewers: [], grinders: [], profiles: [], brews: [] };
    expect(validateBackup(v1).drinks).toEqual([]);
    await importAll(v1);
    expect(await db.drinks.count()).toBe(0);
  });
});

describe('taste profile, grind guides and kit files', () => {
  beforeEach(async () => {
    const fresh = new BrewDB(`test-${Math.random()}`);
    useDatabase(fresh);
    await fresh.open();
  });

  it('has five radar axes and averages only what was rated', async () => {
    const { BALANCE: axes, averageBalance } = await import('./tasting');
    expect(axes.map((b) => b.key)).toEqual(['aroma', 'acidity', 'sweetness', 'body', 'bitterness']);
    expect(averageBalance([{ notes: [], aroma: 4 }, { notes: [], aroma: 3, body: 2 }, undefined])).toEqual({ aroma: 3.5, body: 2 });
  });

  it('puts the guide matching the brewer first', async () => {
    const { guidesFor } = await import('./grind');
    const grinder = { guides: [
      { id: 'a', label: 'V60', method: 'filter' as const, min: 27, max: 32 },
      { id: 'b', label: 'Chemex', method: 'filter' as const, min: 34, max: 39 },
      { id: 'c', label: 'French press', method: 'immersion' as const, min: 38, max: 44 },
    ] };
    expect(guidesFor(grinder, 'filter', 'Chemex 6-cup').map((g) => g.id)).toEqual(['b', 'a']);
    expect(guidesFor(grinder, 'espresso')).toEqual([]);
  });

  it('adds a kit without touching brews or beans', async () => {
    const { importKit } = await import('./backup');
    const beanId = await saveBean({ name: 'A', roaster: 'R', initialWeightG: 250, roasterNotes: [], discoveredNotes: [], isActive: true });
    const kit = {
      format: 'brewlab-kit', version: 1,
      grinders: [{ id: 'g1', name: 'Opus', scale: { min: 0, max: 15, step: 0.1, unit: 'dial' }, isActive: true }],
      brewers: [{ id: 'b1', name: 'Flair', method: 'espresso', isActive: true }],
      profiles: [{ id: 'p1', name: 'Mine', method: 'espresso', builtIn: true, stages: [] }],
    };
    expect(await importKit(kit)).toEqual({ brewers: 1, grinders: 1, profiles: 1, drinks: 0 });
    expect(await importKit(kit)).toMatchObject({ grinders: 1 }); // re-adding updates, no duplicates
    expect(await db.grinders.count()).toBe(1);
    expect((await db.profiles.get('p1'))!.builtIn).toBe(false);
    expect(await db.beans.get(beanId)).toBeTruthy();
    // Same name as something already here: merged into it, id kept.
    await db.brewers.put({ id: 'mine', name: 'Flair PRO 2', method: 'espresso', isActive: true, createdAt: '', updatedAt: '' });
    await importKit({ format: 'brewlab-kit', version: 1, brewers: [{ id: 'kit-flair', name: 'Flair Pro 2', method: 'espresso', notes: 'specs', isActive: true }] });
    expect(await db.brewers.get('kit-flair')).toBeUndefined();
    expect((await db.brewers.get('mine'))!.notes).toBe('specs');
    await expect(importKit({ format: 'brewlab', version: 2 })).rejects.toThrow(/not a BrewLab kit/);
  });
});
