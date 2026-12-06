import { beforeEach, describe, expect, it } from 'vitest';
import { BrewDB, db, saveBean, saveBrew, useDatabase } from './db';
import { BACKUP_NAME, backupToDrive, deleteDriveBackup, isAuthError, remoteInfo, restoreFromDrive, setDriveFetch } from './drive';

/** A tiny in-memory stand-in for the parts of the Drive API we use. */
const fakeDrive = (token = 'good') => {
  const files = new Map<string, { name: string; body: string; appProperties: Record<string, string>; modifiedTime: string }>();
  let n = 0;
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const parseMultipart = (body: string) => {
    const parts = body.split(/--brewlab-boundary-7c41e9(?:--)?/).map((p) => p.trim()).filter(Boolean);
    const content = (p: string) => p.slice(p.indexOf('\r\n\r\n') + 4);
    return { meta: JSON.parse(content(parts[0])), data: content(parts[1]) };
  };
  setDriveFetch(async (url, init = {}) => {
    const auth = (init.headers as Record<string, string>)?.Authorization;
    if (auth !== `Bearer ${token}`) return json({ error: { message: 'Invalid Credentials' } }, 401);
    const u = new URL(url);
    const method = init.method ?? 'GET';
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      const list = [...files.entries()].map(([id, f]) => ({ id, ...f }));
      return json({ files: list.sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime)).map((f) => ({ id: f.id, modifiedTime: f.modifiedTime, appProperties: f.appProperties })) });
    }
    if (u.pathname === '/upload/drive/v3/files' && method === 'POST') {
      const { meta, data } = parseMultipart(String(init.body));
      expect(meta.parents).toEqual(['appDataFolder']);
      const id = `f${++n}`;
      files.set(id, { name: meta.name, body: data, appProperties: meta.appProperties, modifiedTime: new Date().toISOString() });
      return json({ id, modifiedTime: files.get(id)!.modifiedTime });
    }
    const patch = u.pathname.match(/^\/upload\/drive\/v3\/files\/(\w+)$/);
    if (patch && method === 'PATCH') {
      const { meta, data } = parseMultipart(String(init.body));
      files.set(patch[1], { name: meta.name, body: data, appProperties: meta.appProperties, modifiedTime: new Date().toISOString() });
      return json({ id: patch[1] });
    }
    const one = u.pathname.match(/^\/drive\/v3\/files\/(\w+)$/);
    if (one && method === 'GET' && u.searchParams.get('alt') === 'media') return new Response(files.get(one[1])!.body);
    if (one && method === 'DELETE') {
      files.delete(one[1]);
      return new Response(null, { status: 204 });
    }
    return json({ error: { message: `unhandled ${method} ${url}` } }, 500);
  });
  return files;
};

const freshDb = async () => {
  const fresh = new BrewDB(`test-${Math.random()}`);
  useDatabase(fresh);
  await fresh.open();
};

const addBrew = async () => {
  const beanId = await saveBean({ name: 'A', roaster: 'R', initialWeightG: 250, roasterNotes: [], discoveredNotes: [], isActive: true });
  await saveBrew({ method: 'espresso', beanId, brewerId: 'x', doseG: 18, outG: 36, stages: [], brewedAt: new Date().toISOString() });
};

describe('Google Drive backup', () => {
  beforeEach(freshDb);

  it('backs up to one file, then updates it in place', async () => {
    const files = fakeDrive();
    await addBrew();
    expect((await backupToDrive('good')).status).toBe('ok');
    await addBrew();
    const r = await backupToDrive('good');
    expect(r.status).toBe('ok');
    expect(files.size).toBe(1);
    const [f] = [...files.values()];
    expect(f.name).toBe(BACKUP_NAME);
    expect(f.appProperties).toMatchObject({ brews: '2', beans: '2' });
    expect(await remoteInfo('good')).toMatchObject({ brews: 2, beans: 2 });
  });

  it('restores onto a new device', async () => {
    fakeDrive();
    await addBrew();
    await backupToDrive('good');
    await freshDb();
    expect(await db.brews.count()).toBe(0);
    const s = await restoreFromDrive('good');
    expect(s).toMatchObject({ brews: 1, beans: 1 });
    expect((await db.beans.toArray())[0].remainingWeightG).toBe(232);
  });

  it('will not let an empty or smaller device overwrite a fuller backup unless forced', async () => {
    const files = fakeDrive();
    await addBrew();
    await addBrew();
    await backupToDrive('good');
    await freshDb();
    expect((await backupToDrive('good')).status).toBe('empty');
    await addBrew();
    const r = await backupToDrive('good');
    expect(r).toMatchObject({ status: 'blocked', remote: { brews: 2 }, local: { brews: 1 } });
    expect([...files.values()][0].appProperties.brews).toBe('2');
    expect((await backupToDrive('good', { force: true })).status).toBe('ok');
    expect([...files.values()][0].appProperties.brews).toBe('1');
  });

  it('reports expired sign-in and deletes everything on request', async () => {
    fakeDrive();
    await addBrew();
    await expect(backupToDrive('stale')).rejects.toMatchObject({ status: 401 });
    await backupToDrive('good');
    expect(await deleteDriveBackup('good')).toBe(1);
    expect(await remoteInfo('good')).toBeNull();
    expect(await restoreFromDrive('good')).toBeNull();
  });

  it('tells a switched-off Drive API and a missing permission apart from an expired sign-in', async () => {
    const reply = (body: unknown) => setDriveFetch(async () => new Response(JSON.stringify(body), { status: 403 }));
    reply({ error: { code: 403, message: 'Google Drive API has not been used in project 1 before or it is disabled.', errors: [{ reason: 'accessNotConfigured' }] } });
    const off = await remoteInfo('t').catch((e) => e);
    expect(off).toMatchObject({ status: 403, problem: 'disabled' });
    expect(isAuthError(off)).toBe(false);

    reply({ error: { code: 403, message: 'Request had insufficient authentication scopes.', details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] } });
    const scope = await remoteInfo('t').catch((e) => e);
    expect(scope).toMatchObject({ problem: 'scope' });
    expect(isAuthError(scope)).toBe(true);

    reply({ error: { code: 403, message: 'The user has exceeded their Drive storage quota', errors: [{ reason: 'storageQuotaExceeded' }] } });
    const other = await remoteInfo('t').catch((e) => e);
    expect(other).toMatchObject({ problem: 'other' });
    expect(other.message).toContain('storage quota');
  });
});
