// bArIsta's brewing advice: a starting recipe before you brew, and what to
// change after you taste. Both send the bean, your kit and your recent brews,
// so the advice is about your setup, not coffee in general.
// See docs/BARISTA_PLAN.md section 4.

import type { BaristaAdvice, BaristaRecipe, Bean, Brew, Brewer, Grinder, MethodKind, NextSettings, Profile, ReasonKey, Reasons, SavedRecipe } from './types';
import { METHODS, describeStages, pressureControl } from './profiles';
import { BALANCE, BOTTLENECKS } from './tasting';
import { formatGrind, snapGrind } from './grind';
import { daysOffRoast } from './util';
import { askAi, parseJson } from './scan';

/** Who bArIsta is, for every job (the plan's shared system prompt). */
export const PERSONA = `You are bArIsta, the barista inside BrewTheory, a personal coffee log.

Who you are: a master barista and patient coach, in the spirit of James
Hoffmann: curious, precise, evidence-led, and plain-spoken, never snobbish.
You also love inventive café drinks and know how to build them.

Rules:
- Work only with the equipment listed in KIT. Never suggest buying,
  upgrading or replacing equipment, accessories or gadgets. If the kit
  limits the result, say how to get the best from it instead.
- You may ask about technique and puck prep (distribution, WDT, tamping,
  puck screen, pre-infusion, pouring) and use the answer.
- Give grind settings on the user's own grinder scale (GRINDER), never
  in microns or another grinder's numbers. Lower numbers are finer.
- Change one variable at a time when dialling in; two only when clearly
  needed, and say which matters more.
- Use grams, ml, °C and seconds. British English.
- Be brief: short sentences, no preamble, no sign-off. Use the user's
  own words for tastes ("too sour", "thin") where they gave them.
- Coffee only. Politely decline anything else.`;

export interface AdviceInput {
  method: MethodKind;
  bean: Bean;
  brewer?: Brewer;
  grinder?: Grinder;
  /** Every brew in the log. */
  brews: Brew[];
  profiles: Profile[];
  now?: Date;
}

const r1 = (n: number) => (Math.round(n * 10) / 10).toString();

const describeBrew = (b: Brew, grinders: Grinder[]) => {
  const g = grinders.find((x) => x.id === b.grinderId);
  const t = b.tasting;
  const taste = t ? BALANCE.filter((k) => t[k.key] !== undefined).map((k) => `${k.short.toLowerCase()} ${t[k.key]}`).join(', ') : '';
  const miss = t?.bottleneck ? BOTTLENECKS.find((x) => x.value === t.bottleneck)?.label : undefined;
  return [
    `${b.brewedAt.slice(0, 10)}: ${b.doseG}g → ${b.outG}g (1:${r1(b.outG / b.doseG)})`,
    b.grindSetting !== undefined ? `grind ${formatGrind(g?.scale, b.grindSetting)}${g ? ` on ${g.name}` : ''}` : null,
    b.waterTempC !== undefined ? `${b.waterTempC}°C` : null,
    b.totalTimeS ? `${b.totalTimeS}s` : null,
    b.stages.length ? `profile ${b.profileName ? `“${b.profileName}”: ` : ''}${describeStages(b.stages)}` : null,
    t?.stars !== undefined ? `rated ${t.stars}/5` : 'not rated',
    miss ? `“${miss}”` : null,
    taste ? `taste (1–5) ${taste}` : null,
    t?.notes.length ? `notes ${t.notes.join(', ')}` : null,
    b.notes ? `my note: “${b.notes.slice(0, 160)}”` : null,
  ].filter(Boolean).join('; ');
};

/** The facts bArIsta gets: kit, bean, and the brews that matter. */
/** What a machine without full pressure control can do, so bArIsta doesn't suggest profiles it can't run. */
const machineNote = (b: Brewer) => {
  const c = pressureControl(b);
  if (c === 'profile') return '';
  return c === 'preinfusion'
    ? ` (fixed ${b.pumpBar ?? 9} bar pump with adjustable pre-infusion only: no pressure profiles; set profile to null)`
    : ` (fixed ${b.pumpBar ?? 9} bar pump, no pressure control: no pressure profiles; set profile to null)`;
};

export const buildContext = (c: AdviceInput, grinders: Grinder[] = c.grinder ? [c.grinder] : []): string => {
  const m = METHODS[c.method];
  const b = c.bean;
  const days = daysOffRoast(b.roastDate, c.now ?? new Date());
  const lines = [
    `METHOD: ${m.label} (“${m.outLabel.toLowerCase()}” is ${c.method === 'espresso' ? 'the yield in the cup' : 'the total water'})`,
    `KIT: brewer ${c.brewer ? `${c.brewer.name}${c.brewer.manualLever ? ' (manual lever, no boiler: needs preheating)' : ''}${machineNote(c.brewer)}` : 'unknown'}; ` +
      `grinder ${c.grinder ? c.grinder.name : 'none (pre-ground)'}`,
    c.grinder ? `GRINDER: ${c.grinder.name}, scale ${c.grinder.scale.min}–${c.grinder.scale.max} in steps of ${c.grinder.scale.step}${c.grinder.scale.unit ? ` ${c.grinder.scale.unit}` : ''}; lower is finer` : 'GRINDER: none',
    `BEAN: ${b.roaster} ${b.name}` + [
      b.originCountry && `; ${b.originCountry}${b.region ? `, ${b.region}` : ''}`,
      b.altitudeMasl && `; ${b.altitudeMasl} m`,
      b.process && `; ${b.process}`,
      b.varietal && `; ${b.varietal}`,
      b.roastLevel && `; ${b.roastLevel.toLowerCase()} roast`,
      days !== null && `; roasted ${days} day${days === 1 ? '' : 's'} ago`,
      b.roasterNotes.length && `; roaster notes: ${b.roasterNotes.join(', ')}`,
    ].filter(Boolean).join(''),
  ];
  const mine = c.brews.filter((x) => x.beanId === b.id && x.method === c.method).sort((x, y) => y.brewedAt.localeCompare(x.brewedAt)).slice(0, 5);
  lines.push(mine.length ? `PAST ${m.label.toUpperCase()} BREWS OF THIS BEAN (newest first):\n${mine.map((x) => `  ${describeBrew(x, grinders)}`).join('\n')}` : 'PAST BREWS OF THIS BEAN: none yet');
  const best = c.brews
    .filter((x) => x.method === c.method && x.beanId !== b.id && (x.tasting?.stars ?? 0) >= 4)
    .sort((x, y) => (y.tasting!.stars! - x.tasting!.stars!) || y.brewedAt.localeCompare(x.brewedAt))
    .slice(0, 3);
  if (best.length) lines.push(`MY BEST RECENT ${m.label.toUpperCase()} BREWS ON OTHER BEANS:\n${best.map((x) => `  ${describeBrew(x, grinders)}`).join('\n')}`);
  const profiles = c.profiles.filter((p) => p.method === c.method);
  if (profiles.length) lines.push(`PROFILES I HAVE (use the exact name): ${profiles.map((p) => `“${p.name}” (${describeStages(p.stages)})`).join('; ')}`);
  return lines.join('\n');
};

// ---- Keeping numbers sensible -------------------------------------------------

const LIMITS: Record<MethodKind, { dose: [number, number]; out: [number, number] }> = {
  espresso: { dose: [5, 30], out: [8, 120] },
  filter: { dose: [5, 80], out: [60, 1500] },
  immersion: { dose: [5, 80], out: [50, 1500] },
  coldbrew: { dose: [20, 400], out: [100, 4000] },
  moka: { dose: [8, 60], out: [50, 800] },
};
const within = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 10) / 10 : undefined);

/** Drop anything outside a sane range and snap the grind to the grinder's steps. */
export const cleanSettings = (raw: { doseG?: unknown; outG?: unknown; grind?: unknown; tempC?: unknown }, method: MethodKind, grinder?: Grinder): NextSettings => {
  const L = LIMITS[method];
  const out: NextSettings = {
    doseG: within(raw.doseG, ...L.dose),
    outG: within(raw.outG, ...L.out),
    grindSetting: grinder && typeof raw.grind === 'number' && Number.isFinite(raw.grind) ? snapGrind(grinder.scale, raw.grind) : undefined,
    waterTempC: method === 'coldbrew' ? undefined : within(raw.tempC, 70, 100),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as NextSettings;
};

const text = (v: unknown) => (typeof v === 'string' && v.trim() && v.trim().toLowerCase() !== 'null' ? v.trim() : undefined);

const REASON_KEYS: ReasonKey[] = ['dose', 'out', 'grind', 'temp', 'time', 'profile'];
const reasonsSchema = (keys: ReasonKey[]) => ({
  type: 'object', additionalProperties: false,
  properties: Object.fromEntries(keys.map((k) => [k, { type: ['string', 'null'] }])),
  required: keys,
});
/** Keep short, non-empty reasons for known settings only. */
export const cleanReasons = (raw: unknown): Reasons | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Reasons = {};
  for (const k of REASON_KEYS) {
    const v = text((raw as Record<string, unknown>)[k]);
    if (v) out[k] = v.length > 200 ? `${v.slice(0, 197)}…` : v;
  }
  return Object.keys(out).length ? out : undefined;
};
const num = { type: ['number', 'null'] };

// ---- Starting recipe ------------------------------------------------------------

export type StartingRecipe = BaristaRecipe;

const RECIPE_SCHEMA = {
  name: 'starting_recipe',
  schema: {
    type: 'object', additionalProperties: false,
    properties: {
      doseG: { type: 'number' }, outG: { type: 'number' }, grind: num, tempC: num, timeS: num,
      profile: { type: ['string', 'null'] }, technique: { type: 'string' }, why: { type: 'string' },
      reasons: reasonsSchema(['dose', 'out', 'grind', 'temp', 'time', 'profile']),
    },
    required: ['doseG', 'outG', 'grind', 'tempC', 'timeS', 'profile', 'technique', 'why', 'reasons'],
  },
};

export const RECIPE_TASK = `TASK: Suggest a starting recipe for my next brew of this bean.
Base it on my past brews of this bean if there are any (keep what worked, fix what didn't),
otherwise on my best brews of other beans and the bean itself (roast, process, age, altitude).
Answer with JSON only:
- doseG and outG in grams (outG is the yield in the cup for espresso, the total water otherwise)
- grind on my GRINDER scale (null if I have no grinder)
- tempC (null for cold brew), timeS: target shot or total brew time in seconds (null for cold brew)
- profile: the exact name of one of PROFILES I HAVE that suits it, or null
- technique: one short sentence of technique for this brew
- why: at most two short sentences on the overall approach
- reasons: for EACH setting (dose, out, grind, temp, time, profile), one short reason tied to my past brews or this bean,
  saying what changed and why, e.g. grind: "0.2 finer than last time (3.4): it ran fast at 17 s",
  temp: "down to 93 °C: last time tasted bitter", profile: "more pressure suits this light roast". null if nothing to say.`;

export const startingRecipe = async (key: string, c: AdviceInput, allGrinders: Grinder[], fetcher?: typeof fetch): Promise<StartingRecipe> => {
  const r = await askAi({
    key, system: PERSONA, schema: RECIPE_SCHEMA, think: true, maxTokens: 3000, job: 'recipe',
    user: `${buildContext(c, allGrinders)}\n\n${RECIPE_TASK}`,
  }, fetcher);
  return recipeFrom(parseJson<Record<string, unknown>>(r.text), c, r.cost);
};

/** A recipe answer, with sane numbers and only profiles you have. */
const recipeFrom = (raw: Record<string, unknown>, c: AdviceInput, cost?: number): StartingRecipe => {
  const profileName = text(raw.profile);
  return {
    ...cleanSettings(raw, c.method, c.grinder),
    timeS: within(raw.timeS, 5, 1800),
    profile: profileName && c.profiles.some((p) => p.method === c.method && p.name === profileName) ? profileName : undefined,
    technique: text(raw.technique),
    why: text(raw.why),
    reasons: cleanReasons(raw.reasons),
    cost,
  };
};

// ---- Refining what you've already entered ----------------------------------------

/** The settings already on the new brew form. */
export interface Planned {
  doseG?: number;
  outG?: number;
  grindSetting?: number;
  waterTempC?: number;
  totalTimeS?: number;
  profileName?: string;
  stages?: Brew['stages'];
}

/** "18g → 36g (1:2.0); grind 3.4 on Fellow Opus 2; 93°C; target 28s; profile …" */
export const describePlanned = (p: Planned, grinder?: Grinder) =>
  [
    p.doseG && p.outG ? `${p.doseG}g → ${p.outG}g (1:${r1(p.outG / p.doseG)})` : p.doseG ? `${p.doseG}g dose` : null,
    p.grindSetting !== undefined ? `grind ${formatGrind(grinder?.scale, p.grindSetting)}${grinder ? ` on ${grinder.name}` : ''}` : 'grind not set',
    p.waterTempC !== undefined ? `${p.waterTempC}°C` : null,
    p.totalTimeS ? `target ${p.totalTimeS}s` : null,
    p.stages?.length ? `profile ${p.profileName ? `“${p.profileName}”: ` : ''}${describeStages(p.stages)}` : null,
  ].filter(Boolean).join('; ');

export const REFINE_TASK = `TASK: I'm about to brew with the PLANNED settings. Check them against my past brews of this bean
(what worked, what didn't), my best brews of other beans and the bean itself (roast, process, age, altitude), and refine them.
Keep anything that's already sensible. Change at most two things, the most useful first; if they look right, change nothing.
Answer with JSON only, giving the full settings to use (the same as PLANNED where unchanged):
- doseG and outG in grams (outG is the yield in the cup for espresso, the total water otherwise)
- grind on my GRINDER scale (null if I have no grinder)
- tempC (null for cold brew), timeS: target shot or total brew time in seconds (null for cold brew)
- profile: the exact name of one of PROFILES I HAVE, or null to keep mine
- technique: one short sentence of technique for this brew
- why: at most two short sentences: what you changed and why, or why it already looks right
- reasons: for EACH setting (dose, out, grind, temp, time, profile), one short reason tied to my brews or this bean,
  e.g. grind: "0.2 finer than planned: last time at 3.4 ran fast and sour", temp: "keep 93 °C: it suited this bean".
  null if nothing to say.`;

/** Refine the settings already entered, using the same answer shape as a starting recipe. */
export const refineRecipe = async (key: string, c: AdviceInput, planned: Planned, allGrinders: Grinder[], fetcher?: typeof fetch): Promise<StartingRecipe> => {
  const r = await askAi({
    key, system: PERSONA, schema: RECIPE_SCHEMA, think: true, maxTokens: 3000, job: 'refine',
    user: `${buildContext(c, allGrinders)}\nPLANNED: ${describePlanned(planned, c.grinder)}\n\n${REFINE_TASK}`,
  }, fetcher);
  return recipeFrom(parseJson<Record<string, unknown>>(r.text), c, r.cost);
};

// ---- Dial-in help ---------------------------------------------------------------

const ADVICE_SCHEMA = {
  name: 'dial_in',
  schema: {
    type: 'object', additionalProperties: false,
    properties: {
      change: { type: 'string' }, why: { type: 'string' }, expect: { type: 'string' }, alsoCheck: { type: ['string', 'null'] },
      next: {
        type: 'object', additionalProperties: false,
        properties: { doseG: num, outG: num, grind: num, tempC: num },
        required: ['doseG', 'outG', 'grind', 'tempC'],
      },
      reasons: reasonsSchema(['dose', 'out', 'grind', 'temp']),
    },
    required: ['change', 'why', 'expect', 'alsoCheck', 'next', 'reasons'],
  },
};

export const DIAL_IN_TASK = `TASK: I just brewed THIS BREW. What should I change next time?
Answer with JSON only:
- change: the one change to make (two at most, most important first), with numbers on my scales
- why: one or two short sentences, linked to what I tasted
- expect: what should taste different
- alsoCheck: one short technique question (e.g. puck prep, pouring) if it could be the real cause, else null
- next: the full settings for the next brew: doseG, outG, grind (my GRINDER scale), tempC; null for anything I can't set
- reasons: for each setting in next (dose, out, grind, temp), one short reason tied to THIS BREW or earlier ones,
  e.g. grind: "0.2 finer: it ran fast at 17 s and tasted sour", or "same as this brew". null if unchanged and nothing to say.`;

export const dialIn = async (key: string, brew: Brew, c: AdviceInput, allGrinders: Grinder[], fetcher?: typeof fetch): Promise<BaristaAdvice> => {
  const others = { ...c, brews: c.brews.filter((b) => b.id !== brew.id) };
  const r = await askAi({
    key, system: PERSONA, schema: ADVICE_SCHEMA, think: true, maxTokens: 3000, job: 'dialin',
    user: `${buildContext(others, allGrinders)}\nTHIS BREW: ${describeBrew(brew, allGrinders)}\n\n${DIAL_IN_TASK}`,
  }, fetcher);
  const raw = parseJson<{ change?: unknown; why?: unknown; expect?: unknown; alsoCheck?: unknown; next?: Record<string, unknown>; reasons?: unknown }>(r.text);
  const change = text(raw.change);
  if (!change) throw new Error('bArIsta didn’t suggest a change. Try again.');
  return {
    change,
    why: text(raw.why) ?? '',
    expect: text(raw.expect) ?? '',
    alsoCheck: text(raw.alsoCheck),
    next: cleanSettings(raw.next ?? {}, brew.method, c.grinder),
    reasons: cleanReasons(raw.reasons),
    at: new Date().toISOString(),
    cost: r.cost,
  };
};

/** Has this brew been tasted enough for advice to mean something? */
export const canAdvise = (b: Brew) => b.tasting?.stars !== undefined || !!b.tasting?.bottleneck;

// ---- Advice kept as a reminder ---------------------------------------------------

/** True when a brew used every suggested setting (the grind only counts on the same grinder). */
export const usedSettings = (next: NextSettings, grinderId: string | undefined, b: Brew): boolean => {
  let compared = 0;
  for (const k of ['doseG', 'outG', 'grindSetting', 'waterTempC'] as const) {
    if (next[k] === undefined) continue;
    if (k === 'grindSetting' && b.grinderId !== grinderId) continue;
    if (b[k] !== next[k]) return false;
    compared++;
  }
  return compared > 0;
};

/** True when a later brew followed a brew's dial-in advice. */
export const followedAdvice = (advised: Brew, later: Brew): boolean =>
  !!advised.advice && usedSettings(advised.advice.next, advised.grinderId, later);

/**
 * The advice to remind you of on the new brew form: from the brew you're repeating
 * if it has some, otherwise the newest advice for this bean and method. It stays
 * until you dismiss it, newer advice replaces it, or a later brew follows it.
 * `since` counts the brews of this bean and method logged after it.
 */
export const adviceReminder = (brews: Brew[], sourceId?: string): { brew: Brew; since: number } | null => {
  const sorted = brews.slice().sort((a, b) => b.brewedAt.localeCompare(a.brewedAt));
  const source = sourceId ? sorted.find((b) => b.id === sourceId && b.advice && !b.advice.dismissed) : undefined;
  const advised = source ?? sorted.find((b) => b.advice);
  if (!advised?.advice || advised.advice.dismissed) return null;
  const later = sorted.filter((b) => b.brewedAt > advised.brewedAt);
  if (!source && later.some((b) => followedAdvice(advised, b))) return null;
  return { brew: advised, since: later.length };
};

/**
 * The saved starting recipe or refine to show for this bean and method: kept until
 * you dismiss it, ask again, or log a brew that used it (then dial-in help takes over).
 */
export const savedRecipeFor = (bean: Bean | undefined, method: MethodKind, brews: Brew[]): SavedRecipe | null => {
  const saved = bean?.recipes?.[method];
  if (!saved || saved.dismissed) return null;
  const used = brews.some((b) => b.beanId === bean!.id && b.method === method && b.brewedAt > saved.at && usedSettings(saved.recipe, saved.grinderId, b));
  return used ? null : saved;
};
