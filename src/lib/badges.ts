// "Bean There, Done That": badges earned from what's already in the log.
// Everything here is a pure function of the stored lists, so a badge appears
// as soon as the cups behind it are logged, including old ones.
// See docs/BARISTA_PLAN.md section 7.

import { VIETNAMESE } from './drinkMenu';
import type { Bean, Brew, CafeTasting, DrinkRecipe, MethodKind, Tasting } from './types';
import { AREAS, COFFEE_COUNTRIES, areaOf, findCountries, findRegion, type Area, type CoffeeCountry } from './origins';
import { FLAVOUR_WHEEL, locateFlavour } from './flavours';
import { daysOffRoast } from './util';

export interface BadgeData {
  beans: Bean[];
  brews: Brew[];
  out: CafeTasting[];
  drinks: DrinkRecipe[];
}

export type BadgeGroup =
  | 'cups' | 'methods' | 'drinks' | 'countries' | 'areas' | 'regions' | 'varietals'
  | 'processes' | 'altitude' | 'roasts' | 'bags' | 'tasting' | 'cafes' | 'habits' | 'rare';

/** `hidden`: the whole group stays out of sight until one of its badges is earned. */
export const GROUPS: { key: BadgeGroup; title: string; showLocked: boolean; hidden?: boolean }[] = [
  { key: 'rare', title: 'Hidden finds', showLocked: false, hidden: true },
  { key: 'cups', title: 'Cups', showLocked: true },
  { key: 'methods', title: 'Methods', showLocked: true },
  { key: 'drinks', title: 'Drinks', showLocked: true },
  { key: 'countries', title: 'Passport', showLocked: false },
  { key: 'areas', title: 'Areas', showLocked: true },
  { key: 'regions', title: 'Regions', showLocked: true },
  { key: 'varietals', title: 'Varietals', showLocked: false },
  { key: 'processes', title: 'Processes', showLocked: true },
  { key: 'altitude', title: 'Altitude', showLocked: true },
  { key: 'roasts', title: 'Roasts and roasters', showLocked: true },
  { key: 'bags', title: 'Bags and freshness', showLocked: true },
  { key: 'tasting', title: 'Tasting skill', showLocked: true },
  { key: 'cafes', title: 'Cafés', showLocked: true },
  { key: 'habits', title: 'Habits', showLocked: true },
];

export interface BadgeDef {
  id: string;
  group: BadgeGroup;
  name: string;
  emoji: string;
  /** What it's for, e.g. "Your first espresso". */
  what: string;
  /** Count needed to unlock (default 1). */
  need?: number;
  /** Levels up every 5 after the first. */
  levels?: boolean;
  /** A fixed ring colour, for special badges. */
  ring?: Tier;
  count: (s: Stats) => number;
}

export type Tier = 'crema' | 'bronze' | 'silver' | 'gold' | 'dark';

export interface BadgeState {
  def: BadgeDef;
  count: number;
  unlocked: boolean;
  /** The level shown on the coin: 1, then 5, 10, 15… (levelled badges only). */
  level: number;
  tier: Tier;
  /** Count needed for the next level, if it levels up. */
  next?: number;
}

/** Ring colour by size: first, 5+, 25+, 50+, 100+. */
export const tierFor = (n: number): Tier => (n >= 100 ? 'dark' : n >= 50 ? 'gold' : n >= 25 ? 'silver' : n >= 5 ? 'bronze' : 'crema');

// ---- Cups: every brew and café tasting, with what's known about it -------------

interface Cup {
  kind: 'brew' | 'out';
  id: string;
  at: Date;
  method: MethodKind;
  drink?: string;
  bean?: Bean;
  beanId?: string;
  /** One country, or several for a blend. */
  countries: CoffeeCountry[];
  process?: string;
  stars?: number;
  tasting?: Tasting;
  ratio?: number;
  cafe?: string;
  place?: { lat: number; lng: number };
  /** The brew itself, for home brews (exact settings, saved advice). */
  brew?: Brew;
}

export interface Stats {
  cups: Cup[];
  brews: Cup[];
  out: Cup[];
  bags: Bean[];
  drinks: DrinkRecipe[];
  days: Set<string>;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const buildStats = (d: BadgeData): Stats => {
  const byId = new Map(d.beans.map((b) => [b.id, b]));
  const brews: Cup[] = d.brews.map((b) => {
    const bean = byId.get(b.beanId);
    return {
      kind: 'brew', id: b.id, at: new Date(b.brewedAt), method: b.method, drink: b.drink?.name, bean, beanId: b.beanId,
      countries: findCountries(bean?.originCountry), process: bean?.process, stars: b.tasting?.stars, tasting: b.tasting,
      ratio: b.doseG > 0 ? b.outG / b.doseG : undefined, brew: b,
    };
  });
  const out: Cup[] = d.out.map((t) => {
    const bean = t.beanId ? byId.get(t.beanId) : undefined;
    return {
      kind: 'out', id: t.id, at: new Date(t.tastedAt), method: t.method, drink: t.drink, bean, beanId: t.beanId,
      countries: findCountries(bean?.originCountry ?? t.bean?.originCountry), process: bean?.process ?? t.bean?.process,
      stars: t.tasting?.stars, tasting: t.tasting, cafe: t.cafe.trim().toLowerCase(), place: t.place,
    };
  });
  const cups = [...brews, ...out].sort((a, b) => a.at.getTime() - b.at.getTime());
  return {
    cups, brews: cups.filter((c) => c.kind === 'brew'), out: cups.filter((c) => c.kind === 'out'),
    bags: d.beans.filter((b) => !b.wishlist), drinks: d.drinks, days: new Set(cups.map((c) => dayKey(c.at))),
  };
};

// ---- Helpers -------------------------------------------------------------------

const count = <T,>(list: T[], pred: (x: T, i: number) => boolean) => list.reduce((n, x, i) => n + (pred(x, i) ? 1 : 0), 0);
const distinct = (list: (string | undefined)[]) => new Set(list.filter((x): x is string => !!x).map((x) => x.trim().toLowerCase())).size;
const maxPer = <T,>(list: T[], key: (x: T) => string | undefined) => {
  const m = new Map<string, number>();
  for (const x of list) { const k = key(x); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
  return Math.max(0, ...m.values());
};
const any = (b: boolean) => (b ? 1 : 0);

const drinkIs = (re: RegExp) => (s: Stats) => count(s.cups, (c) => !!c.drink && re.test(c.drink));

/** Longest run of consecutive days with a cup. */
const longestStreak = (days: Set<string>) => {
  let best = 0;
  for (const d of days) {
    const [y, m, dd] = d.split('-').map(Number);
    const prev = dayKey(new Date(y, m - 1, dd - 1));
    if (days.has(prev)) continue; // not the start of a run
    let n = 0;
    while (days.has(dayKey(new Date(y, m - 1, dd + n)))) n++;
    best = Math.max(best, n);
  }
  return best;
};

/** Longest run of weekends with a cup on both Saturday and Sunday. */
const weekendRun = (days: Set<string>) => {
  const sats = [...days].map((d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd); }).filter((d) => d.getDay() === 6);
  let best = 0;
  for (const sat of sats) {
    let n = 0;
    while (true) {
      const s = new Date(sat.getFullYear(), sat.getMonth(), sat.getDate() + 7 * n);
      const sun = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1);
      if (!days.has(dayKey(s)) || !days.has(dayKey(sun))) break;
      n++;
    }
    best = Math.max(best, n);
  }
  return best;
};

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

const BALANCE_KEYS = ['aroma', 'acidity', 'sweetness', 'body', 'bitterness'] as const;

/** Brews of each bean, oldest first, rated only. */
const ratedByBean = (s: Stats) => {
  const m = new Map<string, number[]>();
  for (const c of s.brews) if (c.beanId && c.stars !== undefined) m.set(c.beanId, [...(m.get(c.beanId) ?? []), c.stars]);
  return [...m.values()];
};

// Processes: one bean can count for several ("anaerobic natural").
const PROCESS: { id: string; re: RegExp }[] = [
  { id: 'washed', re: /\bwash|fully washed|wet process/i },
  { id: 'natural', re: /natural|dry process/i },
  { id: 'honey', re: /honey|pulped natural/i },
  { id: 'anaerobic', re: /anaerob/i },
  { id: 'carbonic', re: /carbonic/i },
  { id: 'thermal', re: /thermal/i },
  { id: 'wethulled', re: /wet.?hull|giling/i },
  { id: 'funky', re: /co-?ferment|infused|experimental|yeast|koji|double ferment/i },
  { id: 'decaf', re: /decaf|swiss water|sugar ?cane|ea process|mountain water|\bco2\b/i },
];
const processIs = (id: string) => (p?: string) => {
  if (!p) return false;
  const re = PROCESS.find((x) => x.id === id)!.re;
  if (id === 'washed' && /wet.?hull/i.test(p)) return false;
  if (id === 'natural' && /pulped natural/i.test(p)) return false;
  return re.test(p);
};

// Varietals, with common spellings.
const VARIETALS: { id: string; name: string; emoji: string; what: string; re: RegExp }[] = [
  { id: 'gesha', name: 'Gesha, Please', emoji: '🌸', what: 'Gesha (or Geisha)', re: /\bge[is]{1,2}ha\b/i },
  { id: 'sl', name: 'SL-ebrity', emoji: '🕶️', what: 'SL28 or SL34', re: /\bsl[\s-]?(28|34)\b/i },
  { id: 'bourbon', name: 'Bourbon Legend', emoji: '🥃', what: 'Bourbon (red, yellow, orange)', re: /(?<!pink\s)\bbourbon\b/i },
  { id: 'pinkbourbon', name: 'Think Pink', emoji: '🩷', what: 'Pink Bourbon', re: /pink\s+bourbon/i },
  { id: 'typica', name: 'Typica-lly Great', emoji: '👍', what: 'Typica', re: /\btypica\b/i },
  { id: 'caturra', name: 'Caturra Cool', emoji: '😎', what: 'Caturra', re: /\bcaturra\b/i },
  { id: 'catuai', name: 'Catu-aye!', emoji: '🙋', what: 'Catuaí', re: /\bcatua[ií]\b/i },
  { id: 'pacamara', name: 'Big Bean Theory', emoji: '🔬', what: 'Pacamara', re: /\bpacamara\b/i },
  { id: 'maragogype', name: 'Elephant in the Cup', emoji: '🐘', what: 'Maragogype, the “elephant bean”', re: /\bmaragog[iy]pe\b/i },
  { id: 'heirloom', name: 'Heirloom Hero', emoji: '🏺', what: 'Ethiopian heirloom or landrace', re: /heirloom|landrace|\b741\d\d\b/i },
  { id: 'castillo', name: 'King of the Castillo', emoji: '🏰', what: 'Castillo', re: /\bcastillo\b/i },
  { id: 'sidra', name: 'Sidra Shuffle', emoji: '🎲', what: 'Sidra', re: /\bsidra\b/i },
  { id: 'mundonovo', name: 'Brave New Mundo', emoji: '🌎', what: 'Mundo Novo', re: /mundo\s*novo/i },
  { id: 'robusta', name: 'Robust Choice', emoji: '💪', what: 'Robusta', re: /robusta|canephora/i },
  { id: 'liberica', name: 'Liberica-tion', emoji: '🗽', what: 'Liberica', re: /liberica|barako/i },
];

/** Varietals rarely seen in a bag: wild species and scarce heirlooms. */
const RARE_VARIETALS: { id: string; re: RegExp }[] = [
  { id: 'stenophylla', re: /stenophylla/i },
  { id: 'eugenioides', re: /eugenioides/i },
  { id: 'laurina', re: /laurina|bourbon\s+pointu/i },
  { id: 'excelsa', re: /excelsa|dewevrei/i },
  { id: 'wushwush', re: /wush\s*-?\s*wush/i },
  { id: 'sudanrume', re: /sudan\s+rume/i },
  { id: 'mokka', re: /\bmo(c|k)ka\b/i },
];
const rareVarietals = (s: Stats) => new Set(s.cups.flatMap((c) => RARE_VARIETALS.filter((v) => v.re.test(c.bean?.varietal ?? '')).map((v) => v.id))).size;
const rareOrigins = (s: Stats) => new Set(s.cups.flatMap((c) => c.countries.filter((k) => k.rare).map((k) => k.iso))).size;

/** Which known processes a typed process means ("Anaerobic natural" → anaerobic and natural). */
export const processIdsOf = (p?: string) => PROCESS.map((x) => x.id).filter((id) => processIs(id)(p));
/** Which known varietals a typed varietal mentions. */
export const varietalIdsOf = (v?: string) => (v ? VARIETALS.filter((x) => x.re.test(v)).map((x) => x.id) : []);

/** Varietal names typed on a bag, split up ("Caturra, Castillo & Colombia"). */
const varietalsOf = (b?: Bean) => (b?.varietal ?? '').split(/,|&|\/|\band\b|\+/i).map((x) => x.trim()).filter(Boolean);

// Country flags and puns.
const A2: Record<string, string> = {
  Brazil: 'BR', Colombia: 'CO', Peru: 'PE', Bolivia: 'BO', Ecuador: 'EC', Venezuela: 'VE', Panama: 'PA', 'Costa Rica': 'CR',
  Nicaragua: 'NI', Honduras: 'HN', 'El Salvador': 'SV', Guatemala: 'GT', Mexico: 'MX', Jamaica: 'JM', Cuba: 'CU', Haiti: 'HT',
  'Dominican Republic': 'DO', 'Puerto Rico': 'PR', Ethiopia: 'ET', Kenya: 'KE', Rwanda: 'RW', Burundi: 'BI', Uganda: 'UG',
  Tanzania: 'TZ', 'DR Congo': 'CD', Malawi: 'MW', Zambia: 'ZM', Zimbabwe: 'ZW', Cameroon: 'CM', "Côte d'Ivoire": 'CI',
  Madagascar: 'MG', Yemen: 'YE', India: 'IN', Nepal: 'NP', Myanmar: 'MM', Thailand: 'TH', Laos: 'LA', Vietnam: 'VN',
  China: 'CN', Taiwan: 'TW', Philippines: 'PH', Indonesia: 'ID', 'Timor-Leste': 'TL', 'Papua New Guinea': 'PG',
  'United States': 'US', 'Central African Republic': 'CF', Guinea: 'GN', Togo: 'TG', Angola: 'AO', Ghana: 'GH', Nigeria: 'NG',
  'Sierra Leone': 'SL', Mauritius: 'MU', 'Saudi Arabia': 'SA', Malaysia: 'MY', Australia: 'AU',
};
export const flag = (country: string) => {
  const code = A2[country];
  return code ? String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '📍';
};
const COUNTRY_PUNS: Record<string, string> = {
  Ethiopia: 'Back to the Roots', Brazil: 'Brazil-liant', Colombia: 'Colombi-yeah', Kenya: 'Kenya Dig It?', Rwanda: 'Rwanda-ful World',
  Guatemala: 'Guat’s Up?', 'Costa Rica': 'Pura Vida', Panama: 'Panama-nia', Mexico: 'Holy Mole', Peru: 'Peru-se the Menu',
  Honduras: 'Hondu-rocks', Indonesia: 'Java the Hutt', Yemen: 'Mocha Original', India: 'Monsoon Season', Vietnam: 'Good Morning, Vietnam',
  Jamaica: 'Blue Mountain High', Tanzania: 'Peaberry Picker', 'Papua New Guinea': 'Highland Fling', China: 'Yunnan Know It', Thailand: 'Thai-d Over',
  'United States': 'Aloha Kona', Australia: 'Flat White Down Under', 'Saudi Arabia': 'Khawlani Calling', 'Sierra Leone': 'Wild Thing',
};
export const countryBadgeId = (c: CoffeeCountry) => `country:${c.iso}`;
export const countryBadgeName = (c: CoffeeCountry) => COUNTRY_PUNS[c.name] ?? `Passport Stamp: ${c.name}`;

const AREA_BADGES: Record<Area, { name: string; emoji: string }> = {
  Africa: { name: 'Out of Africa', emoji: '🌍' },
  'South America': { name: 'South American Way', emoji: '💃' },
  'Central America': { name: 'Central Perks', emoji: '🛋️' },
  Caribbean: { name: 'Island Hopper', emoji: '🏝️' },
  Arabia: { name: 'Spice Route', emoji: '🐫' },
  'Asia & Pacific': { name: 'Pacific Rim', emoji: '🌏' },
};

const METHOD_BADGES: { m: MethodKind; name: string; emoji: string; label: string }[] = [
  { m: 'espresso', name: 'Shot Caller', emoji: '☕', label: 'espresso' },
  { m: 'filter', name: 'Pour Decisions', emoji: '🫖', label: 'filter' },
  { m: 'immersion', name: 'Steep Thrills', emoji: '⏳', label: 'immersion' },
  { m: 'coldbrew', name: 'Cool Beans', emoji: '🧊', label: 'cold brew' },
  { m: 'moka', name: 'Holy Moka', emoji: '🔥', label: 'moka pot' },
];

const ALTITUDE: { id: string; name: string; emoji: string; lo: number; hi: number; what: string }[] = [
  { id: 'low', name: 'Down to Earth', emoji: '🌱', lo: 0, hi: 1000, what: 'Grown under 1,000 m' },
  { id: 'hill', name: 'Hill Climber', emoji: '⛰️', lo: 1000, hi: 1500, what: 'Grown at 1,000–1,499 m' },
  { id: 'high', name: 'High Grown', emoji: '🧗', lo: 1500, hi: 1800, what: 'Grown at 1,500–1,799 m' },
  { id: 'cloud', name: 'Cloud Nine', emoji: '☁️', lo: 1800, hi: 2000, what: 'Grown at 1,800–1,999 m' },
  { id: 'peak', name: 'Peak Performance', emoji: '🏔️', lo: 2000, hi: 2200, what: 'Grown at 2,000–2,199 m' },
  { id: 'thin', name: 'Thin Air Club', emoji: '🦅', lo: 2200, hi: Infinity, what: 'Grown at 2,200 m and up' },
];

const roastIs = (levels: string[]) => (s: Stats) => count(s.cups, (c) => !!c.bean?.roastLevel && levels.includes(c.bean.roastLevel.toLowerCase()));

/** A cup on this day of the year (month 0–11). */
const onDay = (month: number, day: number) => (s: Stats) => count(s.cups, (c) => c.at.getMonth() === month && c.at.getDate() === day);

/** The most different things (countries, methods, cafés) in a single day. */
const perDayDistinct = (cups: Cup[], key: (c: Cup) => string[]) => {
  const m = new Map<string, Set<string>>();
  for (const c of cups) {
    const d = dayKey(c.at);
    const set = m.get(d) ?? new Set();
    key(c).forEach((k) => set.add(k));
    m.set(d, set);
  }
  return Math.max(0, ...[...m.values()].map((x) => x.size));
};

/** Does the bag's name, process, varietal or notes mention this? */
const beanSays = (c: Cup, re: RegExp) => !!c.bean && re.test([c.bean.name, c.bean.process, c.bean.varietal, c.bean.notes].filter(Boolean).join(' '));

/**
 * The most bags ever open at once: at each new bag, count the bags already
 * bought that were still in use (brewed since, or still on the shelf).
 * Worked out from history, so finishing bags never takes the badge away.
 */
const mostOpenAtOnce = (s: Stats) => {
  const lastUse = new Map<string, number>();
  for (const c of s.brews) if (c.beanId) lastUse.set(c.beanId, Math.max(lastUse.get(c.beanId) ?? 0, c.at.getTime()));
  const now = Date.now();
  const spans = s.bags.map((b) => {
    const start = new Date(b.createdAt).getTime();
    const stillOpen = b.isActive && b.remainingWeightG > 0;
    return { start, end: stillOpen ? now : lastUse.get(b.id) ?? start };
  });
  return Math.max(0, ...spans.map((x) => spans.filter((y) => y.start <= x.start && y.end >= x.start).length));
};

// ---- Every badge -------------------------------------------------------------

const B = (def: BadgeDef) => def;

export const BADGES: BadgeDef[] = [
  // Cups
  B({ id: 'cups', group: 'cups', name: 'First Sip', emoji: '☕', what: 'Every cup you log, home or out. Levels up every 5.', levels: true, count: (s) => s.cups.length }),
  ...([
    ['perk', 'Perk Up', '⚡', 5], ['tenacious', 'Ten-acious', '💪', 10], ['grindtime', 'Grind Time', '⏱️', 25], ['counter', 'Bean Counter', '🧮', 50],
    ['ton', 'A Ton of Crema', '💯', 100], ['keeper', 'Grounds Keeper', '🗝️', 250], ['celeb', 'Espresso-lebrity', '🌟', 500], ['grand', 'Grand Barista', '👑', 1000],
  ] as const).map(([id, name, emoji, need]) => B({ id: `cups-${id}`, group: 'cups', name, emoji, need, what: `${need.toLocaleString('en-GB')} cups logged`, count: (s) => s.cups.length })),

  // Methods
  ...METHOD_BADGES.map((x) => B({ id: `method:${x.m}`, group: 'methods', name: x.name, emoji: x.emoji, what: `Your ${x.label} cups. Levels up every 5.`, levels: true, count: (s) => count(s.cups, (c) => c.method === x.m) })),
  B({ id: 'method-all', group: 'methods', name: 'Method Actor', emoji: '🎭', what: 'Cups from four different methods', need: 4, count: (s) => new Set(s.cups.map((c) => c.method)).size }),

  // Drinks
  B({ id: 'drink:flatwhite', group: 'drinks', name: 'Flat Out', emoji: '🥛', what: 'A flat white', count: drinkIs(/flat\s*white/i) }),
  B({ id: 'drink:cortado', group: 'drinks', name: 'Cor-ta-doh!', emoji: '🍮', what: 'A cortado', count: drinkIs(/cortado/i) }),
  B({ id: 'drink:cappuccino', group: 'drinks', name: 'Froth and Fun', emoji: '☁️', what: 'A cappuccino', count: drinkIs(/cappuc+ino/i) }),
  B({ id: 'drink:latte', group: 'drinks', name: 'Latte Da', emoji: '🎵', what: 'A latte', count: drinkIs(/latte/i) }),
  B({ id: 'drink:macchiato', group: 'drinks', name: 'Marked Man', emoji: '✒️', what: 'A macchiato (it means “marked”)', count: drinkIs(/macchiato/i) }),
  B({ id: 'drink:piccolo', group: 'drinks', name: 'Small Wonder', emoji: '🐣', what: 'A piccolo', count: drinkIs(/piccolo/i) }),
  B({ id: 'drink:americano', group: 'drinks', name: 'American Dream', emoji: '🗽', what: 'An americano', count: drinkIs(/americano/i) }),
  B({ id: 'drink:longblack', group: 'drinks', name: 'Long Story Short', emoji: '📏', what: 'A long black', count: drinkIs(/long\s*black/i) }),
  B({ id: 'drink:mocha', group: 'drinks', name: 'Choc and Awe', emoji: '🍫', what: 'A mocha', count: drinkIs(/mocha/i) }),
  B({ id: 'drink:iced', group: 'drinks', name: 'Ice Ice Baby', emoji: '🧊', what: 'Any iced drink', count: drinkIs(/\bice[d]?\b|frapp/i) }),
  B({ id: 'drink:tonic', group: 'drinks', name: 'Tonic Boom', emoji: '💥', what: 'Espresso or cold brew tonic', count: drinkIs(/tonic/i) }),
  B({ id: 'drink:affogato', group: 'drinks', name: 'Scoop There It Is', emoji: '🍨', what: 'An affogato', count: drinkIs(/affogato/i) }),
  B({ id: 'drink:ristretto', group: 'drinks', name: 'Short and Sweet', emoji: '🤏', what: 'A ristretto: espresso shorter than 1:1.5', count: (s) => count(s.cups, (c) => (c.kind === 'brew' && c.method === 'espresso' && (c.ratio ?? 2) < 1.5) || /ristretto/i.test(c.drink ?? '')) }),
  B({ id: 'drink:lungo', group: 'drinks', name: 'The Long Game', emoji: '🦒', what: 'A lungo: espresso longer than 1:2.8', count: (s) => count(s.cups, (c) => (c.kind === 'brew' && c.method === 'espresso' && (c.ratio ?? 2) > 2.8) || /lungo/i.test(c.drink ?? '')) }),
  B({ id: 'drink:cubano', group: 'drinks', name: 'Sweet Havana', emoji: '🌴', what: 'A Café Cubano', count: drinkIs(/cubano|cafecito/i) }),
  B({ id: 'drink:freddo', group: 'drinks', name: 'Freddo Mercury', emoji: '🎤', what: 'A freddo espresso or freddo cappuccino', count: drinkIs(/freddo/i) }),
  B({ id: 'drink:shaken', group: 'drinks', name: 'Shake It Off', emoji: '🫨', what: 'An iced shaken espresso', count: drinkIs(/shaken/i) }),
  B({ id: 'drink:conleche', group: 'drinks', name: 'Milk It', emoji: '🥐', what: 'A café con leche', count: drinkIs(/con\s*leche/i) }),
  B({ id: 'drink:suada', group: 'drinks', name: 'Sweet Saigon', emoji: '🛵', what: 'Phin coffee with condensed milk (sữa đá or sữa nóng)', count: drinkIs(/sữa (đá|nóng)|sua (da|nong)|vietnamese (iced|hot) coffee/i) }),
  B({ id: 'drink:egg', group: 'drinks', name: 'Egg-cellent', emoji: '🥚', what: 'Hanoi’s egg coffee (cà phê trứng)', count: drinkIs(/trứng|trung\b|egg coffee/i) }),
  B({ id: 'drink:vietnam3', group: 'drinks', name: 'Phin-omenal', emoji: '🏮', what: '3 different Vietnamese coffees', need: 3, count: (s) => distinct(s.cups.map((c) => (c.drink && VIETNAMESE.test(c.drink) ? c.drink : undefined))) }),
  B({ id: 'drink:own', group: 'drinks', name: 'Mad Scientist', emoji: '🧪', what: 'Your first drink recipe of your own', count: (s) => s.drinks.length }),
  B({ id: 'drink:menu5', group: 'drinks', name: 'Drinks Menu', emoji: '📜', what: '5 different drinks', need: 5, count: (s) => distinct(s.cups.map((c) => c.drink)) }),
  B({ id: 'drink:menu10', group: 'drinks', name: 'Off the Menu', emoji: '🗒️', what: '10 different drinks', need: 10, count: (s) => distinct(s.cups.map((c) => c.drink)) }),

  // Countries: a stamp each, then counts
  ...COFFEE_COUNTRIES.map((c) => B({
    id: countryBadgeId(c), group: 'countries', name: countryBadgeName(c), emoji: flag(c.name),
    what: `Cups from ${c.name}. Levels up every 5.`, levels: true, count: (s) => count(s.cups, (x) => x.countries.some((k) => k.iso === c.iso)),
  })),
  ...([['tourist', 'Tourist', '🧳', 3], ['globe', 'Globetrotter', '🌍', 5], ['flyer', 'Frequent Flyer', '✈️', 10], ['world', 'Around the World in 80 Beans', '🎈', 20]] as const)
    .map(([id, name, emoji, need]) => B({ id: `countries-${id}`, group: 'countries', name, emoji, need, what: `Coffee from ${need} countries`, count: (s) => new Set(s.cups.flatMap((c) => c.countries.map((k) => k.iso))).size })),

  // Areas
  ...AREAS.map((a) => B({ id: `area:${a}`, group: 'areas', name: AREA_BADGES[a].name, emoji: AREA_BADGES[a].emoji, what: `Cups from ${a}. Levels up every 5.`, levels: true, count: (s) => count(s.cups, (c) => c.countries.some((k) => areaOf(k) === a)) })),
  B({ id: 'area-all', group: 'areas', name: 'Grand Tour', emoji: '🌐', what: 'Coffee from every area', need: AREAS.length, count: (s) => new Set(s.cups.flatMap((c) => c.countries.map(areaOf))).size }),

  // Regions
  B({ id: 'region-first', group: 'regions', name: 'Region Hunter', emoji: '📍', what: 'A bag from a region on the bean map', count: (s) => any(s.bags.some((b) => findCountries(b.originCountry).some((c) => findRegion(c, b.region)))) }),
  B({ id: 'region-10', group: 'regions', name: 'Terroir-ific', emoji: '🗺️', what: 'Bags from 10 different regions', need: 10, count: (s) => distinct(s.bags.map((b) => (b.region ? `${b.originCountry}|${b.region}` : undefined))) }),

  // Varietals
  ...VARIETALS.map((v) => B({ id: `varietal:${v.id}`, group: 'varietals', name: v.name, emoji: v.emoji, what: `${v.what}. Levels up every 5 cups.`, levels: true, count: (s) => count(s.cups, (c) => v.re.test(c.bean?.varietal ?? '')) })),
  B({ id: 'varietal-5', group: 'varietals', name: 'Variety Show', emoji: '🎪', what: '5 different varietals', need: 5, count: (s) => distinct(s.bags.flatMap(varietalsOf)) }),
  B({ id: 'varietal-10', group: 'varietals', name: 'Spice of Life', emoji: '🌶️', what: '10 different varietals', need: 10, count: (s) => distinct(s.bags.flatMap(varietalsOf)) }),

  // Processes
  ...([
    ['washed', 'Squeaky Clean', '🫧', 'Washed'], ['natural', 'Au Naturel', '🍒', 'Natural'], ['honey', 'Honey, I’m Home', '🍯', 'Honey'],
    ['anaerobic', 'Hold Your Breath', '🫙', 'Anaerobic'], ['carbonic', 'Wine Not?', '🍷', 'Carbonic maceration'], ['thermal', 'Shock Value', '⚡', 'Thermal shock'],
    ['wethulled', 'Hull of a Time', '🌧️', 'Wet-hulled'], ['funky', 'Funky Town', '🕺', 'Co-fermented or experimental'], ['decaf', 'Decaf-ectionate', '😴', 'Decaf'],
  ] as const).map(([id, name, emoji, label]) => B({ id: `process:${id}`, group: id === 'carbonic' || id === 'thermal' ? 'rare' : 'processes', name, emoji, what: `${label} coffee. Levels up every 5 cups.`, levels: true, count: (s) => count(s.cups, (c) => processIs(id)(c.process)) })),
  B({ id: 'process-trio', group: 'processes', name: 'Process of Elimination', emoji: '✅', what: 'Washed, natural and honey all tried', need: 3, count: (s) => ['washed', 'natural', 'honey'].filter((p) => s.cups.some((c) => processIs(p)(c.process))).length }),

  // Altitude
  ...ALTITUDE.map((a) => B({ id: `alt:${a.id}`, group: a.id === 'thin' ? 'rare' : 'altitude', name: a.name, emoji: a.emoji, what: `${a.what}. Levels up every 5 cups.`, levels: true, count: (s) => count(s.cups, (c) => !!c.bean?.altitudeMasl && c.bean.altitudeMasl >= a.lo && c.bean.altitudeMasl < a.hi) })),

  // Roasts and roasters
  B({ id: 'roast:light', group: 'roasts', name: 'Light Fantastic', emoji: '✨', what: 'Light or medium-light roast. Levels up every 5 cups.', levels: true, count: roastIs(['light', 'medium-light']) }),
  B({ id: 'roast:medium', group: 'roasts', name: 'Middle Ground(s)', emoji: '⚖️', what: 'Medium roast. Levels up every 5 cups.', levels: true, count: roastIs(['medium']) }),
  B({ id: 'roast:dark', group: 'roasts', name: 'Join the Dark Side', emoji: '🌑', what: 'Medium-dark or dark roast. Levels up every 5 cups.', levels: true, count: roastIs(['medium-dark', 'dark']) }),
  B({ id: 'roasters-5', group: 'roasts', name: 'Roaster Coaster', emoji: '🎢', what: 'Bags from 5 different roasters', need: 5, count: (s) => distinct(s.bags.map((b) => b.roaster)) }),
  B({ id: 'roasters-10', group: 'roasts', name: 'Roast Tour', emoji: '🚌', what: 'Bags from 10 different roasters', need: 10, count: (s) => distinct(s.bags.map((b) => b.roaster)) }),
  B({ id: 'roaster-pet', group: 'roasts', name: 'Roaster’s Pet', emoji: '🐶', what: '5 bags from one roaster', need: 5, count: (s) => maxPer(s.bags, (b) => b.roaster.trim().toLowerCase()) }),

  // Bags and freshness
  ...([['first', 'Clean Sweep', '🧹', 1, 'Your first bag finished'], ['10', 'Bag It Up', '🛍️', 10, '10 bags finished'], ['25', 'Sack Race', '🏃', 25, '25 bags finished']] as const)
    .map(([id, name, emoji, need, what]) => B({ id: `bags-${id}`, group: 'bags', name, emoji, need, what, count: (s) => count(s.bags, (b) => b.initialWeightG > 0 && (b.remainingWeightG <= 0 || !b.isActive)) })),
  B({ id: 'fresh-prince', group: 'bags', name: 'Fresh Prince', emoji: '🤴', what: 'A brew within 7 days of roasting', count: (s) => count(s.brews, (c) => { const d = daysOffRoast(c.bean?.roastDate, c.at); return d !== null && d <= 7; }) }),
  B({ id: 'sweet-spot', group: 'bags', name: 'Sweet Spot', emoji: '🎯', what: 'A brew rated 4+ at 10–14 days off roast', count: (s) => count(s.brews, (c) => { const d = daysOffRoast(c.bean?.roastDate, c.at); return d !== null && d >= 10 && d <= 14 && (c.stars ?? 0) >= 4; }) }),
  B({ id: 'vintage', group: 'rare', ring: 'gold', name: 'Vintage Collector', emoji: '🍾', what: 'A brew over 60 days off roast', count: (s) => count(s.brews, (c) => { const d = daysOffRoast(c.bean?.roastDate, c.at); return d !== null && d > 60; }) }),

  // Tasting skill
  B({ id: 'god-shot', group: 'tasting', name: 'God Shot', emoji: '😇', what: 'Your first 5-bean espresso', count: (s) => count(s.brews, (c) => c.method === 'espresso' && c.stars === 5) }),
  B({ id: 'perfect-cup', group: 'tasting', name: 'Perfect Cup', emoji: '🏆', what: 'A 5-bean brew of any other method', count: (s) => count(s.brews, (c) => c.method !== 'espresso' && c.stars === 5) }),
  B({ id: 'in-the-zone', group: 'tasting', name: 'In the Zone', emoji: '🎯', what: '5 “spot on” brews in a row', need: 5, count: (s) => {
    let run = 0; let best = 0;
    for (const c of s.brews) { const b = c.tasting?.bottleneck; if (!b) continue; run = b === 'spot_on' ? run + 1 : 0; best = Math.max(best, run); }
    return best;
  } }),
  B({ id: 'dialled-in', group: 'tasting', name: 'Dialled In', emoji: '🎛️', what: 'Three brews of one bean, each rated higher than the last', count: (s) => any(ratedByBean(s).some((r) => r.some((_, i) => i >= 2 && r[i - 2] < r[i - 1] && r[i - 1] < r[i]))) }),
  B({ id: 'comeback', group: 'rare', ring: 'gold', name: 'Comeback Kid', emoji: '🔄', what: 'A bean going from 2.5 or under to 4+', count: (s) => any(ratedByBean(s).some((r) => { const low = r.findIndex((x) => x <= 2.5); return low >= 0 && r.slice(low + 1).some((x) => x >= 4); })) }),
  B({ id: 'shape-shifter', group: 'tasting', name: 'Shape Shifter', emoji: '📐', what: '10 cups with the full taste profile', need: 10, count: (s) => count(s.cups, (c) => BALANCE_KEYS.every((k) => c.tasting?.[k] !== undefined)) }),
  B({ id: 'note-worthy', group: 'tasting', name: 'Note-worthy', emoji: '🔎', what: 'A flavour you found that wasn’t on the bag', count: (s) => count(s.brews, (c) => {
    const bag = new Set((c.bean?.roasterNotes ?? []).map((n) => n.toLowerCase()));
    return !!c.bean?.roasterNotes.length && (c.tasting?.notes ?? []).some((n) => !bag.has(n.toLowerCase()));
  }) }),
  B({ id: 'nose-knows', group: 'tasting', name: 'Nose Knows', emoji: '👃', what: '25 different flavours found', need: 25, count: (s) => distinct(s.cups.flatMap((c) => c.tasting?.notes ?? [])) }),
  B({ id: 'wheel', group: 'tasting', name: 'Wheel of Fortune', emoji: '🎡', what: `A flavour from all ${FLAVOUR_WHEEL.length} families of the flavour wheel`, need: FLAVOUR_WHEEL.length,
    count: (s) => new Set(s.cups.flatMap((c) => c.tasting?.notes ?? []).map((n) => locateFlavour(n)?.family.name).filter(Boolean)).size }),

  // Cafés
  B({ id: 'cafe-first', group: 'cafes', name: 'Out and A-brew-t', emoji: '🚶', what: 'Your first café tasting', count: (s) => s.out.length }),
  ...([['crawler', 'Café Crawler', '🐛', 5], ['society', 'Café Society', '🎩', 10], ['walker', 'Flat White Walker', '🧟', 25]] as const)
    .map(([id, name, emoji, need]) => B({ id: `cafes-${id}`, group: 'cafes', name, emoji, need, what: `${need} different cafés`, count: (s) => distinct(s.out.map((c) => c.cafe)) })),
  ...([['regular', 'Regular', '🪑', 5], ['norm', 'Where Everybody Knows Your Name', '🍻', 10], ['furniture', 'Part of the Furniture', '🛋️', 25]] as const)
    .map(([id, name, emoji, need]) => B({ id: `cafe-${id}`, group: 'cafes', name, emoji, need, what: `${need} cups at one café`, count: (s) => maxPer(s.out, (c) => c.cafe) })),
  B({ id: 'hidden-gem', group: 'cafes', name: 'Hidden Gem', emoji: '💎', what: 'A café cup rated 5', count: (s) => count(s.out, (c) => c.stars === 5) }),
  B({ id: 'travel-mug', group: 'rare', ring: 'gold', name: 'Travel Mug', emoji: '🧭', what: 'Two cafés over 100 km apart (from saved spots)', count: (s) => {
    const spots = s.out.map((c) => c.place).filter((p): p is { lat: number; lng: number } => !!p);
    return any(spots.some((a, i) => spots.slice(i + 1).some((b) => km(a, b) > 100)));
  } }),
  B({ id: 'double-life', group: 'rare', ring: 'gold', name: 'Double Life', emoji: '🎭', what: 'A café cup and a home brew on the same day', count: (s) => {
    const home = new Set(s.brews.map((c) => dayKey(c.at)));
    return any(s.out.some((c) => home.has(dayKey(c.at))));
  } }),

  // Hidden finds: rare origins and varietals. Not shown until earned.
  B({ id: 'rare-origin', group: 'rare', name: 'Un-bean-lievable find!', emoji: '🦄', ring: 'gold', what: `Coffee from a rare origin: one of ${COFFEE_COUNTRIES.filter((c) => c.rare).length} countries that grow only a tiny amount`, count: rareOrigins }),
  B({ id: 'rare-origin-3', group: 'rare', name: 'Where have you bean all my life?', emoji: '💘', ring: 'gold', what: 'Coffee from 3 different rare origins', need: 3, count: rareOrigins }),
  B({ id: 'rare-varietal', group: 'rare', name: 'One-in-a-bean-illion', emoji: '🍀', ring: 'gold', what: 'A rare varietal: stenophylla, eugenioides, Laurina, excelsa, Wush Wush, Sudan Rume or Mokka', count: rareVarietals }),
  B({ id: 'rare-varietal-3', group: 'rare', name: 'Rare Breed', emoji: '🧬', ring: 'gold', what: '3 different rare varietals', need: 3, count: rareVarietals }),

  // …special days…
  B({ id: 'day-newyear', group: 'rare', ring: 'gold', name: 'Brew Year’s Resolution', emoji: '🎆', what: 'A cup on 1 January', count: onDay(0, 1) }),
  B({ id: 'day-christmas', group: 'rare', ring: 'gold', name: 'Deck the Mugs', emoji: '🎄', what: 'A cup on Christmas Day', count: onDay(11, 25) }),
  B({ id: 'day-coffee', group: 'rare', ring: 'gold', name: 'Bean Celebrating', emoji: '🎉', what: 'A cup on International Coffee Day, 1 October', count: onDay(9, 1) }),
  B({ id: 'day-leap', group: 'rare', ring: 'gold', name: 'Leap of Bean', emoji: '🐸', what: 'A cup on 29 February', count: onDay(1, 29) }),
  B({ id: 'cold-winter', group: 'rare', ring: 'gold', name: 'Brrr-ew', emoji: '🥶', what: 'Cold brew in December or January', count: (s) => count(s.cups, (c) => c.method === 'coldbrew' && [11, 0].includes(c.at.getMonth())) }),

  // …odd numbers and quirks…
  B({ id: 'ground-zero', group: 'rare', ring: 'gold', name: 'Ground Zero', emoji: '💀', what: 'A cup rated half a bean', count: (s) => count(s.cups, (c) => c.stars === 0.5) }),
  B({ id: 'by-the-book', group: 'rare', ring: 'gold', name: 'By the Book', emoji: '📖', what: 'Exactly 18 g in, 36 g out', count: (s) => count(s.brews, (c) => c.brew?.doseG === 18 && c.brew.outG === 36) }),
  B({ id: 'habit', group: 'rare', ring: 'gold', name: 'Creature of Habit', emoji: '🔁', what: '5 brews in a row with identical settings', need: 5, count: (s) => {
    let run = 0; let best = 0; let prev = '';
    for (const c of s.brews) {
      const b = c.brew!;
      const k = [b.beanId, b.method, b.doseG, b.outG, b.grinderId, b.grindSetting, b.waterTempC, b.profileName].join('|');
      run = k === prev ? run + 1 : 1;
      prev = k;
      best = Math.max(best, run);
    }
    return best;
  } }),
  B({ id: 'midnight', group: 'rare', ring: 'gold', name: 'Midnight Oil', emoji: '🕯️', what: 'A brew between midnight and 4 am', count: (s) => count(s.brews, (c) => c.at.getHours() < 4) }),
  B({ id: 'hoarder', group: 'rare', ring: 'gold', name: 'Bean Hoarder', emoji: '🐿️', what: '5 bags open at once', need: 5, count: (s) => mostOpenAtOnce(s) }),
  B({ id: 'not-wasted', group: 'rare', ring: 'gold', name: 'Not a Bean Wasted', emoji: '⚖️', what: 'The last brew used exactly what was left in the bag', count: (s) =>
    count(s.bags, (b) => b.initialWeightG > 0 && Math.abs(b.remainingWeightG) < 0.5 && s.brews.some((c) => c.beanId === b.id)) }),

  // …exploring…
  B({ id: 'world-day', group: 'rare', ring: 'gold', name: 'Around the World in a Day', emoji: '🗺️', what: 'Coffee from 3 countries in one day', need: 3,
    count: (s) => perDayDistinct(s.cups, (c) => c.countries.map((k) => k.iso)) }),
  B({ id: 'methods-day', group: 'rare', ring: 'gold', name: 'Method in the Madness', emoji: '🌀', what: '3 different methods in one day', need: 3,
    count: (s) => perDayDistinct(s.cups, (c) => [c.method]) }),
  B({ id: 'cafes-day', group: 'rare', ring: 'gold', name: 'Café Hopper', emoji: '🦘', what: '3 cafés in one day', need: 3,
    count: (s) => perDayDistinct(s.out, (c) => (c.cafe ? [c.cafe] : [])) }),
  B({ id: 'first-sip', group: 'rare', ring: 'gold', name: 'Love at First Sip', emoji: '💌', what: 'Bought a bag you first tried at a café (To buy, then on the shelf)', count: (s) =>
    count(s.bags, (b) => s.out.some((c) => c.beanId === b.id) && s.brews.some((c) => c.beanId === b.id)) }),
  B({ id: 'peaberry', group: 'rare', ring: 'gold', name: 'Peas in a Pod', emoji: '🫛', what: 'A peaberry', count: (s) => count(s.cups, (c) => beanSays(c, /peaberry|\bpb\b/i)) }),
  B({ id: 'wild', group: 'rare', ring: 'gold', name: 'Into the Wild', emoji: '🌿', what: 'A wild or forest coffee', count: (s) => count(s.cups, (c) => beanSays(c, /\bwild\b|forest coffee/i)) }),
  B({ id: 'barrel', group: 'rare', ring: 'gold', name: 'Barrel of Laughs', emoji: '🛢️', what: 'A barrel-aged coffee', count: (s) => count(s.cups, (c) => beanSays(c, /barrel/i)) }),

  // …drinks…
  B({ id: 'drink:martini', group: 'rare', ring: 'gold', name: 'Shaken, Not Stirred', emoji: '🍸', what: 'An espresso martini', count: drinkIs(/espresso\s*martini/i) }),
  B({ id: 'drink:irish', group: 'rare', ring: 'gold', name: 'Luck of the Irish', emoji: '☘️', what: 'An Irish coffee', count: drinkIs(/irish\s*coffee/i) }),
  B({ id: 'drink:cascara', group: 'rare', ring: 'gold', name: 'Cherry on Top', emoji: '🍒', what: 'Cascara, tea made from coffee cherry husks', count: drinkIs(/cascara/i) }),

  // …and tasting.
  B({ id: 'note-perfect', group: 'rare', ring: 'gold', name: 'Note Perfect', emoji: '🎼', what: 'Found every one of the bag’s tasting notes in one cup', count: (s) => count(s.cups, (c) => {
    const bag = (c.bean?.roasterNotes ?? []).map((n) => n.toLowerCase());
    const found = new Set((c.tasting?.notes ?? []).map((n) => n.toLowerCase()));
    return bag.length >= 2 && bag.every((n) => found.has(n));
  }) }),
  B({ id: 'sweet-tooth', group: 'rare', ring: 'gold', name: 'Sweet Tooth', emoji: '🍬', what: 'A cup you scored 5 for sweetness', count: (s) => count(s.cups, (c) => c.tasting?.sweetness === 5) }),
  B({ id: 'barista-right', group: 'rare', ring: 'gold', name: 'bArIsta Was Right', emoji: '🤓', what: 'Followed bArIsta’s dial-in advice and rated the next brew higher', count: (s) => count(s.brews, (c, i) => {
    if (!c.brew?.advice || c.stars === undefined) return false;
    const next = s.brews.slice(i + 1).find((x) => x.beanId === c.beanId && x.method === c.method);
    return next?.stars !== undefined && next.stars > c.stars;
  }) }),

  // Habits
  B({ id: 'streak-7', group: 'habits', name: 'Bean Every Day', emoji: '📅', what: 'Coffee 7 days in a row', need: 7, count: (s) => longestStreak(s.days) }),
  B({ id: 'streak-30', group: 'habits', name: 'Grind Never Stops', emoji: '🔁', what: 'Coffee 30 days in a row', need: 30, count: (s) => longestStreak(s.days) }),
  B({ id: 'early', group: 'rare', ring: 'gold', name: 'Rise and Grind', emoji: '🌅', what: 'A brew before 6:30', count: (s) => count(s.brews, (c) => c.at.getHours() * 60 + c.at.getMinutes() < 390) }),
  B({ id: 'late', group: 'rare', ring: 'gold', name: 'Night Owl', emoji: '🦉', what: 'A brew after 21:00', count: (s) => count(s.brews, (c) => c.at.getHours() >= 21) }),
  B({ id: 'five-a-day', group: 'rare', ring: 'gold', name: 'Five a Day', emoji: '🍎', what: '5 coffees in one day', need: 5, count: (s) => maxPer(s.cups, (c) => dayKey(c.at)) }),
  B({ id: 'weekend', group: 'habits', name: 'Weekend Warrior', emoji: '🛡️', what: 'Coffee every Saturday and Sunday for 4 weekends running', need: 4, count: (s) => weekendRun(s.days) }),
];

export const levelOf = (def: BadgeDef, n: number) => (!def.levels || n < 5 ? 1 : Math.floor(n / 5) * 5);

export const badgeStates = (d: BadgeData): BadgeState[] => {
  const s = buildStats(d);
  return BADGES.map((def) => {
    const n = def.count(s);
    const unlocked = n >= (def.need ?? 1);
    const level = levelOf(def, n);
    return {
      def, count: n, unlocked, level,
      tier: def.ring ?? tierFor(def.levels ? (unlocked ? Math.max(level, 1) : 0) : def.need ?? 1),
      next: def.levels ? (n < 5 ? 5 : level + 5) : undefined,
    };
  });
};

/** What "seen" is stored as: a levelled badge counts as new again at each level. */
export const seenKey = (b: BadgeState) => (b.def.levels ? `${b.def.id}@${b.level}` : b.def.id);

/** Badges close to unlocking or levelling up, nearest first. Hidden ones are never given away. */
export const nextUp = (states: BadgeState[], n = 3) =>
  states
    .filter((b) => b.unlocked || !GROUPS.find((g) => g.key === b.def.group)?.hidden)
    .map((b) => {
      const target = b.unlocked ? b.next : b.def.need ?? 1;
      return target === undefined ? null : { b, left: target - b.count, target };
    })
    .filter((x): x is { b: BadgeState; left: number; target: number } => !!x && x.left > 0 && (x.b.unlocked || x.b.count > 0))
    .sort((a, z) => a.left / a.target - z.left / z.target || a.left - z.left)
    .slice(0, n);
