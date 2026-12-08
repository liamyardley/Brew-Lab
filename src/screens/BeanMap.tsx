import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { PANELS, type PanelKey } from '../lib/origins';
import { countryByIso, shade, summariseOrigins, type CountryCount, type MapMode, type OriginSummary } from '../lib/beanMap';
import { Empty, Page, Section, Segmented } from '../components/ui';
import { DataTable } from '../components/Charts';
import { Icon } from '../components/Icon';
import { DailyFor } from '../components/DailyTip';
import { countryLines, mapLines } from '../lib/daily';

// The bean map: coffee-belt countries shaded by how much of your coffee came
// from each, one colour from pale (least) to full (your most). Tap a country
// for its regions.

interface PanelData {
  w: number;
  h: number;
  land: string;
  countries: Record<string, { d: string; box: [number, number, number, number] }>;
  pins: Record<string, { name: string; x: number; y: number }[]>;
  /** Boxes for places drawn at their own scale, e.g. Hawaii on the Americas map. */
  insets?: { label: string; x: number; y: number; w: number; h: number }[];
}
type MapData = Record<PanelKey, PanelData>;

/** The drawn map is a separate, lazily loaded chunk (~75 KB), cached for offline use. */
let cache: MapData | undefined;
const useMapData = () => {
  const [data, setData] = useState<MapData | undefined>(cache);
  useEffect(() => {
    if (cache) return;
    import('../data/bean-map.json').then((m) => {
      cache = m.default as unknown as MapData;
      setData(cache);
    });
  }, []);
  return data;
};

const MODES: { value: MapMode; label: string }[] = [
  { value: 'beans', label: 'Bags of beans' },
  { value: 'cups', label: 'Cups' },
];

const unit = (mode: MapMode, n: number) => (mode === 'beans' ? `${n} bean${n === 1 ? '' : 's'}` : `${n} cup${n === 1 ? '' : 's'}`);

/** Accent mixed into the land colour: 0 is plain land, 1 is full accent. */
const tint = (s: number) => (s > 0 ? `color-mix(in srgb, var(--graph) ${Math.round(s * 100)}%, var(--surface-2))` : undefined);

const useOrigins = (mode: MapMode): OriginSummary | undefined => {
  const beans = useLiveQuery(() => db.beans.toArray(), []);
  const brews = useLiveQuery(() => db.brews.toArray(), []);
  const out = useLiveQuery(() => db.cafeTastings.toArray(), []);
  return useMemo(() => (beans && brews && out ? summariseOrigins(mode, beans, brews, out) : undefined), [mode, beans, brews, out]);
};

const useMode = () => {
  const [params, setParams] = useSearchParams();
  const mode: MapMode = params.get('by') === 'cups' ? 'cups' : 'beans';
  const setMode = (m: MapMode) => {
    const next = new URLSearchParams(params);
    if (m === 'cups') next.set('by', 'cups'); else next.delete('by');
    setParams(next, { replace: true });
  };
  return { mode, setMode, params, setParams };
};

/** Every country's outline, drawn last and on top of all the fills. */
const Borders = ({ p }: { p: PanelData }) => (
  <g className="map-borders" aria-hidden="true">
    <path d={p.land} />
    {Object.entries(p.countries).map(([k, c]) => <path key={k} d={c.d} />)}
  </g>
);

/** Small boxes for places drawn apart from the main map, such as Hawaii. */
const Insets = ({ p }: { p: PanelData }) => (
  <>
    {(p.insets ?? []).map((i) => (
      <g key={i.label} aria-hidden="true">
        <rect x={i.x} y={i.y} width={i.w} height={i.h} rx={4} className="map-inset" />
        <text x={i.x + 4} y={i.y + 9} className="map-inset-label">{i.label}</text>
      </g>
    ))}
  </>
);

/**
 * Label pins without overlaps: biggest count first, try right, left, above,
 * below; a label with no free spot is left off (the list below has it).
 */
const placeLabels = (pins: { x: number; y: number; text: string; weight: number }[], u: number) => {
  const fs = 11 * u;
  const boxes: [number, number, number, number][] = pins.map((p) => [p.x - 7 * u, p.y - 7 * u, p.x + 7 * u, p.y + 7 * u]);
  const hit = (b: [number, number, number, number]) => boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const out: { x: number; y: number; text: string; anchor: 'start' | 'end' | 'middle' }[] = [];
  for (const p of [...pins].sort((a, b) => b.weight - a.weight)) {
    const w = p.text.length * fs * 0.56;
    const h = fs * 1.2;
    const gap = 9 * u;
    const tries: { x: number; y: number; anchor: 'start' | 'end' | 'middle'; box: [number, number, number, number] }[] = [
      { x: p.x + gap, y: p.y, anchor: 'start', box: [p.x + gap, p.y - h / 2, p.x + gap + w, p.y + h / 2] },
      { x: p.x - gap, y: p.y, anchor: 'end', box: [p.x - gap - w, p.y - h / 2, p.x - gap, p.y + h / 2] },
      { x: p.x, y: p.y - gap - h / 2, anchor: 'middle', box: [p.x - w / 2, p.y - gap - h, p.x + w / 2, p.y - gap] },
      { x: p.x, y: p.y + gap + h / 2, anchor: 'middle', box: [p.x - w / 2, p.y + gap, p.x + w / 2, p.y + gap + h] },
    ];
    const free = tries.find((t) => !hit(t.box));
    if (!free) continue;
    boxes.push(free.box);
    out.push({ x: free.x, y: free.y, text: p.text, anchor: free.anchor });
  }
  return out;
};

const Legend =({ top, mode }: { top?: CountryCount; mode: MapMode }) =>
  top ? (
    <div className="map-legend tiny muted">
      <span>Fewer</span>
      <span className="map-ramp" aria-hidden="true" />
      <span>Most: {top.country.name}, {unit(mode, top.count)}</span>
    </div>
  ) : null;

export const BeanMap = () => {
  const navigate = useNavigate();
  const data = useMapData();
  const { mode, setMode, params, setParams } = useMode();
  const origins = useOrigins(mode);
  const counts = useMemo(() => new Map(origins?.countries.map((c) => [c.country.iso, c]) ?? []), [origins]);

  const perPanel = (k: PanelKey) => origins?.countries.filter((c) => c.country.panel === k).reduce((a, c) => a + c.count, 0) ?? 0;
  const busiest = [...PANELS].sort((a, b) => perPanel(b.key) - perPanel(a.key))[0].key;
  const panel = (PANELS.find((p) => p.key === params.get('panel'))?.key ?? busiest) as PanelKey;
  const setPanel = (k: PanelKey) => {
    const next = new URLSearchParams(params);
    next.set('panel', k);
    setParams(next, { replace: true });
  };
  const open = (iso: string) => navigate({ pathname: `/map/${iso}`, search: mode === 'cups' ? '?by=cups' : '' });

  if (!origins) return <Page title="Bean map" back>{null}</Page>;
  const p = data?.[panel];
  const empty = origins.countries.length === 0;

  return (
    <Page title="Bean map" back>
      <div className="stack" style={{ gap: 8, marginTop: 6 }}>
        <Segmented options={MODES} value={mode} onChange={(v) => v && setMode(v)} />
        <Segmented
          options={PANELS.map((x) => ({ value: x.key, label: perPanel(x.key) ? `${x.label} · ${perPanel(x.key)}` : x.label }))}
          value={panel}
          onChange={(v) => v && setPanel(v)}
        />
      </div>

      <div className="card" style={{ marginTop: 12, padding: 10 }}>
        {p ? (
          <svg viewBox={`0 0 ${p.w} ${p.h}`} className="map-svg" role="img"
            aria-label={`Map of ${PANELS.find((x) => x.key === panel)!.label}: ${origins.countries.filter((c) => c.country.panel === panel).map((c) => `${c.country.name} ${c.count}`).join(', ') || 'nothing yet'}`}>
            <Insets p={p} />
            <path d={p.land} className="map-land" />
            {/* Fills first… */}
            {Object.entries(p.countries).map(([iso, c]) => {
              const s = counts.get(iso);
              const name = countryByIso(iso)!.name;
              return (
                <path key={iso} d={c.d} className={`map-country${s ? ' tried' : ''}`} style={{ fill: tint(shade(s?.share ?? 0)) }} onClick={() => open(iso)}>
                  <title>{s ? `${name}: ${unit(mode, s.count)}` : `${name}: none yet`}</title>
                </path>
              );
            })}
            {/* …then every border on top, so a neighbour never hides a shared edge. */}
            <Borders p={p} />
          </svg>
        ) : (
          <div className="map-loading small muted">Drawing the map…</div>
        )}
        <Legend top={origins.countries[0]} mode={mode} />
      </div>
      <DailyFor spot="map" make={mapLines} style={{ marginTop: 12 }} />

      {empty ? (
        <div style={{ marginTop: 14 }}>
          <Empty title="No origins yet">
            <p>Add the country to your beans (under Origin details) and they fill in here. Café coffees count too when you note the bean’s origin.</p>
            <Link to="/beans" className="btn primary">Your beans</Link>
          </Empty>
        </div>
      ) : (
        <Section title={mode === 'beans' ? 'Beans by country' : 'Cups by country'}>
          <div className="stack">
            <div className="list">
              {origins.countries.map((c) => (
                <Link key={c.country.iso} to={{ pathname: `/map/${c.country.iso}`, search: mode === 'cups' ? '?by=cups' : '' }} className="list-item map-row">
                  <span className="map-swatch" style={{ background: tint(shade(c.share)) }} />
                  <span className="ellipsis" style={{ flex: 1, minWidth: 0 }}>
                    {c.country.name}
                    {c.blends > 0 && <span className="tiny muted"> · {c.blends === c.count ? 'in blends' : `${c.blends} in a blend`}</span>}
                  </span>
                  <span className="num strong">{c.count}</span>
                  <Icon name="chev" size={16} />
                </Link>
              ))}
            </div>
            {origins.unmapped.length > 0 && (
              <div className="tiny muted">
                Not on the map: {origins.unmapped.map((u) => `${u.label} (${u.count})`).join(', ')}.
              </div>
            )}
            {origins.countries.some((c) => c.blends) && (
              <div className="tiny muted">A blend counts for each of its countries, but shades each one less: half each for a two-country blend.</div>
            )}
            <DataTable head={['Country', mode === 'beans' ? 'Beans' : 'Cups', 'In blends', 'Shade']} rows={origins.countries.map((c) => [c.country.name, c.count, c.blends, `${Math.round(c.share * 100)}%`])} />
          </div>
        </Section>
      )}
    </Page>
  );
};

/** One country, zoomed in: your regions as labelled pins, other known regions as faint dots. */
export const CountryMap = () => {
  const { iso } = useParams();
  const data = useMapData();
  const { mode, setMode } = useMode();
  const origins = useOrigins(mode);
  const country = countryByIso(iso);
  if (!country) return <Page title="Bean map" back>{<Empty title="Not a coffee country on the map" />}</Page>;
  if (!origins) return <Page title={country.name} back>{null}</Page>;

  const s = origins.countries.find((c) => c.country.iso === country.iso);
  const p = data?.[country.panel];
  const shape = p?.countries[country.iso];
  const yours = new Map(s?.regions.filter((r) => r.region).map((r) => [r.region!.name, r]) ?? []);

  // Frame the country with some neighbours around it, at least a phone-ish 4:3.
  let vb = '';
  let unitPx = 1;
  if (shape) {
    const [x0, y0, x1, y1] = shape.box;
    let w = Math.max(x1 - x0, 22);
    let h = Math.max(y1 - y0, 16);
    w *= 1.35; h *= 1.35;
    if (w / h < 4 / 3) w = (h * 4) / 3; else h = (w * 3) / 4;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    vb = `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
    unitPx = w / 340;
  }

  return (
    <Page title={country.name} back>
      <div style={{ marginTop: 6 }}>
        <Segmented options={MODES} value={mode} onChange={(v) => v && setMode(v)} />
      </div>
      <div className="card" style={{ marginTop: 12, padding: 10 }}>
        {p && shape ? (
          <svg viewBox={vb} className="map-svg zoomed" role="img" aria-label={`${country.name}${s ? `: ${unit(mode, s.count)}` : ''}`}>
            <Insets p={p} />
            <path d={p.land} className="map-land" />
            {Object.entries(p.countries).map(([k, c]) => (
              <path key={k} d={c.d} className={k === country.iso ? 'map-country focus' : 'map-land'} />
            ))}
            <Borders p={p} />
            <path d={shape.d} className="map-focus-outline" />
            {(p.pins[country.iso] ?? []).filter((pin) => !yours.has(pin.name)).map((pin) => (
              <circle key={pin.name} cx={pin.x} cy={pin.y} r={3.5 * unitPx} className="map-pin other"><title>{pin.name}</title></circle>
            ))}
            {(p.pins[country.iso] ?? []).filter((pin) => yours.has(pin.name)).map((pin) => (
              <circle key={pin.name} cx={pin.x} cy={pin.y} r={6 * unitPx} className="map-pin"><title>{pin.name}</title></circle>
            ))}
            {placeLabels((p.pins[country.iso] ?? []).filter((pin) => yours.has(pin.name)).map((pin) => ({ ...pin, text: `${pin.name} · ${yours.get(pin.name)!.count}`, weight: yours.get(pin.name)!.count })), unitPx).map((l) => (
              <text key={l.text} x={l.x} y={l.y} textAnchor={l.anchor} dominantBaseline="middle" className="map-pin-label" style={{ fontSize: 11 * unitPx, strokeWidth: 3 * unitPx }}>
                {l.text}
              </text>
            ))}
          </svg>
        ) : (
          <div className="map-loading small muted">Drawing the map…</div>
        )}
        {country.regions.length > 0 && (
          <div className="chart-key tiny muted" style={{ marginTop: 6 }}>
            <span><i className="map-key" /> your regions</span>
            <span><i className="map-key other" /> other coffee regions</span>
          </div>
        )}
      </div>
      <DailyFor spot={`country:${country.iso}`} make={() => countryLines(country)} style={{ marginTop: 12 }} />

      {!s ? (
        <div style={{ marginTop: 14 }}>
          <Empty title={`No ${country.name} coffee yet`}>
            {country.regions.length > 0 && <p>Regions to look out for: {country.regions.map((r) => r.name).join(', ')}.</p>}
          </Empty>
        </div>
      ) : (
        <>
          <Section title="Regions">
            {s.regions.length === 0 ? (
              <div className="card small muted">No regions noted yet. Add one to a bean (Origin details) to see it pinned.</div>
            ) : (
              <div className="list">
                {s.regions.map((r) => (
                  <div key={r.label} className="list-item">
                    <Icon name="pin" size={16} />
                    <span className="ellipsis" style={{ flex: 1, minWidth: 0 }}>{r.label}{!r.region && <span className="tiny muted"> · not pinned</span>}</span>
                    <span className="num strong">{r.count}</span>
                  </div>
                ))}
                {s.noRegion > 0 && (
                  <div className="list-item muted"><span style={{ width: 16 }} /><span style={{ flex: 1 }}>Region not noted</span><span className="num">{s.noRegion}</span></div>
                )}
              </div>
            )}
          </Section>
          <Section title={mode === 'beans' ? 'Beans' : 'Where the cups came from'}>
            <div className="list">
              {s.items.map((it) => (
                <Link key={it.key} to={it.to} className="list-item">
                  <Icon name={it.out ? 'cafe' : 'bean'} size={18} />
                  <span className="ellipsis" style={{ flex: 1, minWidth: 0 }}>{it.label}{it.blend && <span className="badge" style={{ marginLeft: 6 }}>blend</span>}</span>
                  <Icon name="chev" size={16} />
                </Link>
              ))}
            </div>
          </Section>
        </>
      )}
    </Page>
  );
};
