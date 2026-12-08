// bArIsta's offline brew tips: small rule-based nudges shown on the new brew
// form. No AI and no network. See docs/BARISTA_PLAN.md section 6.
//
// pickTip() is pure: give it what is in the log, the tip history and a clock,
// and it returns at most one tip. The caller stores the history.

import type { Bean, Brew, Brewer, CafeTasting, Grinder, MethodKind } from './types';
import { METHODS } from './profiles';
import { formatGrind } from './grind';
import { daysOffRoast } from './util';
import { COFFEE_COUNTRIES, findCountries } from './origins';
import { COUNTRY_FACTS, COUNTRY_STYLE, beanFacts, generalFacts } from './facts';
import { countryBadgeName } from './badges';

export interface TipContext {
  now: Date;
  method: MethodKind;
  bean: Bean;
  brewer?: Brewer;
  grinder?: Grinder;
  beans: Bean[];
  /** Every brew in the log (not including the one being made). */
  brews: Brew[];
  brewers: Brewer[];
  grinders: Grinder[];
  out: CafeTasting[];
}

/** What has been shown or dismissed, kept on the device. */
export interface TipHistory {
  enabled: boolean;
  /** Tip key → when it was last shown. */
  shown: Record<string, string>;
  /** Tip key → when it was dismissed. */
  dismissed: Record<string, string>;
  /** Brew count when the last non-urgent tip was shown. */
  lastNormalAt?: number;
  /** Brew count when the last general fact was shown. */
  lastFactAt?: number;
  /** The tip for the brew about to be made, so reopening the form shows the same one. */
  current?: { count: number; for: string; tip: Tip | null };
}

export const emptyHistory = (): TipHistory => ({ enabled: true, shown: {}, dismissed: {} });

export interface Tip {
  /** Rule id, e.g. "A1" or "fact". */
  id: string;
  /** What the history is stored under, e.g. "A1:bean-id". */
  key: string;
  text: string;
  urgent: boolean;
  /** "fact" for Did you know? lines. */
  kind: 'tip' | 'fact';
  /** Shown once per key, never again. */
  once: boolean;
}

/** Shared working-out for the rules, built once per pick. */
interface Facts extends TipContext {
  days: number | null;
  light: boolean;
  dark: boolean;
  /** This bean's brews, newest first. */
  beanBrews: Brew[];
  /** This bean's brews with this method, newest first. */
  beanBrewsM: Brew[];
  prev?: Brew;
  /** Usual dose for this bean and method. */
  dose: number;
  methodLabel: string;
  shelf: Bean[];
  bags: Bean[];
}

interface Rule {
  id: string;
  /** A and B tips act on the brew in hand, so they skip the every-third-brew limit. */
  urgent?: boolean;
  /** Days before the same tip can show again (default 14). */
  rest?: number;
  /** Show once per key, then never again. */
  once?: boolean;
  /** Extra key so a tip can show once per bean, per brew, per grinder… */
  scope?: (f: Facts) => string;
  methods?: MethodKind[];
  check: (f: Facts) => string | null;
}

const DAY = 86_400_000;
const r1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
const ratio = (b: Pick<Brew, 'doseG' | 'outG'>) => b.outG / b.doseG;
const grindOf = (b: Brew, grinders: Grinder[]) =>
  b.grindSetting === undefined ? undefined : formatGrind(grinders.find((g) => g.id === b.grinderId)?.scale, b.grindSetting);
const stars = (n: number) => `${n % 1 ? n.toFixed(1) : n} bean${n === 1 ? '' : 's'}`;
const hasStage = (b: Brew, type: string) => b.stages.some((s) => s.type === type);
const isWashed = (p?: string) => !!p && /wash/i.test(p);
const isHoney = (p?: string) => !!p && /honey/i.test(p);
const perBean = (f: Facts) => f.bean.id;
const perPrev = (f: Facts) => f.prev?.id ?? 'none';

/** Manual levers with no boiler, by name, for brewers saved before the tick box existed. */
export const looksLikeLever = (name: string) => /\b(flair|robot|cafelat|lever|rok|picopresso|9barista)\b/i.test(name);
const isLever = (b?: Brewer) => !!b && (b.manualLever ?? looksLikeLever(b.name));

/** The previous brew of this bean with this method, if any. */
const lastM = (f: Facts) => f.beanBrewsM[0];

export const RULES: Rule[] = [
  // ---- A. Freshness and stock ------------------------------------------------
  { id: 'A1', urgent: true, once: true, scope: perBean,
    check: (f) => (f.beanBrews.length === 0 ? `New bag of ${f.bean.name}! Smell it before you grind; that aroma fades within minutes once it’s ground.` : null) },
  { id: 'A2', urgent: true, once: true, scope: perBean, methods: ['espresso'],
    check: (f) => (f.days !== null && f.days < 5 ? `${f.bean.name} was roasted ${f.days} day${f.days === 1 ? '' : 's'} ago. Espresso is often gassy this early. A few more days’ rest may help, or brew it as filter for now.` : null) },
  { id: 'A3', urgent: true, once: true, scope: perBean, methods: ['filter'],
    check: (f) => (f.days !== null && f.days < 4 ? 'Very fresh beans bloom hard. Give the bloom an extra 15 seconds.' : null) },
  { id: 'A4', urgent: true, once: true, scope: perBean, methods: ['espresso'],
    check: (f) => (f.light && f.days !== null && f.days >= 5 && f.days <= 10 ? 'Light roasts often keep improving for espresso up to 2–4 weeks off roast. Watch how this one changes.' : null) },
  { id: 'A5', urgent: true, once: true, scope: perBean,
    check: (f) => (f.days !== null && f.days >= 10 && f.days <= 14 ? `Day ${f.days} off roast: plenty of coffees taste their best around now.` : null) },
  { id: 'A6', urgent: true, once: true, scope: perBean,
    check: (f) => (f.days !== null && f.days > 35 && f.days <= 56 ? `${f.bean.name} is ${Math.floor(f.days / 7)} weeks off roast and losing its sparkle. Milk drinks or cold brew will flatter it.` : null) },
  { id: 'A7', urgent: true, once: true, scope: perBean,
    check: (f) => (f.days !== null && f.days > 56 ? 'Over two months off roast. A step finer and a little hotter can coax out what flavour is left.' : null) },
  { id: 'A8', rest: 30,
    check: (f) => (f.beanBrews.length === 1 ? `Keep ${f.bean.name} airtight, dark and cool. Not the fridge, where it picks up moisture and smells.` : null) },
  { id: 'A9', rest: 60,
    check: (f) => (f.shelf.length >= 3 ? `${f.shelf.length} bags open? Freeze some in airtight single doses and grind straight from frozen.` : null) },
  { id: 'A10', urgent: true, once: true, scope: perBean,
    check: (f) => {
      const left = f.bean.remainingWeightG;
      const next = f.beans.find((b) => b.wishlist);
      // Fewer than three doses left, but more than this brew's.
      if (!next || left <= f.dose * 1.1 || left >= 3 * f.dose) return null;
      const n = Math.max(1, Math.floor(left / f.dose));
      return `About ${n} dose${n === 1 ? '' : 's'} of ${f.bean.name} left. ${next.roaster} ${next.name} is on your To buy list.`;
    } },
  { id: 'A11', urgent: true, once: true, scope: perBean,
    check: (f) => {
      const left = f.bean.remainingWeightG;
      if (f.beans.some((b) => b.wishlist) || left <= f.dose * 1.1 || left >= 3 * f.dose) return null;
      const n = Math.max(1, Math.floor(left / f.dose));
      return `About ${n} dose${n === 1 ? '' : 's'} of ${f.bean.name} left. Time to think about the next bag.`;
    } },
  { id: 'A12', urgent: true, once: true, scope: perBean,
    check: (f) => (f.bean.remainingWeightG > 0 && f.bean.remainingWeightG <= f.dose * 1.1 && f.beanBrews.length > 0
      ? `This should about finish ${f.bean.name}. Add a line about it on the bean page afterwards, while you remember it.` : null) },

  // ---- B. Last time on this bean ---------------------------------------------
  { id: 'B1', urgent: true, once: true, scope: perPrev,
    check: (f) => (lastM(f)?.tasting?.bottleneck === 'too_sour' ? `Last ${f.bean.name} brew was too sour. Try a step finer, or 1–2 °C hotter.` : null) },
  { id: 'B2', urgent: true, once: true, scope: perPrev,
    check: (f) => (lastM(f)?.tasting?.bottleneck === 'too_bitter' ? 'Last time was too bitter or dry. Try a step coarser, or a touch cooler.' : null) },
  { id: 'B3', urgent: true, once: true, scope: perPrev,
    check: (f) => (lastM(f)?.tasting?.bottleneck === 'too_weak' ? 'Last time felt thin. Add 0.5–1 g of coffee, or shorten the ratio a little.' : null) },
  { id: 'B4', urgent: true, once: true, scope: perPrev,
    check: (f) => (lastM(f)?.tasting?.bottleneck === 'too_heavy' ? 'Last time was heavy. Lengthen the ratio a little, or go a step coarser.' : null) },
  { id: 'B5', urgent: true, once: true, scope: perPrev,
    check: (f) => {
      const p = lastM(f);
      if (!p || p.tasting?.bottleneck !== 'spot_on' || (p.tasting.stars ?? 0) < 4) return null;
      const g = grindOf(p, f.grinders);
      return `Last ${f.bean.name} brew was spot on (${stars(p.tasting.stars!)})${g ? ` at ${g}` : ''}. Same again?`;
    } },
  { id: 'B6', urgent: true, once: true, scope: perPrev,
    check: (f) => {
      const s = f.beanBrews.slice(0, 3).map((b) => b.tasting?.stars);
      if (s.length < 3 || s.some((x) => x === undefined) || !(s[0]! < s[1]! && s[1]! < s[2]!) || (f.days ?? 0) <= 21) return null;
      return `${f.bean.name} has dipped two brews running. Beans change as they age; a step finer often helps older coffee.`;
    } },
  { id: 'B7', urgent: true, once: true, scope: perPrev,
    check: (f) => {
      const [a, b] = f.beanBrewsM;
      if (!a || !b || a.tasting?.stars === undefined || b.tasting?.stars === undefined || a.tasting.stars >= b.tasting.stars) return null;
      const changed = [a.grindSetting !== b.grindSetting, a.doseG !== b.doseG, a.outG !== b.outG, a.waterTempC !== b.waterTempC, a.profileName !== b.profileName].filter(Boolean).length;
      return changed >= 3 ? 'Change one thing at a time, so you know what made the difference.' : null;
    } },
  { id: 'B8', urgent: true, once: true, scope: perBean,
    check: (f) => {
      // Second brew of a bag: the first is the new-bag greeting's.
      if (f.beanBrews.length !== 1 || (f.beanBrews[0].tasting?.stars ?? 0) >= 4) return null;
      const best = f.brews.filter((b) => b.method === f.method && b.beanId !== f.bean.id && (b.tasting?.stars ?? 0) >= 4)
        .sort((a, b) => b.tasting!.stars! - a.tasting!.stars! || b.brewedAt.localeCompare(a.brewedAt))[0];
      if (!best) return null;
      return `Your best ${f.methodLabel.toLowerCase()} so far was ${stars(best.tasting!.stars!)} at 1:${r1(ratio(best))}${best.waterTempC ? `, ${best.waterTempC} °C` : ''}. A good starting point for ${f.bean.name}.`;
    } },

  // ---- C. Espresso and puck prep ---------------------------------------------
  { id: 'C1', methods: ['espresso'], rest: 7, check: () => 'Don’t forget to WDT: break up clumps so water flows evenly.' },
  { id: 'C2', methods: ['espresso'], once: true, scope: perPrev,
    check: (f) => { const p = lastM(f); return p?.tasting?.bottleneck === 'too_sour' && p.totalTimeS !== undefined && p.totalTimeS < 20 ? 'Sour shots often come from channelling. Even distribution and a level tamp first, then the grind.' : null; } },
  { id: 'C3', methods: ['espresso'], rest: 28, check: () => 'Tamp level, not hard. Firm and even beats extra force.' },
  { id: 'C4', methods: ['espresso'], rest: 28, check: () => 'Wipe the basket dry before dosing; water left in it can start a channel.' },
  { id: 'C5', methods: ['espresso'], rest: 21,
    check: (f) => (f.brewer && isLever(f.brewer) ? `Preheat the chamber and cup. A manual lever like the ${f.brewer.name} loses heat fast, and a cold start tastes sour.` : null) },
  { id: 'C6', methods: ['espresso'], rest: 42, check: () => 'A single spritz of water on the beans before grinding cuts static and clumps.' },
  { id: 'C7', methods: ['espresso'], rest: 28, check: () => 'Watch the first drops: slow, dark and even is good; early pale spurts mean a channel.' },
  { id: 'C8', methods: ['espresso'], once: true, scope: perPrev,
    check: (f) => { const p = lastM(f); return p && ratio(p) < 1.5 ? `Last time was 1:${r1(ratio(p))}, ristretto territory: sweeter and heavier. 1:2 gives more clarity.` : null; } },
  { id: 'C9', methods: ['espresso'], once: true, scope: perPrev,
    check: (f) => { const p = lastM(f); return p && !f.light && ratio(p) > 2.8 ? `Last time was 1:${r1(ratio(p))}, long for espresso: lovely for light roasts, but less body.` : null; } },
  { id: 'C10', methods: ['espresso'], once: true, scope: perPrev,
    check: (f) => { const p = lastM(f); return p && f.light && ratio(p) <= 2.2 && (p.tasting?.stars ?? 0) < 4 ? 'Light roast on espresso? A longer ratio (1:2.5–1:3) and a hotter brew usually help.' : null; } },
  { id: 'C11', methods: ['espresso'], once: true, scope: perPrev,
    check: (f) => { const p = lastM(f); return p && f.dark && (p.waterTempC ?? 0) > 92 ? 'Dark roasts extract easily. Try 88–90 °C to soften the bitterness.' : null; } },
  { id: 'C12', methods: ['espresso'], rest: 30,
    check: (f) => { const p = lastM(f); return p && f.light && !hasStage(p, 'preinfusion') ? 'Light roasts like a gentle start: 5–10 seconds of low-pressure pre-infusion.' : null; } },
  { id: 'C13', methods: ['espresso'], once: true, scope: perPrev,
    check: (f) => {
      const t = lastM(f)?.totalTimeS;
      return t !== undefined && (t < 20 || t > 40) ? `Last shot ran ${t} s, outside the usual 25–35 s. If it tasted good, trust your tongue. If not, move the grind first.` : null;
    } },
  { id: 'C14', methods: ['espresso'], rest: 60,
    check: (f) => (f.light ? 'Fancy a change? A “turbo shot”: coarser, 1:3 in about 15 seconds. Bright and clean.' : null) },

  // ---- D. Filter, immersion and cold brew ------------------------------------
  { id: 'D1', methods: ['filter'], rest: 28, check: () => 'Rinse the paper filter with hot water first: it removes papery taste and warms the brewer.' },
  { id: 'D2', methods: ['filter'], rest: 30,
    check: (f) => { const p = lastM(f); return p && !hasStage(p, 'bloom') ? 'Bloom with about twice the coffee’s weight in water, and wait 30–45 seconds for the gas to escape.' : null; } },
  { id: 'D3', methods: ['filter'], once: true, scope: perPrev,
    check: (f) => { const p = lastM(f); return p && (ratio(p) < 14 || ratio(p) > 18) ? `The classic filter starting point is about 1:16–1:17. Last time you were at 1:${r1(ratio(p))}.` : null; } },
  { id: 'D4', methods: ['filter'], once: true, scope: perPrev,
    check: (f) => { const p = lastM(f); return p && f.light && p.waterTempC !== undefined && p.waterTempC < 92 ? 'Light roasts on filter usually like water just off the boil, 94–100 °C.' : null; } },
  { id: 'D5', methods: ['filter'], rest: 21, check: () => 'A gentle swirl after the last pour flattens the bed for a more even drawdown.' },
  { id: 'D6', methods: ['filter'], once: true, scope: perPrev,
    check: (f) => { const p = lastM(f); return p?.totalTimeS !== undefined && p.totalTimeS > 300 ? 'A drawdown over 5 minutes often tastes dry. Try a step coarser.' : null; } },
  { id: 'D7', methods: ['filter'], rest: 30,
    check: (f) => (/chemex/i.test(f.brewer?.name ?? '') ? 'Thick filters like a Chemex’s run slower: grind a little coarser than for a V60.' : null) },
  { id: 'D8', methods: ['immersion'], rest: 30,
    check: (f) => (/press|cafeti/i.test(f.brewer?.name ?? '') && !/aero/i.test(f.brewer?.name ?? '')
      ? 'French press: after 4 minutes break the crust, skim the foam, then wait 5 more minutes and pour gently. A cleaner cup, no plunging needed.' : null) },
  { id: 'D9', methods: ['immersion'], rest: 30,
    check: (f) => (/aero\s*press/i.test(f.brewer?.name ?? '') ? 'AeroPress: a gentle swirl before pressing, and stop when you hear the hiss.' : null) },
  { id: 'D10', methods: ['coldbrew'], rest: 60,
    check: (f) => { const p = lastM(f); return !p || ratio(p) < 5 || ratio(p) > 12 ? 'Cold brew concentrate: about 1:8, coarse, 12–18 hours in the fridge, then dilute about 1:1.' : null; } },
  { id: 'D11', methods: ['filter'], rest: 30,
    check: (f) => { const m = f.now.getMonth(); return m >= 4 && m <= 8 ? 'Iced filter? Brew hot straight onto ice, swapping about 40% of the water for ice. Crisper than cold brew.' : null; } },

  // ---- E. Tasting ------------------------------------------------------------
  { id: 'E1', rest: 28, check: () => 'Taste again as it cools: acidity and sweetness show up more below about 60 °C.' },
  { id: 'E2', rest: 21, scope: perBean,
    check: (f) => {
      const last3 = f.beanBrews.slice(0, 3);
      if (!f.bean.roasterNotes.length || last3.length < 3 || last3.some((b) => b.tasting?.notes.length)) return null;
      return `The bag says ${f.bean.roasterNotes.slice(0, 3).join(', ').toLowerCase()}. Can you find any? Tap them under “Did you taste” as you sip.`;
    } },
  { id: 'E3', rest: 42, check: () => 'Smell the dry grounds, then the wet coffee. Most of what we call flavour is aroma.' },
  { id: 'E4', rest: 42, check: () => 'Slurp it! Spraying coffee across your tongue, as cuppers do, helps pick out flavours.' },
  { id: 'E5', rest: 30,
    check: (f) => {
      const ratedBrews = f.brews.filter((b) => b.tasting?.stars !== undefined).sort((a, b) => b.brewedAt.localeCompare(a.brewedAt)).slice(0, 10);
      const anyProfile = ratedBrews.some((b) => ['aroma', 'acidity', 'sweetness', 'body', 'bitterness'].some((k) => b.tasting?.[k as 'aroma'] !== undefined));
      return ratedBrews.length >= 10 && !anyProfile ? 'Try the five taste questions on this one. They draw your cup’s shape.' : null;
    } },
  { id: 'E6', rest: 28,
    check: (f) => (lastM(f)?.drink?.ingredients.some((i) => /milk|oat|soy|almond/i.test(i.item)) ? 'Steam milk to about 55–65 °C. Any hotter and it starts to lose its sweetness.' : null) },
  { id: 'E7', rest: 60,
    check: (f) => {
      const other = f.brewers.find((b) => b.isActive && b.method !== f.method);
      return other && f.beanBrews.length >= 3
        ? `Try ${f.bean.name} two ways: ${f.methodLabel.toLowerCase()} now, then through the ${other.name}, and compare what comes through.` : null;
    } },

  // ---- F. Explore ------------------------------------------------------------
  { id: 'F1', rest: 60,
    check: (f) => (f.bags.length >= 3 && f.bags.every((b) => isWashed(b.process)) ? 'Every bag so far has been washed. Have you tried a natural? Expect more fruit and body.' : null) },
  { id: 'F2', rest: 60,
    check: (f) => (f.bags.length >= 5 && !f.bags.some((b) => isHoney(b.process)) ? 'No honey process yet: often sweet and round, somewhere between washed and natural.' : null) },
  { id: 'F3', rest: 21,
    check: (f) => {
      if (f.brews.length < 10) return null;
      const tried = new Set([...f.bags.flatMap((b) => findCountries(b.originCountry).map((c) => c.name)), ...f.out.flatMap((t) => findCountries(t.bean?.originCountry).map((c) => c.name))]);
      const options = Object.keys(COUNTRY_STYLE).filter((c) => !tried.has(c));
      if (!options.length) return null;
      const c = options[f.brews.length % options.length];
      return `Nothing from ${c} on your map yet: ${COUNTRY_STYLE[c]}.`;
    } },
  { id: 'F4', once: true, scope: perBean,
    check: (f) => (f.bean.altitudeMasl && f.bean.altitudeMasl > 1800
      ? `${f.bean.name} grew at ${f.bean.altitudeMasl.toLocaleString('en-GB')} m. High-grown beans are denser and often like a finer grind and hotter water.` : null) },
  { id: 'F5', once: true, scope: (f) => f.bean.roaster.toLowerCase(),
    check: (f) => {
      const last5 = [...f.bags].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
      return last5.length === 5 && last5.every((b) => b.roaster.trim().toLowerCase() === last5[0].roaster.trim().toLowerCase())
        ? `Five bags in a row from ${last5[0].roaster}. Another roaster could make a fun comparison.` : null;
    } },
  { id: 'F6', rest: 60,
    check: (f) => {
      if (f.brews.length < 20 || f.brews.some((b) => b.method !== f.method)) return null;
      const other = f.brewers.find((b) => b.isActive && b.method !== f.method);
      return other ? `You’ve only brewed ${f.methodLabel.toLowerCase()} so far. ${f.bean.name} could be lovely through the ${other.name} too.` : null;
    } },

  { id: 'F7', rest: 14, scope: (f) => findCountries(f.bean.originCountry)[0]?.iso ?? 'none',
    check: (f) => {
      // For a blend, the first country named.
      const country = findCountries(f.bean.originCountry)[0];
      if (!country) return null;
      const byId = new Map(f.beans.map((b) => [b.id, b]));
      const has = (o?: string) => findCountries(o).some((c) => c.iso === country.iso);
      const before = f.brews.filter((b) => has(byId.get(b.beanId)?.originCountry)).length
        + f.out.filter((t) => has((t.beanId ? byId.get(t.beanId)?.originCountry : undefined) ?? t.bean?.originCountry)).length;
      if (before === 0) return null;
      const next = before < 5 ? 5 : Math.floor(before / 5) * 5 + 5;
      const after = next - (before + 1);
      const badge = countryBadgeName(country);
      if (after === 0) return `This ${country.name} cup takes your “${badge}” badge to level ×${next}.`;
      if (after <= 2) return `${after === 1 ? 'One more' : 'Two more'} ${country.name} cup${after === 1 ? '' : 's'} after this one for the next level of “${badge}”.`;
      return null;
    } },

  // ---- H. Care ---------------------------------------------------------------
  { id: 'H1', once: true, scope: (f) => `${f.grinder?.id}:${Math.floor(f.brews.filter((b) => b.grinderId === f.grinder?.id).length / 100)}`,
    check: (f) => (f.grinder && f.brews.filter((b) => b.grinderId === f.grinder!.id).length >= 100
      ? `Over ${Math.floor(f.brews.filter((b) => b.grinderId === f.grinder!.id).length / 100) * 100} brews on the ${f.grinder.name}. Time for a clean: old oils go stale and taint fresh beans.` : null) },
  { id: 'H2', methods: ['espresso'], once: true, scope: (f) => String(Math.floor(f.brews.filter((b) => b.method === 'espresso').length / 150)),
    check: (f) => (f.brews.filter((b) => b.method === 'espresso').length >= 150 ? 'Give your espresso kit a proper clean. Old coffee oils turn bitter.' : null) },
  { id: 'H3', once: true,
    check: (f) => (f.brews.length >= 30 ? 'Coffee is about 98% water. If your tap water is hard, compare a brew with bottled or filtered water.' : null) },
];

/** "Last time on this bean" first: it's the most useful thing to say before brewing. */
const GROUP_ORDER = ['B', 'A', 'C', 'D', 'E', 'F', 'H'];

const build = (c: TipContext): Facts => {
  const beanBrews = c.brews.filter((b) => b.beanId === c.bean.id).sort((a, b) => b.brewedAt.localeCompare(a.brewedAt));
  const beanBrewsM = beanBrews.filter((b) => b.method === c.method);
  const level = (c.bean.roastLevel ?? '').toLowerCase();
  const usual = beanBrewsM[0]?.doseG ?? c.brews.filter((b) => b.method === c.method).sort((a, b) => b.brewedAt.localeCompare(a.brewedAt))[0]?.doseG;
  return {
    ...c,
    days: daysOffRoast(c.bean.roastDate, c.now),
    light: level === 'light' || level === 'medium-light',
    dark: level === 'dark' || level === 'medium-dark',
    beanBrews,
    beanBrewsM,
    prev: beanBrewsM[0],
    dose: usual ?? METHODS[c.method].defaults.doseG ?? 18,
    methodLabel: METHODS[c.method].label,
    shelf: c.beans.filter((b) => b.isActive && !b.wishlist && b.remainingWeightG > 0),
    bags: c.beans.filter((b) => !b.wishlist),
  };
};

const keyOf = (rule: Rule, f: Facts) => (rule.scope ? `${rule.id}:${rule.scope(f)}` : rule.id);

const resting = (h: TipHistory, key: string, now: Date, restDays: number, once: boolean) => {
  if (once && h.shown[key]) return true;
  const last = h.shown[key] ? new Date(h.shown[key]).getTime() : 0;
  if (last && now.getTime() - last < restDays * DAY) return true;
  const gone = h.dismissed[key] ? new Date(h.dismissed[key]).getTime() : 0;
  return !!gone && now.getTime() - gone < 30 * DAY;
};

/** Brews between non-urgent tips, and between general facts. */
export const NORMAL_GAP = 3;
export const FACT_GAP = 10;

/**
 * The one tip to show for this brew, or null. Urgent tips (freshness and last
 * time's result) win whenever they apply; anything else waits until a few
 * brews have passed since the last one. `rand` is for tests.
 */
/** Every rule-based tip that applies right now and isn't resting, in group order. */
export const applicableTips = (c: TipContext, h: TipHistory, opts: { urgentOnly?: boolean } = {}): Tip[] => {
  const f = build(c);
  const hits: Tip[] = [];
  for (const g of GROUP_ORDER) {
    for (const rule of RULES) {
      if (rule.id[0] !== g) continue;
      if (opts.urgentOnly && !rule.urgent) continue;
      if (rule.methods && !rule.methods.includes(c.method)) continue;
      const key = keyOf(rule, f);
      if (resting(h, key, c.now, rule.rest ?? 14, !!rule.once)) continue;
      const text = rule.check(f);
      if (text) hits.push({ id: rule.id, key, text, urgent: !!rule.urgent, kind: 'tip', once: !!rule.once });
    }
  }
  return hits;
};

export const pickTip = (c: TipContext, h: TipHistory, rand: () => number = Math.random): Tip | null => {
  if (!h.enabled) return null;
  const count = c.brews.length;
  const normalOk = h.lastNormalAt === undefined || count - h.lastNormalAt >= NORMAL_GAP;
  const choose = <T,>(list: T[]) => list[Math.floor(rand() * list.length) % list.length];

  // The first group with anything to say wins; pick at random within it.
  const hits = applicableTips(c, h, { urgentOnly: !normalOk });
  if (hits.length) {
    const top = hits[0].id[0];
    return choose(hits.filter((t) => t.id[0] === top));
  }
  if (!normalOk) return null;

  // Did you know? A fact about this bean (its countries, region, process,
  // varietal or altitude), never-shown first, then least recently shown…
  const about = beanFacts(c.bean)
    .filter((x) => !resting(h, x.key, c.now, 60, false))
    .sort((a, b) => (h.shown[a.key] ?? '').localeCompare(h.shown[b.key] ?? ''));
  if (about.length) {
    const fresh = about.filter((x) => !h.shown[x.key]);
    const x = fresh.length ? choose(fresh) : about[0];
    return { id: 'I', key: x.key, text: `Did you know? ${x.text}`, urgent: false, kind: 'fact', once: false };
  }
  // …or now and then a general one.
  if (h.lastFactAt === undefined || count - h.lastFactAt >= FACT_GAP) {
    const general = generalFacts().filter((x) => !resting(h, x.key, c.now, 180, false));
    if (general.length) {
      const fresh = general.filter((x) => !h.shown[x.key]);
      const x = choose(fresh.length ? fresh : general);
      return { id: 'J', key: x.key, text: `Did you know? ${x.text}`, urgent: false, kind: 'fact', once: false };
    }
  }
  return null;
};

/**
 * One tip per brew: the same bean and method before the next brew is logged
 * gets the tip already chosen (or nothing, if it was dismissed).
 */
export const tipForBrew = (c: TipContext, h: TipHistory, rand: () => number = Math.random): { tip: Tip | null; history: TipHistory } => {
  const count = c.brews.length;
  const forKey = `${c.bean.id}|${c.method}`;
  if (h.current && h.current.count === count && h.current.for === forKey) {
    const t = h.current.tip;
    const dismissed = t && h.dismissed[t.key] && h.dismissed[t.key] >= (h.shown[t.key] ?? '');
    return { tip: h.enabled && !dismissed ? t : null, history: h };
  }
  const tip = pickTip(c, h, rand);
  const next = tip ? recordShown(h, tip, count, c.now) : h;
  return { tip, history: { ...next, current: { count, for: forKey, tip } } };
};

/** Note that a tip was shown. */
export const recordShown = (h: TipHistory, tip: Tip, brewCount: number, now = new Date()): TipHistory => ({
  ...h,
  shown: { ...h.shown, [tip.key]: now.toISOString() },
  lastNormalAt: tip.urgent ? h.lastNormalAt : brewCount,
  lastFactAt: tip.id === 'J' ? brewCount : h.lastFactAt,
});

/** Note that a tip was dismissed: that tip rests for a month. */
export const recordDismissed = (h: TipHistory, tip: Tip, now = new Date()): TipHistory => ({
  ...h,
  dismissed: { ...h.dismissed, [tip.key]: now.toISOString() },
});

// ---- Storage on this device ---------------------------------------------------
// Not in the database or backups: it's only about what this phone has shown.

const STORE = 'brewlab:tips';

export const loadHistory = (): TipHistory => {
  try {
    const raw = localStorage.getItem(STORE);
    return raw ? { ...emptyHistory(), ...(JSON.parse(raw) as TipHistory) } : emptyHistory();
  } catch {
    return emptyHistory();
  }
};

export const saveHistory = (h: TipHistory) => {
  try { localStorage.setItem(STORE, JSON.stringify(h)); } catch { /* private mode */ }
};

/** Every coffee country with at least one fact, for tests. */
export const countriesWithFacts = () => COFFEE_COUNTRIES.filter((c) => (COUNTRY_FACTS[c.name] ?? []).length > 0).map((c) => c.name);
