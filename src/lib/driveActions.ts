import { useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { driveConfigured } from '../config';
import { backupToDrive, DriveError, isAuthError, restoreFromDrive, deleteDriveBackup, remoteInfo, type BackupResult } from './drive';
import { cachedToken, forgetToken, signIn, signOut } from './googleAuth';
import { getDriveState, setDriveState } from './driveState';

/** Run a Drive call with a token, signing in again once if the old token was rejected. Call from a tap. */
const withToken = async <T,>(fn: (token: string) => Promise<T>, consent = false): Promise<T> => {
  const token = await signIn({ consent });
  try {
    return await fn(token);
  } catch (e) {
    if (!isAuthError(e)) throw e;
    forgetToken();
    // A missing Drive permission needs the consent screen again, not just a fresh token.
    return fn(await signIn({ consent: e instanceof DriveError && e.problem === 'scope' }));
  }
};

const recordOk = (r: BackupResult) => {
  if (r.status === 'ok') {
    setDriveState({
      connected: true,
      lastBackupAt: new Date().toISOString(),
      lastBackupCounts: { brews: r.remote.brews, beans: r.remote.beans },
      lastProblem: undefined,
    });
  }
};

/** First connect: consent popup, then report what is already in Drive. */
export const connectDrive = async () => {
  const remote = await withToken(remoteInfo, true);
  setDriveState({ connected: true, lastProblem: undefined });
  return remote;
};

export const disconnectDrive = async () => {
  await signOut();
  setDriveState({ connected: false });
};

export const backupNow = async (opts: { force?: boolean } = {}) => {
  const r = await withToken((t) => backupToDrive(t, opts));
  recordOk(r);
  return r;
};

export const checkRemote = () => withToken(remoteInfo);

export const restoreNow = async () => {
  const summary = await withToken(restoreFromDrive);
  if (summary) {
    // What is on this device now matches Drive.
    setDriveState({ connected: true, lastBackupAt: new Date().toISOString(), lastBackupCounts: { brews: summary.brews, beans: summary.beans }, lastProblem: undefined });
  }
  return summary;
};

export const deleteFromDrive = () => withToken(deleteDriveBackup);

/**
 * Back up a few seconds after anything changes, while auto-backup is on and a
 * token from an earlier tap is still valid. Never opens a popup by itself.
 */
export const useAutoBackup = () => {
  const fingerprint = useLiveQuery(async () => {
    const latest = async (t: typeof db.brews | typeof db.beans | typeof db.cafeTastings) =>
      (await t.toArray()).reduce((m, x) => (x.updatedAt > m ? x.updatedAt : m), '');
    const [brews, beans, brewers, grinders, profiles, drinks, cafe] = await Promise.all([
      db.brews.count(), db.beans.count(), db.brewers.count(), db.grinders.count(), db.profiles.count(), db.drinks.count(), db.cafeTastings.count(),
    ]);
    return [brews, beans, brewers, grinders, profiles, drinks, cafe, await latest(db.brews), await latest(db.beans), await latest(db.cafeTastings)].join('|');
  }, []);
  const first = useRef<string | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (fingerprint === undefined) return;
    if (first.current === undefined) {
      first.current = fingerprint;
      return;
    }
    if (fingerprint === first.current) return;
    first.current = fingerprint;
    const s = getDriveState();
    if (!driveConfigured() || !s.connected || !s.autoBackup) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      const token = cachedToken();
      if (!token) return; // the home screen reminder takes over
      try {
        const r = await backupToDrive(token);
        if (r.status === 'ok') recordOk(r);
        else if (r.status === 'blocked') {
          setDriveState({ lastProblem: `Not backed up: Google Drive has ${r.remote.brews} brews but this device has ${r.local.brews}. Restore first, or back up from Settings to replace it.` });
        }
      } catch (e) {
        if (isAuthError(e)) forgetToken();
        setDriveState({ lastProblem: e instanceof Error ? `Auto-backup failed: ${e.message}` : 'Auto-backup failed.' });
      }
    }, 4000);
  }, [fingerprint]);

  useEffect(() => () => window.clearTimeout(timer.current), []);
};
