import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import type { MethodKind } from '../lib/types';
import {
  AXES, DIMENSIONS, LOVED, bottleneckCounts, busiestMethod, correlation, describeCorrelation, filterCups, flavourStats,
  mean, profileGaps, profileSplit, rankBy, rated, ratingTrend, scatter, spotOnRate, sweetSpot, toCups,
  type Axis, type Dimension, type Period, type Scope,
} from '../lib/insights';
import { BALANCE } from '../lib/tasting';
import { summariseOrigins } from '../lib/beanMap';
import { summariseCafes } from '../lib/cafe';
import { TopCafes } from './Cafe';
import { Coin, useBadgeData } from './Badges';
import { badgeStates, nextUp } from '../lib/badges';
import { METHODS, METHOD_ORDER } from '../lib/profiles';
import { formatGrind } from '../lib/grind';
import { formatDuration } from '../lib/util';
import { Empty, Page, Section, Segmented } from '../components/ui';
import { useLookups } from '../components/shared';
import { Radar } from '../components/Radar';
import { BarRows, DataTable, ScatterChart, TrendChart } from '../components/Charts';
import { Icon } from '../components/Icon';

const PERIODS: { value: string; label: string }[] = [
  { value: '30', label: '30 days' },
  { value: '90', label: '3 months' },
  { value: '365', label: 'Year' },
  { value: 'all', label: 'All time' },
];

const SCOPES: { value: Scope; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'home', label: 'Home' },
  { value: 'out', label: 'Out' },
  ...METHOD_ORDER.map((m) => ({ value: m as Scope, label: METHODS[m].label })),
];

const cups = (n: number) => `${n} cup${n === 1 ? '' : 's'}`;

/** Shown to the user as "The Daily Grind"; the code keeps the name Insights. */
export const Insights = () => {
  const lookups = useLookups();
  const brews = useLiveQuery(() => db.brews.toArray(), []);
  const out = useLiveQuery(() => db.cafeTastings.toArray(), []);
  const [period, setPeriod] = useState<string>('all');
  const [scope, setScope] = useState<Scope>('all');
  const [dim, setDim] = useState<Dimension>('origin');
  const [axis, setAxis] = useState<Axis>('ratio');
  const [dialMethod, setDialMethod] = useState<MethodKind | undefined>();

  const all = useMemo(() => (brews && out && lookups ? toCups(brews, out, lookups) : undefined), [brews, out, lookups]);
  if (!all || !lookups) return <Page title="The Daily Grind" back>{null}</Page>;

  const list = filterCups(all, scope, period === 'all' ? 'all' : (Number(period) as Period));
  const r = rated(list);
  const avg = mean(r.map((c) => c.stars));
  const spotOn = spotOnRate(list);
  const beansTried = new Set(list.map((c) => (c.beanId ?? `${c.roaster}|${c.bean}`).toLowerCase()).filter((k) => k !== '|' && k !== 'undefined|undefined')).size;

  const trend = ratingTrend(list);
  const split = profileSplit(list);
  const gaps = profileGaps(split.loved, split.rest);
  const dimsWithData = DIMENSIONS.filter((d) => rankBy(list, d.value).length > 0);
  // Open on the first breakdown that has something in it.
  const shownDim = dimsWithData.some((d) => d.value === dim) ? dim : dimsWithData[0]?.value ?? dim;
  const ranked = rankBy(list, shownDim);
  const flavours = flavourStats(list);
  // Origins of the cups in this view, as on the bean map's "Cups" setting.
  const ids = new Set(list.map((c) => c.id));
  const origins = summariseOrigins('cups', [...lookups.beans.values()], (brews ?? []).filter((b) => ids.has(b.id)), (out ?? []).filter((t) => ids.has(t.id)));
  const misses = bottleneckCounts(list);

  const method = dialMethod ?? (scope !== 'all' && scope !== 'home' && scope !== 'out' ? scope : busiestMethod(list));
  const dial = method ? scatter(list, method, axis) : { points: [] };
  const grinder = dial.grinderId ? lookups.grinders.get(dial.grinderId) : undefined;
  const axisDef = AXES.find((a) => a.value === axis)!;
  const fmtAxis = (a: Axis) => (v: number): string => {
    if (a === 'ratio') return `1:${v.toFixed(1)}`;
    if (a === 'grind') return formatGrind(grinder?.scale, v);
    if (a === 'timeS') return formatDuration(v);
    return `${nice(v)}${AXES.find((x) => x.value === a)!.unit}`;
  };
  const spot = method ? sweetSpot(list, method) : null;
  const spotGrinder = spot?.grinderId ? lookups.grinders.get(spot.grinderId) : undefined;

  const filters = (
    <div className="stack" style={{ gap: 8, marginTop: 6 }}>
      <Segmented options={SCOPES} value={scope} onChange={(v) => { setScope(v ?? 'all'); setDialMethod(undefined); }} />
      <Segmented options={PERIODS} value={period} onChange={(v) => setPeriod(v ?? 'all')} />
    </div>
  );

  if (all.length === 0) {
    return (
      <Page title="The Daily Grind" back>
        <div style={{ marginTop: 8 }}>
          <Empty title="Nothing to analyse yet">
            <p>Log and rate a few brews (or café coffees) and patterns show up here: what you rate highest, how you are improving, and where your sweet spot is.</p>
            <Link to="/brew/new" className="btn primary">Log a brew</Link>
          </Empty>
        </div>
      </Page>
    );
  }

  return (
    <Page title="The Daily Grind" back>
      {filters}

      <BadgesCard />

      <div className="card stat-grid" style={{ marginTop: 14 }}>
        <div className="stat"><span className="v">{list.length}</span><span className="k">Cups</span></div>
        <div className="stat"><span className="v">{avg?.toFixed(1) ?? '—'}</span><span className="k">Avg rating</span></div>
        <div className="stat"><span className="v">{spotOn === null ? '—' : `${spotOn}%`}</span><span className="k">Spot on</span></div>
        <div className="stat"><span className="v">{beansTried}</span><span className="k">Beans</span></div>
      </div>
      {r.length < list.length && (
        <div className="hint" style={{ marginTop: 6 }}>{r.length} of {cups(list.length)} rated. Ratings drive most of what follows.</div>
      )}

      {list.length === 0 ? (
        <div style={{ marginTop: 16 }}><Empty title="Nothing in this view">Try a longer period or a different filter.</Empty></div>
      ) : (
        <>
          <Section title="Rating over time">
            <div className="card">
              {trend.length >= 2 ? (
                <>
                  <TrendChart points={trend} />
                  <DataTable head={['Date', 'Cup', 'Rating', 'Avg of last 5']} rows={[...trend].reverse().map((p) => [new Date(p.at).toLocaleDateString('en-GB'), p.label, p.stars, p.rolling.toFixed(1)])} />
                </>
              ) : (
                <div className="small muted">Rate at least two cups to see a trend.</div>
              )}
            </div>
          </Section>

          <Section title="What you rate highest">
            <div className="card stack">
              <Segmented options={(dimsWithData.length ? dimsWithData : DIMENSIONS.slice(0, 3)).map((d) => ({ value: d.value, label: d.label }))} value={shownDim} onChange={(v) => v && setDim(v)} />
              {ranked.length ? (
                <>
                  <BarRows rows={ranked.slice(0, 8).map((x) => ({ key: x.label, label: x.label, v: x.avg, n: x.n }))} max={5} value={(v) => v.toFixed(1)} note={(n) => `· ${n}`} />
                  <div className="tiny muted">Average beans out of 5 · number of rated cups.{ranked.length > 8 ? ` Top 8 of ${ranked.length}.` : ''}</div>
                </>
              ) : (
                <div className="small muted">Rate a few cups and fill in the bean details (origin, process, roaster) to compare them.</div>
              )}
            </div>
          </Section>

          <Section title="What you love in a cup">
            <div className="card stack" style={{ gap: 6 }}>
              {split.nLoved > 0 ? (
                <>
                  <Radar values={split.loved} compare={split.nRest ? split.rest : undefined} />
                  <div className="tiny muted" style={{ textAlign: 'center' }}>
                    Solid shape: cups you gave {LOVED}+ beans ({split.nLoved}).{split.nRest ? ` Dashed: the rest (${split.nRest}).` : ''}
                  </div>
                  {gaps.length > 0 && (
                    <div className="small">
                      Your favourites have {gaps.slice(0, 2).map((g) => `${g.diff > 0 ? 'more' : 'less'} ${BALANCE.find((b) => b.key === g.key)!.short.toLowerCase()}`).join(' and ')} than the rest.
                    </div>
                  )}
                </>
              ) : (
                <div className="small muted">Give a cup {LOVED} or more beans and set its taste profile to see what your favourites have in common.</div>
              )}
            </div>
          </Section>

          <Section title="Dial-in">
            <div className="card stack">
              <Segmented
                options={METHOD_ORDER.filter((m) => rated(list).some((c) => c.kind === 'brew' && c.method === m)).map((m) => ({ value: m, label: METHODS[m].label }))}
                value={method}
                onChange={(v) => v && setDialMethod(v)}
              />
              {method ? (
                <>
                  <Segmented options={AXES.map((a) => ({ value: a.value, label: a.label }))} value={axis} onChange={(v) => v && setAxis(v)} />
                  {dial.points.length >= 2 ? (
                    <>
                      <ScatterChart points={dial.points} xLabel={axisDef.label} format={fmtAxis(axis)} />
                      <div className="small">{describeCorrelation(correlation(dial.points), dial.points.length, axisDef.label)}</div>
                      {axis === 'grind' && grinder && <div className="tiny muted">Grind on the {grinder.name} only, so settings compare like for like.</div>}
                      <DataTable head={[axisDef.label, 'Rating']} rows={[...dial.points].sort((a, b) => a.x - b.x).map((p) => [fmtAxis(axis)(p.x), p.y])} />
                    </>
                  ) : (
                    <div className="small muted">Rate at least two {METHODS[method].label.toLowerCase()} brews with a {axisDef.label.toLowerCase()} recorded to plot this.</div>
                  )}
                  {spot && spot.ranges.length > 0 && (
                    <div className="sweet-spot">
                      <div className="label">Your {METHODS[method].label.toLowerCase()} sweet spot · {spot.n} brews rated {LOVED}+</div>
                      <dl className="kv" style={{ margin: 0 }}>
                        {spot.ranges.map((g) => {
                          const f = g.axis === 'grind' ? (v: number) => formatGrind(spotGrinder?.scale, v) : fmtAxis(g.axis);
                          return (
                            <div key={g.axis} style={{ display: 'contents' }}>
                              <dt>{AXES.find((a) => a.value === g.axis)!.label}{g.axis === 'grind' && spotGrinder ? ` (${spotGrinder.name})` : ''}</dt>
                              <dd className="num">{g.min === g.max ? f(g.min) : `${f(g.min)} – ${f(g.max)}`}</dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  )}
                </>
              ) : (
                <div className="small muted">Rate a few home brews to see how your settings relate to taste.</div>
              )}
            </div>
          </Section>

          {misses.length > 0 && (
            <Section title="How your brews land">
              <div className="card stack">
                <BarRows rows={misses.map((m) => ({ key: m.value, label: m.label, v: m.count }))} max={Math.max(...misses.map((m) => m.count))} value={(v) => `${v}`} />
                {misses[0].value !== 'spot_on' && (
                  <div className="small">{misses[0].label} is your most common miss.</div>
                )}
              </div>
            </Section>
          )}

          <Section title="Where your coffee is from" action={<Link to="/map" className="small muted">Bean map</Link>}>
            <Link to="/map" className="card stack" style={{ textDecoration: 'none', color: 'inherit' }}>
              {origins.countries.length ? (
                <>
                  <BarRows
                    rows={origins.countries.slice(0, 5).map((c) => ({ key: c.country.iso, label: c.country.name, v: c.count }))}
                    max={origins.max}
                    value={(v) => cups(v)}
                  />
                  <div className="small row" style={{ gap: 6, color: 'var(--accent)' }}>
                    <Icon name="globe" size={16} /> {origins.countries.length} {origins.countries.length === 1 ? 'country' : 'countries'} · open the bean map
                  </div>
                </>
              ) : (
                <div className="small muted">Add the origin country to your beans to see where your coffee comes from, on a map.</div>
              )}
            </Link>
          </Section>

          {flavours.families.length > 0 && (
            <Section title="Flavours you find">
              <div className="card stack">
                <BarRows
                  rows={flavours.families.map((f) => ({ key: f.name, label: f.name, v: f.count, colour: f.colour }))}
                  max={Math.max(...flavours.families.map((f) => f.count))}
                  value={(v) => cups(v)}
                  dot
                />
                <div className="label" style={{ marginTop: 4 }}>Most found notes</div>
                <div className="tags">
                  {flavours.notes.slice(0, 12).map((n) => (
                    <span key={n.note} className="tag">
                      {n.colour && <span className="dot" style={{ background: n.colour, marginRight: 6 }} />}
                      {n.note}<span className="muted" style={{ marginLeft: 4 }}>×{n.count}</span>
                    </span>
                  ))}
                </div>
              </div>
            </Section>
          )}

          {scope !== 'home' && list.some((c) => c.kind === 'out') && (
            <Section title="Your top cafés" action={<Link to="/cafes" className="small muted">All cafés</Link>}>
              <TopCafes cafes={summariseCafes((out ?? []).filter((t) => ids.has(t.id)))} />
            </Section>
          )}
        </>
      )}
    </Page>
  );
};

/** A way into the badges: how many, and the most recent few as coins. */
const BadgesCard = () => {
  const data = useBadgeData();
  const states = useMemo(() => (data ? badgeStates(data) : undefined), [data]);
  if (!states) return null;
  const earned = states.filter((b) => b.unlocked);
  const up = nextUp(states, 1)[0];
  return (
    <Link to="/badges" className="card badges-card" style={{ marginTop: 14 }}>
      <div className="badges-card-coins">
        {(earned.length ? earned.slice(-4).reverse() : states.filter((b) => b.def.group === 'cups').slice(0, 3)).map((b) => <Coin key={b.def.id} b={b} size={40} />)}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="strong">Bean There, Done That</div>
        <div className="small muted ellipsis">
          {earned.length} badge{earned.length === 1 ? '' : 's'}{up ? ` · next: ${up.b.def.name}, ${up.left} to go` : ''}
        </div>
      </div>
      <Icon name="chev" size={18} />
    </Link>
  );
};

const nice = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);
