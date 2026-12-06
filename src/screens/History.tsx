import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteBrew, saveTasting } from '../lib/db';
import type { Bean, MethodKind, Tasting } from '../lib/types';
import type { BalanceKey } from '../lib/tasting';
import { averageBalance, describeIngredients, emptyTasting, hasTasting } from '../lib/tasting';
import { TastingEditor } from '../components/Tasting';
import { METHODS, METHOD_ORDER } from '../lib/profiles';
import { formatGrind } from '../lib/grind';
import { daysOffRoast, formatDuration, formatRatio, relativeDay, timeOfDay } from '../lib/util';
import { Empty, Page, Section, Segmented, useToast } from '../components/ui';
import { BrewRow, StagesSummary, useLookups } from '../components/shared';
import { ProfileGraph } from '../components/ProfileGraph';
import { Icon } from '../components/Icon';

const PAGE = 40;

export const History = () => {
  const [method, setMethod] = useState<MethodKind | undefined>();
  const [limit, setLimit] = useState(PAGE);
  const brews = useLiveQuery(async () => {
    const all = db.brews.orderBy('brewedAt').reverse();
    return (method ? all.filter((b) => b.method === method) : all).limit(limit + 1).toArray();
  }, [method, limit]);
  const lookups = useLookups();
  if (!brews || !lookups) return <Page title="History">{null}</Page>;

  const shown = brews.slice(0, limit);
  const groups: { day: string; items: typeof shown }[] = [];
  for (const b of shown) {
    const day = relativeDay(b.brewedAt);
    const g = groups[groups.length - 1];
    if (g && g.day === day) g.items.push(b);
    else groups.push({ day, items: [b] });
  }

  return (
    <Page title="History">
      <div style={{ marginTop: 6 }}>
        <Segmented options={METHOD_ORDER.map((m) => ({ value: m, label: METHODS[m].label }))} value={method} onChange={setMethod} allowNone />
      </div>
      {shown.length === 0 ? (
        <div style={{ marginTop: 16 }}>
          <Empty title={method ? `No ${METHODS[method].label.toLowerCase()} brews yet` : 'No brews yet'}>
            <Link to="/brew/new" className="btn primary">Log a brew</Link>
          </Empty>
        </div>
      ) : (
        groups.map((g) => (
          <Section key={g.day} title={g.day}>
            <div className="list">
              {g.items.map((b) => <BrewRow key={b.id} brew={b} lookups={lookups} showDate={false} />)}
            </div>
          </Section>
        ))
      )}
      {brews.length > limit && (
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
          <QuickTasting key={brew.id} brewId={brew.id} initial={brew.tasting} bean={bean} compare={beanAverage} />
        </div>
      </Section>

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

/** Rate straight from the brew page; every change is saved as you go. */
const QuickTasting = ({ brewId, initial, bean, compare }: {
  brewId: string; initial?: Tasting; bean?: Bean; compare?: Partial<Record<BalanceKey, number>>;
}) => {
  const [tasting, setTasting] = useState<Tasting>(initial ?? emptyTasting());
  const pending = useRef<Tasting | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const flush = () => {
    window.clearTimeout(timer.current);
    if (pending.current) {
      saveTasting(brewId, pending.current);
      pending.current = null;
    }
  };
  // Save whatever is still waiting if the page is left mid-debounce.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => flush, []);

  const change = (t: Tasting) => {
    setTasting(t);
    pending.current = t;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 250);
  };
  return <TastingEditor tasting={tasting} onChange={change} bean={bean} openDetail compare={compare} />;
};
