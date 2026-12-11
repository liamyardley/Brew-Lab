import { Fragment, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteBrew, saveTasting } from '../lib/db';
import type { Brew, CafeTasting, MethodKind } from '../lib/types';
import { averageBalance, describeIngredients, hasTasting } from '../lib/tasting';
import { TEXTURES } from '../lib/drinkMenu';
import { EditableTasting } from '../components/Tasting';
import { METHODS, METHOD_ORDER } from '../lib/profiles';
import { formatGrind } from '../lib/grind';
import { daysOffRoast, formatDuration, formatRatio, relativeDay, timeOfDay } from '../lib/util';
import { Empty, Page, Section, Segmented, useToast } from '../components/ui';
import { BrewRow, CafeRow, StagesSummary, useLookups } from '../components/shared';
import { ProfileGraph } from '../components/ProfileGraph';
import { Icon } from '../components/Icon';
import { DialInCard } from '../components/BrewAdvice';
import { DailyFor } from '../components/DailyTip';
import { historyLines } from '../lib/daily';

const PAGE = 40;

type Filter = MethodKind | 'out';
type Entry = { kind: 'brew'; at: string; brew: Brew } | { kind: 'out'; at: string; item: CafeTasting };

export const History = () => {
  const [filter, setFilter] = useState<Filter | undefined>();
  const [limit, setLimit] = useState(PAGE);
  const entries = useLiveQuery(async (): Promise<Entry[]> => {
    const method = filter && filter !== 'out' ? filter : undefined;
    const brews = filter === 'out' ? [] : await (method
      ? db.brews.orderBy('brewedAt').reverse().filter((b) => b.method === method)
      : db.brews.orderBy('brewedAt').reverse()).limit(limit + 1).toArray();
    const out = await (method
      ? db.cafeTastings.orderBy('tastedAt').reverse().filter((c) => c.method === method)
      : db.cafeTastings.orderBy('tastedAt').reverse()).limit(limit + 1).toArray();
    return [
      ...brews.map((brew): Entry => ({ kind: 'brew', at: brew.brewedAt, brew })),
      ...out.map((item): Entry => ({ kind: 'out', at: item.tastedAt, item })),
    ].sort((a, b) => b.at.localeCompare(a.at));
  }, [filter, limit]);
  const lookups = useLookups();
  if (!entries || !lookups) return <Page title="History">{null}</Page>;

  const shown = entries.slice(0, limit);
  const groups: { day: string; items: Entry[] }[] = [];
  for (const e of shown) {
    const day = relativeDay(e.at);
    const g = groups[groups.length - 1];
    if (g && g.day === day) g.items.push(e);
    else groups.push({ day, items: [e] });
  }
  const options: { value: Filter; label: string }[] = [
    ...METHOD_ORDER.map((m) => ({ value: m as Filter, label: METHODS[m].label })),
    { value: 'out', label: 'Out' },
  ];

  return (
    <Page
      title="History"
      actions={<>
        <Link to="/cafes" className="icon-btn" aria-label="Cafés"><Icon name="cafe" /></Link>
        <Link to="/insights" className="icon-btn" aria-label="The Daily Grind (your stats)"><Icon name="chart" /></Link>
      </>}
    >
      <DailyFor spot="history" make={historyLines} style={{ marginTop: 6 }} />
      <div style={{ marginTop: 10 }}>
        <Segmented options={options} value={filter} onChange={setFilter} allowNone />
      </div>
      {shown.length === 0 ? (
        <div style={{ marginTop: 16 }}>
          {filter === 'out' ? (
            <Empty title="No café tastings yet"><Link to="/out/new" className="btn primary">Tasting out</Link></Empty>
          ) : (
            <Empty title={filter ? `No ${METHODS[filter].label.toLowerCase()} brews yet` : 'No brews yet'}>
              <Link to="/brew/new" className="btn primary">Log a brew</Link>
            </Empty>
          )}
        </div>
      ) : (
        groups.map((g) => (
          <Section key={g.day} title={g.day}>
            <div className="list">
              {g.items.map((e) => e.kind === 'brew'
                ? <BrewRow key={e.brew.id} brew={e.brew} lookups={lookups} showDate={false} />
                : <CafeRow key={e.item.id} item={e.item} lookups={lookups} showDate={false} />)}
            </div>
          </Section>
        ))
      )}
      {entries.length > limit && (
        <button className="btn block" style={{ marginTop: 16 }} onClick={() => setLimit(limit + PAGE)}>Show more</button>
      )}
    </Page>
  );
};

export const BrewDetail = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const brew = useLiveQuery(async () => (await db.brews.get(id)) ?? null, [id]);
  const lookups = useLookups();
  // This bean's average taste profile from its other brews, drawn faintly behind this cup's.
  const beanAverage = useLiveQuery(async () => {
    if (!brew) return undefined;
    const others = (await db.brews.where('beanId').equals(brew.beanId).toArray()).filter((b) => b.id !== brew.id);
    const avg = averageBalance(others.map((b) => b.tasting));
    return Object.keys(avg).length ? avg : undefined;
  }, [brew?.id, brew?.beanId]);
  if (brew === undefined || !lookups) return <Page title="Brew" back>{null}</Page>;
  if (brew === null) return <Page title="Brew" back="/brews"><Empty title="Brew not found" /></Page>;

  const bean = lookups.beans.get(brew.beanId);
  const brewer = lookups.brewers.get(brew.brewerId);
  const grinder = brew.grinderId ? lookups.grinders.get(brew.grinderId) : undefined;
  const meta = METHODS[brew.method];
  const days = daysOffRoast(bean?.roastDate, brew.brewedAt);

  const rows: [string, React.ReactNode][] = [
    ['Brewer', brewer?.name ?? '—'],
    ['Grinder', grinder ? `${grinder.name}` : 'None'],
    ...(grinder && brew.grindSetting !== undefined ? [['Grind', formatGrind(grinder.scale, brew.grindSetting)] as [string, string]] : []),
    ...(brew.waterTempC !== undefined ? [['Water temp', `${brew.waterTempC}°C`] as [string, string]] : []),
    ...(brew.totalTimeS ? [[brew.method === 'espresso' ? 'Shot time' : 'Total time', formatDuration(brew.totalTimeS)] as [string, string]] : []),
    ...(days !== null ? [['Days off roast', `${days}`] as [string, string]] : []),
  ];

  const remove = async () => {
    if (!confirm(`Delete this brew? ${brew.doseG}g goes back on the bag.`)) return;
    await deleteBrew(brew.id);
    toast('Brew deleted');
    navigate('/brews', { replace: true });
  };

  return (
    <Page
      title={bean?.name ?? 'Brew'}
      back
      actions={<Link to={`/brews/${brew.id}/edit`} className="icon-btn" aria-label="Edit brew"><Icon name="edit" /></Link>}
    >
      <div className="muted small" style={{ marginTop: -4 }}>
        {meta.label} · {relativeDay(brew.brewedAt)} at {timeOfDay(brew.brewedAt)}
        {bean && <> · <Link to={`/beans/${bean.id}`}>{bean.roaster}</Link></>}
      </div>

      <div className="card grid-3" style={{ marginTop: 14 }}>
        <div className="stat"><span className="v">{brew.doseG}g</span><span className="k">Dose</span></div>
        <div className="stat"><span className="v">{brew.outG}g</span><span className="k">{meta.outLabel}</span></div>
        <div className="stat"><span className="v">{formatRatio(brew.doseG, brew.outG) ?? '—'}</span><span className="k">Ratio</span></div>
      </div>

      <Section title={hasTasting(brew.tasting) ? 'Taste' : 'How was it?'}>
        <div className="card">
          <EditableTasting key={brew.id} initial={brew.tasting} save={(t) => saveTasting(brew.id, t)} bean={bean} compare={beanAverage} />
        </div>
      </Section>

      <div style={{ marginTop: 12 }}><DialInCard brew={brew} /></div>

      <Link to={`/brew/form?from=${brew.id}`} className="btn primary big block" style={{ marginTop: 14 }}>
        <Icon name="repeat" /> Brew again
      </Link>

      <Section title="Settings">
        <dl className="card kv">
          {rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
        </dl>
      </Section>

      {brew.stages.length > 0 && (
        <Section title={brew.profileName ?? 'Profile'}>
          <div className="card stack">
            <ProfileGraph method={brew.method} stages={brew.stages} />
            <div className="small"><StagesSummary brew={brew} /></div>
          </div>
        </Section>
      )}

      {brew.drink && (
        <Section title={brew.drink.name ?? 'Drink'}>
          <div className="card stack" style={{ gap: 6 }}>
            <div>{describeIngredients(brew.drink)}</div>
            {(brew.drink.milk || brew.drink.milkTexture) && (
              <div className="small"><span className="muted">Milk:</span> {[brew.drink.milk, TEXTURES.find((t) => t.key === brew.drink!.milkTexture)?.label.toLowerCase()].filter(Boolean).join(', ')}</div>
            )}
            {brew.drink.notes && <div className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{brew.drink.notes}</div>}
          </div>
        </Section>
      )}

      {brew.notes && (
        <Section title="Notes">
          <div className="card" style={{ whiteSpace: 'pre-wrap' }}>{brew.notes}</div>
        </Section>
      )}

      <Section>
        <button className="btn danger" onClick={remove}><Icon name="trash" size={18} /> Delete brew</button>
      </Section>
    </Page>
  );
};
