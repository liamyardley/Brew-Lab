// Three-tier tasting: quick enjoyment + bottleneck, food-anchored balance
// sliders, and flavour notes. Everything is optional.

import type { Bottleneck, DrinkAssembly, Tasting } from './types';

export interface BottleneckDef {
  value: Bottleneck;
  label: string;
  /** One-line nudge for next time. */
  hint: string;
}

export const BOTTLENECKS: BottleneckDef[] = [
  { value: 'spot_on', label: 'Spot on', hint: 'The brew was right — any missing beans are down to the coffee, not the recipe.' },
  { value: 'too_sour', label: 'Too sour / sharp', hint: 'Usually under-extracted: try finer, hotter or a longer ratio.' },
  { value: 'too_bitter', label: 'Too bitter / dry', hint: 'Usually over-extracted: try coarser, cooler or a shorter ratio.' },
  { value: 'too_weak', label: 'Too weak / thin', hint: 'Try more coffee for the same water, or a finer grind.' },
  { value: 'too_heavy', label: 'Too heavy / muddy', hint: 'Try a little less coffee, a coarser grind, or a cleaner filter.' },
];

export const bottleneckLabel = (b?: Bottleneck) => BOTTLENECKS.find((x) => x.value === b)?.label;

export type BalanceKey = 'aroma' | 'acidity' | 'sweetness' | 'body' | 'bitterness';

export interface BalanceDef {
  key: BalanceKey;
  label: string;
  /** Short name for the radar's axis. */
  short: string;
  /** Anchor foods at 1, 2, 3, 4 and 5. */
  anchors: [string, string, string, string, string];
}

/** In radar order, clockwise from the top. */
export const BALANCE: BalanceDef[] = [
  { key: 'aroma', label: 'Aroma', short: 'Aroma', anchors: ['Glass of water', 'Weak black tea', 'Warm toast', 'Fresh orange peel', 'Freshly ground beans'] },
  { key: 'acidity', label: 'Acidity / brightness', short: 'Acidity', anchors: ['Creamy milk', 'Ripe banana', 'Juicy mandarin', 'Crisp green apple', 'Fresh lemon juice'] },
  { key: 'sweetness', label: 'Sweetness', short: 'Sweetness', anchors: ['Rice cake', 'Raw carrot', 'Ripe pear', 'Medjool date', 'Honey'] },
  { key: 'body', label: 'Body / mouthfeel', short: 'Body', anchors: ['Herbal tea', 'Semi-skimmed milk', 'Whole milk', 'Melted ice cream', 'Heavy syrup'] },
  { key: 'bitterness', label: 'Bitterness / roast', short: 'Bitterness', anchors: ['Sweet caramel', 'Milk chocolate', '70% dark chocolate', 'Strong black tea', 'Burnt toast'] },
];

export const hasBalance = (t?: Tasting): boolean => !!t && BALANCE.some((b) => t[b.key] !== undefined);

/** "Juicy mandarin" for 3, "Juicy mandarin → Crisp green apple" for 3.5. */
export const anchorFor = (def: BalanceDef, v: number): string => {
  const lo = Math.floor(v);
  if (v === lo) return def.anchors[lo - 1];
  return `${def.anchors[lo - 1]} → ${def.anchors[lo]}`;
};

export const emptyTasting = (): Tasting => ({ notes: [] });

export const hasTasting = (t?: Tasting): boolean =>
  !!t && (t.stars !== undefined || !!t.bottleneck || hasBalance(t) || t.notes.length > 0);

/** Drop an all-empty tasting so brews without one stay clean. */
export const normaliseTasting = (t?: Tasting): Tasting | undefined => (hasTasting(t) ? { ...t!, notes: [...new Set(t!.notes)] } : undefined);

export const hasDrink = (d?: DrinkAssembly): boolean =>
  !!d && (!!d.name?.trim() || d.ingredients.some((i) => i.item.trim()) || !!d.notes?.trim());

export const normaliseDrink = (d?: DrinkAssembly): DrinkAssembly | undefined => {
  if (!hasDrink(d)) return undefined;
  return {
    ...d!,
    name: d!.name?.trim() || undefined,
    notes: d!.notes?.trim() || undefined,
    ingredients: d!.ingredients
      .filter((i) => i.item.trim())
      .map((i) => ({ ...i, item: i.item.trim(), amount: i.amount?.trim() || undefined })),
  };
};

/** "120 ml Tonic water + 15 g Cherry syrup" */
export const describeIngredients = (d: DrinkAssembly): string =>
  d.ingredients.map((i) => (i.amount ? `${i.amount} ${i.item}` : i.item)).join(' + ');

/** Case-insensitive union, keeping the first spelling seen. */
export const mergeNotes = (existing: string[], add: string[]): string[] => {
  const seen = new Set(existing.map((n) => n.toLowerCase()));
  const out = [...existing];
  for (const n of add) {
    if (!seen.has(n.toLowerCase())) {
      seen.add(n.toLowerCase());
      out.push(n);
    }
  }
  return out;
};

/** Average of each taste-profile axis across tastings; axes nobody rated stay unset. */
export const averageBalance = (list: (Tasting | undefined)[]): Partial<Record<BalanceKey, number>> => {
  const out: Partial<Record<BalanceKey, number>> = {};
  for (const b of BALANCE) {
    const vals = list.map((t) => t?.[b.key]).filter((v): v is number => v !== undefined);
    if (vals.length) out[b.key] = Math.round((vals.reduce((x, y) => x + y, 0) / vals.length) * 10) / 10;
  }
  return out;
};
