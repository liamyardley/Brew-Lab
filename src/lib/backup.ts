// Whole-app JSON export/import. The same document will later be what the
// Google Drive backup writes, so bump BACKUP_VERSION on incompatible changes.

import { db } from './db';
import type { Bean, Brew, Brewer, Grinder, Profile } from './types';
import { nowIso } from './util';

export const BACKUP_FORMAT = 'brew-log';
export const BACKUP_VERSION = 1;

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
}

export const exportAll = async (): Promise<BackupDoc> => {
  const [beans, brewers, grinders, profiles, brews] = await Promise.all([
    db.beans.toArray(),
    db.brewers.toArray(),
    db.grinders.toArray(),
    db.profiles.filter((p) => !p.builtIn).toArray(),
    db.brews.toArray(),
  ]);
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: nowIso(), beans, brewers, grinders, profiles, brews };
};

export class BackupError extends Error {}

const isArr = (v: unknown): v is unknown[] => Array.isArray(v);

/** Check a parsed document is one of ours before anything is overwritten. */
export const validateBackup = (raw: unknown): BackupDoc => {
  if (!raw || typeof raw !== 'object') throw new BackupError('That file is not a Brew Log backup.');
  const doc = raw as Partial<BackupDoc>;
  if (doc.format !== BACKUP_FORMAT) throw new BackupError('That file is not a Brew Log backup.');
  if (typeof doc.version !== 'number' || doc.version > BACKUP_VERSION) {
    throw new BackupError('This backup was made by a newer version of the app. Update the app and try again.');
  }
  for (const key of ['beans', 'brewers', 'grinders', 'profiles', 'brews'] as const) {
    if (!isArr(doc[key])) throw new BackupError(`The backup is missing its ${key} list.`);
  }
  return doc as BackupDoc;
};

export interface ImportSummary { beans: number; brewers: number; grinders: number; profiles: number; brews: number }

/** Replace everything on this device with the backup's contents. */
export const importAll = async (raw: unknown): Promise<ImportSummary> => {
  const doc = validateBackup(raw);
  await db.transaction('rw', [db.beans, db.brewers, db.grinders, db.profiles, db.brews], async () => {
    await Promise.all([db.beans.clear(), db.brewers.clear(), db.grinders.clear(), db.brews.clear()]);
    await db.profiles.filter((p) => !p.builtIn).delete();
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
  };
};

export const wipeAll = async () => {
  await db.transaction('rw', [db.beans, db.brewers, db.grinders, db.profiles, db.brews], async () => {
    await Promise.all([db.beans.clear(), db.brewers.clear(), db.grinders.clear(), db.brews.clear()]);
    await db.profiles.filter((p) => !p.builtIn).delete();
  });
};

export const backupFileName = (d = new Date()) => `brew-log-${d.toISOString().slice(0, 10)}.json`;
