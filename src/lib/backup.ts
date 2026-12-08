// Whole-app JSON export/import. The same document will later be what the
// Google Drive backup writes, so bump BACKUP_VERSION on incompatible changes.

import { db } from './db';
import type { Bean, Brew, Brewer, CafeTasting, DrinkRecipe, Grinder, Profile } from './types';
import { nowIso } from './util';

export const BACKUP_FORMAT = 'brewlab';
/** v2 added drink recipes, v3 café tastings; older files still import (with none). */
export const BACKUP_VERSION = 3;

export interface BackupDoc {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  beans: Bean[];
  brewers: Brewer[];
  grinders: Grinder[];
  /** User profiles only; built-ins ship with the app. */
  profiles: Profile[];
  brews: Brew[];
  drinks: DrinkRecipe[];
  cafeTastings: CafeTasting[];
}

export const exportAll = async (): Promise<BackupDoc> => {
  const [beans, brewers, grinders, profiles, brews, drinks, cafeTastings] = await Promise.all([
    db.beans.toArray(),
    db.brewers.toArray(),
    db.grinders.toArray(),
    db.profiles.filter((p) => !p.builtIn).toArray(),
    db.brews.toArray(),
    db.drinks.toArray(),
    db.cafeTastings.toArray(),
  ]);
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: nowIso(), beans, brewers, grinders, profiles, brews, drinks, cafeTastings };
};

export class BackupError extends Error {}

const isArr = (v: unknown): v is unknown[] => Array.isArray(v);

/** Check a parsed document is one of ours before anything is overwritten. */
export const validateBackup = (raw: unknown): BackupDoc => {
  if (!raw || typeof raw !== 'object') throw new BackupError('That file is not a BrewTheory backup.');
  const doc = raw as Partial<BackupDoc>;
  if (doc.format !== BACKUP_FORMAT) throw new BackupError('That file is not a BrewTheory backup.');
  if (typeof doc.version !== 'number' || doc.version > BACKUP_VERSION) {
    throw new BackupError('This backup was made by a newer version of the app. Update the app and try again.');
  }
  for (const key of ['beans', 'brewers', 'grinders', 'profiles', 'brews'] as const) {
    if (!isArr(doc[key])) throw new BackupError(`The backup is missing its ${key} list.`);
  }
  if (doc.drinks !== undefined && !isArr(doc.drinks)) throw new BackupError('The backup has a broken drinks list.');
  if (doc.cafeTastings !== undefined && !isArr(doc.cafeTastings)) throw new BackupError('The backup has a broken café tastings list.');
  return { ...(doc as BackupDoc), drinks: doc.drinks ?? [], cafeTastings: doc.cafeTastings ?? [] };
};

export interface ImportSummary { beans: number; brewers: number; grinders: number; profiles: number; brews: number; drinks: number; cafeTastings: number }

/** Replace everything on this device with the backup's contents. */
export const importAll = async (raw: unknown): Promise<ImportSummary> => {
  const doc = validateBackup(raw);
  await db.transaction('rw', [db.beans, db.brewers, db.grinders, db.profiles, db.brews, db.drinks, db.cafeTastings], async () => {
    await Promise.all([db.beans.clear(), db.brewers.clear(), db.grinders.clear(), db.brews.clear(), db.drinks.clear(), db.cafeTastings.clear()]);
    await db.profiles.filter((p) => !p.builtIn).delete();
    await db.drinks.bulkPut(doc.drinks);
    await db.cafeTastings.bulkPut(doc.cafeTastings);
    await db.beans.bulkPut(doc.beans);
    await db.brewers.bulkPut(doc.brewers);
    await db.grinders.bulkPut(doc.grinders);
    await db.profiles.bulkPut(doc.profiles.filter((p) => !p.builtIn));
    await db.brews.bulkPut(doc.brews);
  });
  return {
    beans: doc.beans.length,
    brewers: doc.brewers.length,
    grinders: doc.grinders.length,
    profiles: doc.profiles.length,
    brews: doc.brews.length,
    drinks: doc.drinks.length,
    cafeTastings: doc.cafeTastings.length,
  };
};

export const wipeAll = async () => {
  await db.transaction('rw', [db.beans, db.brewers, db.grinders, db.profiles, db.brews, db.drinks, db.cafeTastings], async () => {
    await Promise.all([db.beans.clear(), db.brewers.clear(), db.grinders.clear(), db.brews.clear(), db.drinks.clear(), db.cafeTastings.clear()]);
    await db.profiles.filter((p) => !p.builtIn).delete();
  });
};

// The file name is only a label; importing reads the contents, so old "brewlab-" files still work.
export const backupFileName = (d = new Date()) => `brewtheory-${d.toISOString().slice(0, 10)}.json`;

// ---------------------------------------------------------------------------
// Kit files: equipment, profiles and drinks to ADD to what is already here
// (nothing is deleted). Used for a personal starter kit that is not shipped
// with the app.

export const KIT_FORMAT = 'brewlab-kit';

export interface KitDoc {
  format: typeof KIT_FORMAT;
  version: 1;
  name?: string;
  brewers?: Brewer[];
  grinders?: Grinder[];
  profiles?: Profile[];
  drinks?: DrinkRecipe[];
}

export interface KitSummary { brewers: number; grinders: number; profiles: number; drinks: number }

export const isKitDoc = (raw: unknown): raw is KitDoc =>
  !!raw && typeof raw === 'object' && (raw as { format?: unknown }).format === KIT_FORMAT;

/** "Flair PRO 2" and "flair pro-2" are the same thing. */
const sameName = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Add everything in a kit file. Never removes anything. An item already here
 * (same id, or same name — and same method for brewers) is updated in place,
 * keeping its id so brews that use it stay linked.
 */
export const importKit = async (raw: unknown): Promise<KitSummary> => {
  if (!isKitDoc(raw)) throw new BackupError('That file is not a BrewTheory kit.');
  const now = nowIso();
  const merge = <T extends { id: string; name: string; createdAt?: string; updatedAt?: string }>(incoming: T[], existing: T[], match: (a: T, b: T) => boolean): T[] =>
    incoming.map((item) => {
      const hit = existing.find((e) => e.id === item.id) ?? existing.find((e) => match(e, item));
      return hit
        ? { ...hit, ...item, id: hit.id, createdAt: hit.createdAt, updatedAt: now }
        : { ...item, createdAt: item.createdAt ?? now, updatedAt: now };
    });
  let summary: KitSummary = { brewers: 0, grinders: 0, profiles: 0, drinks: 0 };
  await db.transaction('rw', [db.brewers, db.grinders, db.profiles, db.drinks], async () => {
    const brewers = merge(raw.brewers ?? [], await db.brewers.toArray(), (a, b) => sameName(a.name, b.name) && a.method === b.method);
    const grinders = merge(raw.grinders ?? [], await db.grinders.toArray(), (a, b) => sameName(a.name, b.name));
    // Kit profiles are always the user's own; never overwrite a shipped one.
    const profiles = merge(
      (raw.profiles ?? []).filter((p) => !p.id.startsWith('builtin-')).map((p) => ({ ...p, builtIn: false })),
      (await db.profiles.toArray()).filter((p) => !p.builtIn),
      (a, b) => sameName(a.name, b.name) && a.method === b.method,
    );
    const drinks = merge(raw.drinks ?? [], await db.drinks.toArray(), (a, b) => sameName(a.name, b.name));
    await db.brewers.bulkPut(brewers);
    await db.grinders.bulkPut(grinders);
    await db.profiles.bulkPut(profiles);
    await db.drinks.bulkPut(drinks);
    summary = { brewers: brewers.length, grinders: grinders.length, profiles: profiles.length, drinks: drinks.length };
  });
  return summary;
};
