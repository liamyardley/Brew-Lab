// IndexedDB via Dexie. All writes that touch more than one record go through
// the functions here so bean weights stay consistent with the brew log.

import Dexie, { type EntityTable } from 'dexie';
import type { Bean, Brew, Brewer, DrinkRecipe, Grinder, MethodKind, Profile, Tasting } from './types';
import { mergeNotes, normaliseDrink, normaliseTasting } from './tasting';
import { BUILT_IN_PROFILES } from './profiles';
import { nowIso, uid } from './util';

export class BrewDB extends Dexie {
  beans!: EntityTable<Bean, 'id'>;
  brewers!: EntityTable<Brewer, 'id'>;
  grinders!: EntityTable<Grinder, 'id'>;
  profiles!: EntityTable<Profile, 'id'>;
  brews!: EntityTable<Brew, 'id'>;
  drinks!: EntityTable<DrinkRecipe, 'id'>;

  constructor(name = 'brewlab') {
    super(name);
    this.version(1).stores({
      beans: 'id, name, roaster, createdAt',
      brewers: 'id, method',
      grinders: 'id',
      profiles: 'id, method',
      brews: 'id, brewedAt, beanId, method, brewerId',
    });
    // v2: saved drink recipes (tasting and drink layers live on the brew itself).
    this.version(2).stores({ drinks: 'id, name' });
    // Keep built-in profiles current on every open; user profiles are untouched.
    this.on('ready', async () => {
      await this.profiles.bulkPut(BUILT_IN_PROFILES);
    });
  }
}

export let db = new BrewDB();

/** Tests only: point the module at a fresh database. */
export const useDatabase = (next: BrewDB) => {
  db = next;
};

// --- Beans ------------------------------------------------------------------

export type BeanInput = Omit<Bean, 'id' | 'createdAt' | 'updatedAt' | 'remainingWeightG'> & {
  id?: string;
  remainingWeightG?: number;
};

export const saveBean = async (input: BeanInput): Promise<string> => {
  const now = nowIso();
  if (input.id) {
    const existing = await db.beans.get(input.id);
    if (existing) {
      await db.beans.put({
        ...existing,
        ...input,
        id: existing.id,
        remainingWeightG: input.remainingWeightG ?? existing.remainingWeightG,
        updatedAt: now,
      });
      return existing.id;
    }
  }
  const id = input.id ?? uid();
  await db.beans.add({
    ...input,
    id,
    remainingWeightG: input.remainingWeightG ?? input.initialWeightG,
    createdAt: now,
    updatedAt: now,
  });
  return id;
};

export const setBeanActive = (id: string, isActive: boolean) =>
  db.beans.update(id, { isActive, updatedAt: nowIso() });

/** Deletes a bean only if no brews use it; returns false otherwise. */
export const deleteBean = async (id: string): Promise<boolean> => {
  const used = await db.brews.where('beanId').equals(id).count();
  if (used > 0) return false;
  await db.beans.delete(id);
  return true;
};

// --- Equipment --------------------------------------------------------------

export const saveBrewer = async (input: Omit<Brewer, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
  const now = nowIso();
  const existing = input.id ? await db.brewers.get(input.id) : undefined;
  const id = existing?.id ?? input.id ?? uid();
  await db.brewers.put({ ...existing, ...input, id, createdAt: existing?.createdAt ?? now, updatedAt: now });
  return id;
};

export const saveGrinder = async (input: Omit<Grinder, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
  const now = nowIso();
  const existing = input.id ? await db.grinders.get(input.id) : undefined;
  const id = existing?.id ?? input.id ?? uid();
  await db.grinders.put({ ...existing, ...input, id, createdAt: existing?.createdAt ?? now, updatedAt: now });
  return id;
};

/** Equipment used by a brew is retired (hidden) rather than deleted. */
export const deleteBrewer = async (id: string) => {
  const used = await db.brews.where('brewerId').equals(id).count();
  if (used > 0) await db.brewers.update(id, { isActive: false, updatedAt: nowIso() });
  else await db.brewers.delete(id);
  return used === 0;
};

export const deleteGrinder = async (id: string) => {
  const used = await db.brews.filter((b) => b.grinderId === id).count();
  if (used > 0) await db.grinders.update(id, { isActive: false, updatedAt: nowIso() });
  else await db.grinders.delete(id);
  return used === 0;
};

// --- Profiles ---------------------------------------------------------------

export const saveProfile = async (input: Omit<Profile, 'id' | 'createdAt' | 'updatedAt' | 'builtIn'> & { id?: string }) => {
  const now = nowIso();
  const existing = input.id ? await db.profiles.get(input.id) : undefined;
  if (existing?.builtIn) throw new Error('Built-in profiles cannot be changed. Save a copy instead.');
  const id = existing?.id ?? uid();
  await db.profiles.put({ ...input, id, builtIn: false, createdAt: existing?.createdAt ?? now, updatedAt: now });
  return id;
};

export const deleteProfile = async (id: string) => {
  const p = await db.profiles.get(id);
  if (!p || p.builtIn) return;
  await db.profiles.delete(id);
};

// --- Brews ------------------------------------------------------------------

export type BrewInput = Omit<Brew, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

const adjustBean = async (beanId: string, deltaG: number) => {
  if (!deltaG) return;
  const bean = await db.beans.get(beanId);
  if (!bean) return;
  await db.beans.update(beanId, {
    remainingWeightG: Math.round((bean.remainingWeightG + deltaG) * 10) / 10,
    updatedAt: nowIso(),
  });
};

/**
 * Create or update a brew, keeping bean stock in step: a new brew takes its
 * dose off the bag; an edit puts the old dose back on the old bag and takes
 * the new dose off the (possibly different) new bag.
 */
export const saveBrew = async (input: BrewInput): Promise<string> =>
  db.transaction('rw', db.brews, db.beans, async () => {
    const now = nowIso();
    const existing = input.id ? await db.brews.get(input.id) : undefined;
    if (existing) {
      await adjustBean(existing.beanId, existing.doseG);
    }
    await adjustBean(input.beanId, -input.doseG);
    const id = existing?.id ?? input.id ?? uid();
    const tasting = normaliseTasting(input.tasting);
    await db.brews.put({
      ...input,
      tasting,
      drink: normaliseDrink(input.drink),
      id,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    await discoverNotes(input.beanId, tasting?.notes ?? []);
    return id;
  });

/**
 * Notes tasted in a cup that the roaster did not list are remembered on the
 * bean, so they show up as one-tap chips next time.
 */
const discoverNotes = async (beanId: string, notes: string[]) => {
  if (!notes.length) return;
  const bean = await db.beans.get(beanId);
  if (!bean) return;
  const roaster = new Set(bean.roasterNotes.map((n) => n.toLowerCase()));
  const fresh = notes.filter((n) => !roaster.has(n.toLowerCase()));
  const merged = mergeNotes(bean.discoveredNotes, fresh);
  if (merged.length !== bean.discoveredNotes.length) {
    await db.beans.update(beanId, { discoveredNotes: merged, updatedAt: nowIso() });
  }
};

/** Update only the tasting of a brew (used by the quick rating on the brew page). */
export const saveTasting = async (brewId: string, tasting: Tasting) =>
  db.transaction('rw', db.brews, db.beans, async () => {
    const brew = await db.brews.get(brewId);
    if (!brew) return;
    const t = normaliseTasting(tasting);
    await db.brews.update(brewId, { tasting: t, updatedAt: nowIso() });
    await discoverNotes(brew.beanId, t?.notes ?? []);
  });

/** Delete a brew and put its dose back on the bag. */
export const deleteBrew = async (id: string) =>
  db.transaction('rw', db.brews, db.beans, async () => {
    const brew = await db.brews.get(id);
    if (!brew) return;
    await adjustBean(brew.beanId, brew.doseG);
    await db.brews.delete(id);
  });

export const recentBrews = (limit = 10, method?: MethodKind) => {
  const all = db.brews.orderBy('brewedAt').reverse();
  return (method ? all.filter((b) => b.method === method) : all).limit(limit).toArray();
};

/** Most recent brew of this bean with this method, for "use last settings". */
export const lastBrewFor = async (beanId: string, method: MethodKind): Promise<Brew | undefined> => {
  const list = await db.brews.where('beanId').equals(beanId).filter((b) => b.method === method).toArray();
  return list.sort((a, b) => b.brewedAt.localeCompare(a.brewedAt))[0];
};

// --- Drink recipes ----------------------------------------------------------

export const saveDrinkRecipe = async (input: Omit<DrinkRecipe, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
  const now = nowIso();
  const existing = input.id ? await db.drinks.get(input.id) : undefined;
  const id = existing?.id ?? input.id ?? uid();
  await db.drinks.put({
    ...input,
    ingredients: input.ingredients.filter((i) => i.item.trim()),
    id,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });
  return id;
};

export const deleteDrinkRecipe = (id: string) => db.drinks.delete(id);
