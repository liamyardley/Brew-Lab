import { beforeEach, describe, expect, it } from 'vitest';
import { checkKey, clearKey, getKey, looksLikeKey, maskKey, setKey } from './barista';
import { BrewDB, saveBean, useDatabase } from './db';
import { exportAll } from './backup';

// A stand-in for the browser's localStorage.
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const FAKE = 'sk-or-v1-0123456789abcdef0123456789abcdef';
const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('the OpenRouter key', () => {
  beforeEach(() => store.clear());

  it('is stored on the device and can be removed', () => {
    expect(getKey()).toBeNull();
    setKey(`  ${FAKE} `);
    expect(getKey()).toBe(FAKE);
    clearKey();
    expect(getKey()).toBeNull();
  });

  it('is only ever shown masked', () => {
    expect(maskKey(FAKE)).toBe('sk-or-…cdef');
    expect(maskKey(FAKE)).not.toContain('0123456789');
  });

  it('catches a half-pasted key before saving', () => {
    expect(looksLikeKey(FAKE)).toBe(true);
    expect(looksLikeKey('sk-or-v1-0123')).toBe(false);
    expect(looksLikeKey('sk-ant-whatever-0123456789abcdef0123')).toBe(false);
  });

  it('reports the limit left, or a clear error', async () => {
    const ok = await checkKey(FAKE, reply(200, { data: { label: 'BrewLab', usage: 0.25, limit: 2, limit_remaining: 1.75 } }));
    expect(ok).toMatchObject({ limit: 2, remaining: 1.75, usage: 0.25 });
    await expect(checkKey(FAKE, reply(401, { error: { message: 'No auth' } }))).rejects.toThrow(/did not accept/);
  });

  it('never ends up in the backup file (or Drive, which uses the same file)', async () => {
    const db = new BrewDB(`test-${Math.random()}`);
    useDatabase(db);
    await db.open();
    await saveBean({ name: 'A', roaster: 'R', initialWeightG: 250, roasterNotes: [], discoveredNotes: [], isActive: true });
    setKey(FAKE);
    const file = JSON.stringify(await exportAll());
    expect(file).not.toContain('sk-or-');
  });
});
