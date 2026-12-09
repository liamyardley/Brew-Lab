import { describe, expect, it } from 'vitest';
import type { Bean, Brew, Brewer, Grinder, Profile } from './types';
import { buildContext, canAdvise, cleanSettings, describePlanned, dialIn, PERSONA, refineRecipe, startingRecipe, type AdviceInput } from './advice';
import { adviceToApply, brewAgainUrl } from '../components/BrewAdvice';
import { BrewDB, db, saveAdvice, saveBean, saveBrew, useDatabase } from './db';

const NOW = new Date('2026-12-08T08:00:00');
const bean: Bean = {
  id: 'pao', name: 'Pa-O', roaster: "Toby's Estate", originCountry: 'Myanmar', region: 'Shan State', process: 'Natural', roastLevel: 'Light',
  roastDate: '2026-11-24', initialWeightG: 250, remainingWeightG: 150, roasterNotes: ['Plum', 'Cacao'], discoveredNotes: [],
  isActive: true, createdAt: '', updatedAt: '',
};
const flair: Brewer = { id: 'flair', name: 'Flair PRO 2', method: 'espresso', manualLever: true, isActive: true, createdAt: '', updatedAt: '' };
const opus: Grinder = { id: 'opus', name: 'Fellow Opus 2', scale: { min: 0, max: 10, step: 0.1, unit: '' }, isActive: true, createdAt: '', updatedAt: '' };
const lever: Profile = { id: 'p1', name: 'Lever', method: 'espresso', builtIn: false, stages: [], createdAt: '', updatedAt: '' } as Profile;
const brew = (id: string, extra: Partial<Brew> = {}): Brew => ({
  id, method: 'espresso', beanId: 'pao', brewerId: 'flair', grinderId: 'opus', grindSetting: 3.4, doseG: 18, outG: 36, waterTempC: 93,
  totalTimeS: 28, stages: [], brewedAt: '2026-12-07T08:00:00.000Z', createdAt: '', updatedAt: '', ...extra,
} as Brew);
const input = (brews: Brew[]): AdviceInput => ({ method: 'espresso', bean, brewer: flair, grinder: opus, brews, profiles: [lever], now: NOW });

/** A fake OpenRouter that records the request and answers with `content`. */
const fake = (content: object) => {
  const sent: Record<string, unknown>[] = [];
  const f = (async (_: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }], usage: { cost: 0.0012 } }), { status: 200 });
  }) as unknown as typeof fetch;
  return { f, sent };
};

describe('what bArIsta is told', () => {
  it('describes the kit, the grinder’s scale, the bean and its brews', () => {
    const ctx = buildContext(input([brew('a', { tasting: { stars: 2.5, bottleneck: 'too_sour', acidity: 4.5, notes: ['Plum'] } })]));
    expect(ctx).toContain('Flair PRO 2 (manual lever, no boiler: needs preheating)');
    expect(ctx).toContain('GRINDER: Fellow Opus 2, scale 0–10 in steps of 0.1; lower is finer');
    expect(ctx).toContain("BEAN: Toby's Estate Pa-O; Myanmar, Shan State; Natural; light roast; roasted 14 days ago; roaster notes: Plum, Cacao");
    expect(ctx).toContain('18g → 36g (1:2); grind 3.4 on Fellow Opus 2; 93°C; 28s; rated 2.5/5; “Too sour / sharp”; taste (1–5) acidity 4.5; notes Plum');
    expect(ctx).toContain('PROFILES I HAVE (use the exact name): “Lever”');
  });

  it('keeps the persona’s rules: your kit only, your grinder’s numbers', () => {
    expect(PERSONA).toMatch(/Never suggest buying/);
    expect(PERSONA).toMatch(/user's own grinder scale/);
  });
});

describe('starting recipe', () => {
  it('asks with thinking on and strict JSON, and keeps only sensible numbers', async () => {
    const { f, sent } = fake({ doseG: 18, outG: 40, grind: 3.27, tempC: 94, timeS: 30, profile: 'Lever', technique: 'Preheat well.', why: 'Light natural: go longer.' });
    const r = await startingRecipe('sk-or-test', input([]), [opus], f);
    expect(sent[0].reasoning).toEqual({ enabled: true, exclude: true });
    expect((sent[0].response_format as { type: string }).type).toBe('json_schema');
    expect(r).toMatchObject({ doseG: 18, outG: 40, grindSetting: 3.3, waterTempC: 94, timeS: 30, profile: 'Lever', technique: 'Preheat well.', cost: 0.0012 });
  });

  it('asks for and keeps a reason for each setting', async () => {
    const { f, sent } = fake({
      doseG: 18, outG: 40, grind: 3.2, tempC: 93, timeS: 30, profile: 'Lever', technique: 'x', why: 'y',
      reasons: { dose: null, out: 'longer for this light roast', grind: '0.2 finer than last time (3.4): it ran fast at 17 s', temp: 'down to 93 °C: last time tasted bitter', time: null, profile: 'more pressure suits a light roast' },
    });
    const r = await startingRecipe('sk-or-test', input([]), [opus], f);
    const schema = (sent[0].response_format as { json_schema: { schema: { required: string[] } } }).json_schema.schema;
    expect(schema.required).toContain('reasons');
    expect(r.reasons).toEqual({
      out: 'longer for this light roast', grind: '0.2 finer than last time (3.4): it ran fast at 17 s',
      temp: 'down to 93 °C: last time tasted bitter', profile: 'more pressure suits a light roast',
    });
  });

  it('ignores a profile you don’t have and numbers that make no sense', async () => {
    const { f } = fake({ doseG: 180, outG: 40, grind: 42, tempC: 140, timeS: null, profile: 'Slayer 9-bar', technique: 'x', why: 'y' });
    const r = await startingRecipe('sk-or-test', input([]), [opus], f);
    expect(r.doseG).toBeUndefined();
    expect(r.waterTempC).toBeUndefined();
    expect(r.grindSetting).toBe(10); // snapped onto the scale
    expect(r.profile).toBeUndefined();
  });
});

describe('dial-in help', () => {
  it('sends this brew separately from the earlier ones', async () => {
    const earlier = brew('old', { brewedAt: '2026-12-05T08:00:00.000Z', tasting: { stars: 3, notes: [] } });
    const now = brew('now', { tasting: { stars: 2.5, bottleneck: 'too_sour', notes: [] } });
    const { f, sent } = fake({ change: 'Grind finer: 3.2.', why: 'Sour and fast.', expect: 'Sweeter.', alsoCheck: 'Did you WDT?', next: { doseG: 18, outG: 36, grind: 3.2, tempC: null } });
    const a = await dialIn('sk-or-test', now, input([earlier, now]), [opus], f);
    const user = (sent[0].messages as { content: string }[])[1].content;
    expect(user).toContain('THIS BREW: 2026-12-07');
    expect(user.split('THIS BREW')[0]).not.toContain('2026-12-07');
    expect(a).toMatchObject({ change: 'Grind finer: 3.2.', alsoCheck: 'Did you WDT?', next: { doseG: 18, outG: 36, grindSetting: 3.2 } });
    expect(a.next.waterTempC).toBeUndefined();
  });

  it('only offers advice once a brew is rated or tagged', () => {
    expect(canAdvise(brew('x'))).toBe(false);
    expect(canAdvise(brew('x', { tasting: { bottleneck: 'too_bitter', notes: [] } }))).toBe(true);
  });

  it('builds "Brew again with this" from the suggested settings', () => {
    expect(brewAgainUrl(brew('x'), { grindSetting: 3.2, waterTempC: 94 })).toBe('/brew/form?from=x&grind=3.2&temp=94');
  });

  it('keeps saved advice when the brew is edited', async () => {
    useDatabase(new BrewDB(`test-${Math.random()}`));
    await db.open();
    const beanId = await saveBean({ name: 'A', roaster: 'R', initialWeightG: 250, roasterNotes: [], discoveredNotes: [], isActive: true });
    const id = await saveBrew({ method: 'espresso', beanId, brewerId: 'b', doseG: 18, outG: 36, stages: [], brewedAt: NOW.toISOString() });
    await saveAdvice(id, { change: 'Finer', why: '', expect: '', next: {}, at: NOW.toISOString() });
    const b = (await db.brews.get(id))!;
    await saveBrew({ ...b, outG: 38 });
    expect((await db.brews.get(id))?.advice?.change).toBe('Finer');
  });
});

describe('refining what you entered', () => {
  it('describes the planned settings in your grinder’s numbers', () => {
    expect(describePlanned({ doseG: 18, outG: 40, grindSetting: 3.4, waterTempC: 93, totalTimeS: 28 }, opus))
      .toBe('18g → 40g (1:2.2); grind 3.4 on Fellow Opus 2; 93°C; target 28s');
    expect(describePlanned({ doseG: 15, outG: 250 })).toBe('15g → 250g (1:16.7); grind not set');
  });

  it('sends the planned settings with the context, as its own job', async () => {
    const { f, sent } = fake({
      doseG: 18, outG: 40, grind: 3.2, tempC: 93, timeS: 30, profile: null, technique: 'WDT well.', why: 'Grind a step finer: last time ran fast.',
      reasons: { dose: 'keep 18 g', out: null, grind: '0.2 finer than planned: last time at 3.4 ran fast and sour', temp: null, time: null, profile: null },
    });
    const r = await refineRecipe('sk-or-test', input([brew('old', { totalTimeS: 17, tasting: { stars: 2.5, bottleneck: 'too_sour', notes: [] } })]),
      { doseG: 18, outG: 40, grindSetting: 3.4, waterTempC: 93 }, [opus], f);
    const user = (sent[0].messages as { content: string }[])[1].content;
    expect(user).toContain('PLANNED: 18g → 40g (1:2.2); grind 3.4 on Fellow Opus 2; 93°C');
    expect(user).toContain('Change at most two things');
    expect(sent[0].reasoning).toEqual({ enabled: true, exclude: true });
    expect(r).toMatchObject({ grindSetting: 3.2, why: 'Grind a step finer: last time ran fast.', reasons: { dose: 'keep 18 g', grind: '0.2 finer than planned: last time at 3.4 ran fast and sour' } });
  });
});

describe('carrying dial-in advice into the next brew', () => {
  it('applies only settings that differ, and grind only on the same grinder', () => {
    const next = { doseG: 18, outG: 40, grindSetting: 3.2, waterTempC: 93 };
    expect(adviceToApply(next, { doseG: 18, outG: 36, grindSetting: 3.4, waterTempC: 93 }, true)).toEqual({ outG: 40, grindSetting: 3.2 });
    expect(adviceToApply(next, { doseG: 18, outG: 36, grindSetting: 3.4, waterTempC: 93 }, false)).toEqual({ outG: 40 });
    expect(adviceToApply(next, next, true)).toEqual({});
  });
});

describe('cleanSettings', () => {
  it('leaves cold brew without a temperature', () => {
    expect(cleanSettings({ doseG: 100, outG: 1000, tempC: 20 }, 'coldbrew')).toEqual({ doseG: 100, outG: 1000 });
  });
});
