import { beforeEach, describe, expect, it } from 'vitest';
import { checkKey, clearKey, getKey, looksLikeKey, maskKey, monthKey, previousMonth, recordSpend, setKey, spendFor } from './barista';
import { readLabel } from './scan';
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

describe('what bArIsta costs', () => {
  beforeEach(() => store.clear());

  it('adds up each answer by month and by job', () => {
    const dec = new Date(2026, 11, 8);
    recordSpend('recipe', 0.0003, dec);
    recordSpend('recipe', 0.0008, dec);
    recordSpend('scan', 0.0091, dec);
    recordSpend('dialin', undefined, dec); // cost not reported: counted, not priced
    recordSpend('scan', 0.01, new Date(2026, 10, 30));
    const m = spendFor('2026-12');
    expect(m.count).toBe(4);
    expect(m.cost).toBeCloseTo(0.0102, 6);
    expect(m.jobs.recipe).toEqual({ cost: expect.closeTo(0.0011, 6), count: 2 });
    expect(m.jobs.dialin).toEqual({ cost: 0, count: 1 });
    expect(spendFor('2026-11').cost).toBe(0.01);
    expect(previousMonth(dec)).toBe('2026-11');
    expect(previousMonth(new Date(2027, 0, 5))).toBe('2026-12');
  });

  it('is recorded automatically for every answer, under the right job', async () => {
    const f = (async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"name":"X"}' } }], usage: { cost: 0.0042 } }), { status: 200 })) as unknown as typeof fetch;
    await readLabel(FAKE, 'data:image/jpeg;base64,AAAA', f);
    expect(spendFor(monthKey()).jobs.scan).toEqual({ cost: 0.0042, count: 1 });
  });
});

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
    const ok = await checkKey(FAKE, reply(200, { data: { label: 'BrewTheory', usage: 0.25, limit: 2, limit_remaining: 1.75 } }));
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
