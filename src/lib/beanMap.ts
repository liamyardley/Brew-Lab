// Where your coffee comes from: counts per origin country and region, for the
// bean map. Pure functions over the stored lists.

import type { Bean, Brew, CafeTasting } from './types';
import { COFFEE_COUNTRIES, findCountries, findRegion, type CoffeeCountry, type CoffeeRegion } from './origins';

/** Bags of beans you have had (home and café), or every cup you logged. */
export type MapMode = 'beans' | 'cups';

/** Something counted on the map, linked back to where it came from. */
export interface MapItem {
  key: string;
  label: string;
  to: string;
  out: boolean;
  /** Part of a blend of several origins. */
  blend?: boolean;
}

export interface RegionCount {
  label: string;
  count: number;
  /** Known region with a pin; missing for regions typed that the map does not know. */
  region?: CoffeeRegion;
}

export interface CountryCount {
  country: CoffeeCountry;
  /** Bags or cups with any coffee from here, blends included. */
  count: number;
  /** How many of those were blends. */
  blends: number;
  /** Shade, 0–1: single origins count 1, a blend of n countries 1/n each, scaled to the top country. */
  share: number;
  regions: RegionCount[];
  /** Cups or beans with no region given. */
  noRegion: number;
  items: MapItem[];
}

export interface OriginSummary {
  countries: CountryCount[];
  max: number;
  /** Origins typed that are not coffee countries on the map (e.g. "Blend", "Hawaii"). */
  unmapped: { label: string; count: number }[];
}

/** Least shade for a country you have tried, so one bag still shows next to ten. */
export const MIN_SHADE = 0.15;
export const shade = (share: number) => (share > 0 ? Math.max(MIN_SHADE, share) : 0);

interface Hit { country?: string; region?: string; item: MapItem }

const hits = (mode: MapMode, beans: Bean[], brews: Brew[], out: CafeTasting[]): Hit[] => {
  const byId = new Map(beans.map((b) => [b.id, b]));
  const beanItem = (b: Bean): MapItem => ({ key: `bean-${b.id}`, label: [b.roaster, b.name].filter(Boolean).join(' · '), to: `/beans/${b.id}`, out: false });
  const outItem = (t: CafeTasting): MapItem => ({
    key: `out-${t.id}`,
    label: [t.bean?.roaster, t.bean?.name ?? t.drink, `at ${t.cafe}`].filter(Boolean).join(' · '),
    to: `/out/${t.id}`,
    out: true,
  });
  const list: Hit[] = [];

  if (mode === 'beans') {
    // Every bag that reached the shelf (not ones only on the to-buy list)…
    for (const b of beans) if (!b.wishlist) list.push({ country: b.originCountry, region: b.region, item: beanItem(b) });
    // …plus each different bean tasted at a café that is not one of yours.
    const seen = new Set<string>();
    for (const t of [...out].sort((a, b) => a.tastedAt.localeCompare(b.tastedAt))) {
      if (t.beanId && byId.has(t.beanId)) continue;
      const c = t.bean?.originCountry;
      if (!c) continue;
      const k = [t.bean?.roaster, t.bean?.name, c].map((x) => x?.trim().toLowerCase() ?? '').join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      list.push({ country: c, item: outItem(t) });
    }
  } else {
    for (const brew of brews) {
      const b = byId.get(brew.beanId);
      if (b) list.push({ country: b.originCountry, region: b.region, item: { ...beanItem(b), key: `brew-${brew.id}` } });
    }
    for (const t of out) {
      const b = t.beanId ? byId.get(t.beanId) : undefined;
      list.push({ country: b?.originCountry ?? t.bean?.originCountry, region: b?.region, item: outItem(t) });
    }
  }
  return list;
};

export const summariseOrigins = (mode: MapMode, beans: Bean[], brews: Brew[], out: CafeTasting[]): OriginSummary => {
  type Entry = { country: CoffeeCountry; count: number; weight: number; blends: number; regions: Map<string, RegionCount>; noRegion: number; items: Map<string, MapItem> };
  const per = new Map<string, Entry>();
  const unmapped = new Map<string, { label: string; count: number }>();

  for (const h of hits(mode, beans, brews, out)) {
    const typed = h.country?.trim();
    if (!typed) continue;
    const found = findCountries(typed);
    if (!found.length) {
      const k = typed.toLowerCase();
      unmapped.set(k, { label: unmapped.get(k)?.label ?? typed, count: (unmapped.get(k)?.count ?? 0) + 1 });
      continue;
    }
    // A blend counts for each of its countries, but only shades by its share.
    const blend = found.length > 1;
    for (const country of found) {
      const e = per.get(country.iso) ?? { country, count: 0, weight: 0, blends: 0, regions: new Map(), noRegion: 0, items: new Map() };
      e.count++;
      e.weight += 1 / found.length;
      if (blend) e.blends++;
      e.items.set(h.item.to, blend ? { ...h.item, blend: true } : h.item);
      // A blend's region belongs to whichever country knows it.
      const typedRegion = h.region?.trim();
      const known = typedRegion ? findRegion(country, typedRegion) : undefined;
      if (typedRegion && (!blend || known)) {
        const k = (known?.name ?? typedRegion).toLowerCase();
        const r = e.regions.get(k) ?? { label: known?.name ?? typedRegion, count: 0, region: known };
        r.count++;
        e.regions.set(k, r);
      } else {
        e.noRegion++;
      }
      per.set(country.iso, e);
    }
  }

  const max = Math.max(0, ...[...per.values()].map((e) => e.weight));
  const countries = [...per.values()]
    .map((e) => ({
      country: e.country,
      count: e.count,
      blends: e.blends,
      share: max ? e.weight / max : 0,
      regions: [...e.regions.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      noRegion: e.noRegion,
      items: [...e.items.values()],
    }))
    .sort((a, b) => b.share - a.share || b.count - a.count || a.country.name.localeCompare(b.country.name));
  return { countries, max, unmapped: [...unmapped.values()].sort((a, b) => b.count - a.count) };
};
export const countryByIso = (iso?: string) => COFFEE_COUNTRIES.find((c) => c.iso === iso);
