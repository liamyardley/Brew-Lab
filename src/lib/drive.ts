// Optional Google Drive backup (same approach as Little Milestones).
//
// The whole app (the same document as Export backup) is written as one file
// in Drive's appDataFolder: a hidden, per-app folder the user can see the size
// of but not browse, and which no other app can read. The scope asked for is
// drive.appdata, the narrowest Drive scope there is.
//
// Counts are stored on the file as appProperties so the app can see what a
// backup holds without downloading it — that is what stops an empty or
// half-set-up device from overwriting a fuller backup.

import { exportAll, importAll, type BackupDoc, type ImportSummary } from './backup';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const BACKUP_NAME = 'brewlab-backup.json';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const BOUNDARY = 'brewlab-boundary-7c41e9';

/**
 * Why Google refused: `expired` (sign in again), `scope` (the Drive box was
 * left unticked on the consent screen), `disabled` (the Drive API is not
 * turned on in the Google Cloud project), or anything else.
 */
export type DriveProblem = 'expired' | 'scope' | 'disabled' | 'other';

export class DriveError extends Error {
  constructor(message: string, readonly status?: number, readonly problem: DriveProblem = 'other') {
    super(message);
  }
}

/** True when signing in again could fix it. */
export const isAuthError = (e: unknown) => e instanceof DriveError && (e.problem === 'expired' || e.problem === 'scope');

export const SCOPE_MESSAGE =
  'BrewTheory was not given access to its Google Drive folder. Connect again and tick the box that lets BrewTheory see and manage its own configuration data in your Google Drive.';

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
let doFetch: Fetch = (input, init) => fetch(input, init);

/** Tests only. */
export const setDriveFetch = (f: Fetch) => {
  doFetch = f;
};

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const check = async (res: Response, what: string): Promise<Response> => {
  if (res.ok) return res;
  let detail = '';
  const reasons: string[] = [];
  try {
    const err = ((await res.json()) as {
      error?: { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
    })?.error;
    detail = err?.message ?? '';
    for (const x of [...(err?.errors ?? []), ...(err?.details ?? [])]) if (x?.reason) reasons.push(x.reason);
  } catch { /* not JSON */ }
  const has = (...r: string[]) => reasons.some((x) => r.includes(x));
  if (res.status === 401) {
    throw new DriveError('Google sign-in has expired. Connect again to continue.', res.status, 'expired');
  }
  if (res.status === 403 && (has('accessNotConfigured', 'SERVICE_DISABLED') || /has not been used|is disabled/i.test(detail))) {
    throw new DriveError(
      'The Google Drive API is not turned on for this app. In Google Cloud, open APIs & Services → Library, find Google Drive API and press Enable, then try again in a few minutes.',
      res.status,
      'disabled',
    );
  }
  if (res.status === 403 && (has('insufficientPermissions', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT') || /insufficient authentication scopes/i.test(detail))) {
    throw new DriveError(SCOPE_MESSAGE, res.status, 'scope');
  }
  throw new DriveError(`${what} failed (${res.status})${detail ? `: ${detail}` : ''}`, res.status);
};

export interface RemoteBackup {
  id: string;
  modifiedTime: string;
  brews: number;
  beans: number;
  exportedAt?: string;
}

/** What the Drive backup holds, without downloading it; null if there is none. */
export const remoteInfo = async (token: string): Promise<RemoteBackup | null> => {
  const q = encodeURIComponent(`name = '${BACKUP_NAME}' and trashed = false`);
  const url = `${API}/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime desc&pageSize=1&fields=files(id,modifiedTime,appProperties)`;
  const res = await check(await doFetch(url, { headers: auth(token) }), 'Looking for the backup');
  const file = ((await res.json()) as { files?: { id: string; modifiedTime: string; appProperties?: Record<string, string> }[] }).files?.[0];
  if (!file) return null;
  const p = file.appProperties ?? {};
  return { id: file.id, modifiedTime: file.modifiedTime, brews: Number(p.brews ?? 0), beans: Number(p.beans ?? 0), exportedAt: p.exportedAt };
};

const upload = async (token: string, doc: BackupDoc, existingId?: string): Promise<RemoteBackup> => {
  const appProperties = {
    brews: String(doc.brews.length),
    beans: String(doc.beans.length),
    exportedAt: doc.exportedAt,
    version: String(doc.version),
  };
  const metadata = existingId ? { name: BACKUP_NAME, appProperties } : { name: BACKUP_NAME, parents: ['appDataFolder'], appProperties };
  const body =
    `--${BOUNDARY}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${BOUNDARY}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(doc)}\r\n--${BOUNDARY}--`;
  const url = existingId
    ? `${UPLOAD}/files/${existingId}?uploadType=multipart&fields=id,modifiedTime`
    : `${UPLOAD}/files?uploadType=multipart&fields=id,modifiedTime`;
  const res = await check(
    await doFetch(url, {
      method: existingId ? 'PATCH' : 'POST',
      headers: { ...auth(token), 'Content-Type': `multipart/related; boundary=${BOUNDARY}` },
      body,
    }),
    'Uploading the backup',
  );
  const out = (await res.json()) as { id: string; modifiedTime?: string };
  return { id: out.id, modifiedTime: out.modifiedTime ?? new Date().toISOString(), brews: doc.brews.length, beans: doc.beans.length, exportedAt: doc.exportedAt };
};

export type BackupResult =
  | { status: 'ok'; remote: RemoteBackup }
  /** Not written: the Drive copy holds more than this device does. */
  | { status: 'blocked'; remote: RemoteBackup; local: { brews: number; beans: number } }
  /** Not written: nothing on this device worth saving. */
  | { status: 'empty' };

/**
 * Write everything on this device to Drive. Unless `force` is set, refuses to
 * replace a backup that holds more brews or beans than this device — the usual
 * sign of a new phone that has not been restored yet.
 */
export const backupToDrive = async (token: string, opts: { force?: boolean } = {}): Promise<BackupResult> => {
  const doc = await exportAll();
  const local = { brews: doc.brews.length, beans: doc.beans.length };
  if (!opts.force && local.brews === 0 && local.beans === 0 && doc.cafeTastings.length === 0) return { status: 'empty' };
  const remote = await remoteInfo(token);
  if (!opts.force && remote && (remote.brews > local.brews || remote.beans > local.beans)) {
    return { status: 'blocked', remote, local };
  }
  return { status: 'ok', remote: await upload(token, doc, remote?.id) };
};

/** Replace everything on this device with the Drive backup. */
export const restoreFromDrive = async (token: string): Promise<ImportSummary | null> => {
  const remote = await remoteInfo(token);
  if (!remote) return null;
  const res = await check(await doFetch(`${API}/files/${remote.id}?alt=media`, { headers: auth(token) }), 'Downloading the backup');
  return importAll(await res.json());
};

/** Remove everything BrewTheory has put in the user's Drive. Returns how many files went. */
export const deleteDriveBackup = async (token: string): Promise<number> => {
  const res = await check(
    await doFetch(`${API}/files?spaces=appDataFolder&fields=files(id)&pageSize=100`, { headers: auth(token) }),
    'Listing the backup',
  );
  const files = ((await res.json()) as { files?: { id: string }[] }).files ?? [];
  for (const f of files) {
    const del = await doFetch(`${API}/files/${f.id}`, { method: 'DELETE', headers: auth(token) });
    if (!del.ok && del.status !== 404) await check(del, 'Deleting the backup');
  }
  return files.length;
};
