// Draws the bean map once, at development time, into src/data/bean-map.json:
// SVG path strings for each panel of the coffee belt, already projected and
// clipped, plus pin positions for the known regions. The app then needs no
// map library and no network at all.
//
// Run: npm run build:map   (only needed when origins.ts or the panels change)

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import { presimplify, quantile, simplify } from 'topojson-simplify';
import { COFFEE_COUNTRIES, PANELS } from '../src/lib/origins.ts';

const require = createRequire(import.meta.url);
// Simplified on the topology, so neighbouring borders stay matched.
// KEEP is roughly the share of points kept: 0.25 gives ~105 KB (about a
// third of that gzipped) and keeps small countries like Rwanda recognisable
// when zoomed in. 0.15 made them blocky.
const KEEP = Number(process.env.KEEP ?? 0.25);
const raw = presimplify(JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8')));
const world = simplify(raw, quantile(raw, KEEP)) as never as { objects: { countries: never } };
const countries = (feature(world, world.objects.countries) as unknown as { features: { id?: string; properties: { name: string } }[] }).features;

const W = 340;
const round = (n: number) => Math.round(n * 10) / 10;
const coffee = new Map(COFFEE_COUNTRIES.map((c) => [c.iso, c]));

const missing = COFFEE_COUNTRIES.filter((c) => !countries.some((f) => f.id === c.iso));
if (missing.length) throw new Error(`Not in the world map: ${missing.map((c) => `${c.name} (${c.iso})`).join(', ')}`);

const out: Record<string, unknown> = {};
for (const p of PANELS) {
  const [w, s, e, n] = p.bbox;
  const corners = { type: 'MultiPoint' as const, coordinates: [[w, s], [e, s], [e, n], [w, n]] };
  const proj = geoMercator().fitWidth(W, corners);
  const [[, top], [, bottom]] = geoPath(proj).bounds(corners);
  const H = Math.round(bottom - top);
  proj.fitExtent([[0, 0], [W, H]], corners).clipExtent([[0, 0], [W, H]]);
  const path = geoPath(proj).digits(1);

  const land: string[] = [];
  const shapes: Record<string, { d: string; box: number[] }> = {};
  for (const f of countries) {
    const c = f.id ? coffee.get(f.id) : undefined;
    const d = path(f as never);
    if (!d) continue;
    if (c && c.panel === p.key) {
      const [[x0, y0], [x1, y1]] = path.bounds(f as never);
      shapes[c.iso] = { d, box: [x0, y0, x1, y1].map(round) };
    } else {
      land.push(d);
    }
  }
  const pins: Record<string, { name: string; x: number; y: number }[]> = {};
  for (const c of COFFEE_COUNTRIES.filter((x) => x.panel === p.key)) {
    if (!shapes[c.iso]) throw new Error(`${c.name} falls outside the ${p.label} panel`);
    pins[c.iso] = c.regions.map((r) => {
      const [x, y] = proj([r.lng, r.lat])!;
      return { name: r.name, x: round(x), y: round(y) };
    });
  }
  out[p.key] = { w: W, h: H, land: land.join(''), countries: shapes, pins };
}

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
const file = new URL('../src/data/bean-map.json', import.meta.url);
const json = JSON.stringify(out);
writeFileSync(file, json);
console.log(`bean-map.json: ${(json.length / 1024).toFixed(0)} KB, ${COFFEE_COUNTRIES.length} countries`);
