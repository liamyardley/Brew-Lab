import { beforeEach, describe, expect, it } from 'vitest';
import { BrewDB, db, deleteBrew, lastBrewFor, saveBean, saveBrew, saveProfile, useDatabase } from './db';
import { exportAll, importAll, validateBackup } from './backup';
import { BUILT_IN_PROFILES, describeStages, profilePoints, stageWarnings, totalSeconds } from './profiles';
import { snapGrind, grindOptionsCount } from './grind';
import { daysOffRoast, formatDuration, formatRatio, parseTags, roundToStep } from './util';
import type { Stage } from './types';

describe('util', () => {
  it('snaps to step without float noise', () => {
    expect(roundToStep(3.14159, 0.1)).toBe(3.1);
    expect(roundToStep(7.25, 0.5)).toBe(7.5);
    expect(roundToStep(0.30000000000000004, 0.1)).toBe(0.3);
  });
  it('formats ratios', () => {
    expect(formatRatio(18, 36)).toBe('1:2.0');
    expect(formatRatio(15, 250)).toBe('1:16.7');
    expect(formatRatio(0, 36)).toBeNull();
  });
  it('formats durations', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(75)).toBe('1:15');
    expect(formatDuration(16 * 3600)).toBe('16:00:00');
  });
  it('counts days off roast in calendar days', () => {
    expect(daysOffRoast('2026-12-01', new Date(2026, 11, 6, 7, 30))).toBe(5);
    expect(daysOffRoast(undefined)).toBeNull();
  });
  it('tidies tags', () => {
    expect(parseTags('blueberry, Milk chocolate; jasmine, blueberry')).toEqual(['Blueberry', 'Milk chocolate', 'Jasmine']);
  });
});

describe('grind scale', () => {
  const opus = { min: 0, max: 15, step: 0.1, unit: 'dial' };
  it('snaps and clamps to the grinder scale', () => {
    expect(snapGrind(opus, 7.34)).toBe(7.3);
    expect(snapGrind(opus, 22)).toBe(15);
    expect(snapGrind(opus, -1)).toBe(0);
    expect(snapGrind({ min: 0, max: 30, step: 1, unit: 'clicks' }, 12.6)).toBe(13);
  });
  it('counts positions', () => {
    expect(grindOptionsCount(opus)).toBe(151);
  });
});

describe('profiles', () => {
  const lever = BUILT_IN_PROFILES.find((p) => p.id === 'builtin-espresso-lever')!;
  it('totals stage time', () => {
    expect(totalSeconds(lever.stages)).toBe(30);
    const cold = BUILT_IN_PROFILES.find((p) => p.method === 'coldbrew')!;
    expect(totalSeconds(cold.stages)).toBe(16 * 3600);
  });
  it('draws tapers as straight lines from the previous pressure', () => {
    const pts = profilePoints('espresso', lever.stages);
    expect(pts).toEqual([
      { t: 0, y: 0 },
      { t: 0, y: 3 },
      { t: 5, y: 3 },
      { t: 5, y: 8 },
      { t: 17, y: 8 },
      { t: 30, y: 5.5 },
    ]);
  });
  it('draws filter water as cumulative', () => {
    const v60 = BUILT_IN_PROFILES.find((p) => p.id === 'builtin-filter-v60')!;
    const pts = profilePoints('filter', v60.stages);
    expect(pts[pts.length - 1]).toEqual({ t: 165, y: 250 });
    expect(Math.max(...pts.map((p) => p.y))).toBe(250);
  });
  it('describes and warns', () => {
    expect(describeStages(lever.stages)).toBe('Pre-infuse 3 bar · 5s → 8 bar · 12s → Taper → 5.5 bar · 13s');
    const bad: Stage[] = [
      { id: 'a', type: 'bloom', values: { water: 50, seconds: 30 } },
      { id: 'b', type: 'pour', values: { water: 40, seconds: 30 } },
    ];
    expect(Object.keys(stageWarnings(bad))).toEqual(['b']);
  });
});

describe('database', () => {
  beforeEach(async () => {
    const fresh = new BrewDB(`test-${Math.random()}`);
    useDatabase(fresh);
    await fresh.open();
  });

  const bean = (name: string) =>
    saveBean({ name, roaster: 'R', initialWeightG: 250, roasterNotes: [], discoveredNotes: [], isActive: true });

  const brew = (beanId: string, doseG: number, brewedAt = new Date().toISOString(), id?: string) =>
    saveBrew({ id, method: 'espresso', beanId, brewerId: 'x', doseG, outG: doseG * 2, stages: [], brewedAt });

  it('seeds built-in profiles', async () => {
    expect(await db.profiles.filter((p) => p.builtIn).count()).toBe(BUILT_IN_PROFILES.length);
  });

  it('deducts dose, moves it on edit, and restores on delete', async () => {
    const a = await bean('A');
    const b = await bean('B');
    const id = await brew(a, 18);
    expect((await db.beans.get(a))!.remainingWeightG).toBe(232);

    await brew(a, 20, undefined, id);
    expect((await db.beans.get(a))!.remainingWeightG).toBe(230);

    await saveBrew({ ...(await db.brews.get(id))!, beanId: b });
    expect((await db.beans.get(a))!.remainingWeightG).toBe(250);
    expect((await db.beans.get(b))!.remainingWeightG).toBe(230);

    await deleteBrew(id);
    expect((await db.beans.get(b))!.remainingWeightG).toBe(250);
  });

  it('finds the last brew for a bean and method', async () => {
    const a = await bean('A');
    await brew(a, 18, '2026-12-01T08:00:00.000Z');
    const latest = await brew(a, 19, '2026-12-03T08:00:00.000Z');
    expect((await lastBrewFor(a, 'espresso'))!.id).toBe(latest);
    expect(await lastBrewFor(a, 'filter')).toBeUndefined();
  });

  it('refuses to edit built-in profiles', async () => {
    await expect(saveProfile({ id: 'builtin-espresso-classic', name: 'x', method: 'espresso', stages: [] })).rejects.toThrow();
  });

  it('round-trips a backup', async () => {
    const a = await bean('A');
    await brew(a, 18);
    await saveProfile({ name: 'Mine', method: 'espresso', stages: [] });
    const doc = JSON.parse(JSON.stringify(await exportAll()));
    expect(doc.profiles).toHaveLength(1);

    const other = new BrewDB(`test-${Math.random()}`);
    useDatabase(other);
    await other.open();
    const summary = await importAll(doc);
    expect(summary).toMatchObject({ beans: 1, brews: 1, profiles: 1 });
    expect((await db.beans.get(a))!.remainingWeightG).toBe(232);
    expect(await db.profiles.count()).toBe(BUILT_IN_PROFILES.length + 1);
  });

  it('rejects files that are not backups', () => {
    expect(() => validateBackup({ hello: 1 })).toThrow(/not a BrewTheory backup/);
    expect(() => validateBackup({ format: 'brewlab', version: 99 })).toThrow(/newer version/);
  });
});
