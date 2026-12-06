import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import type { Bean, Brew, Brewer, CafeTasting, Grinder } from '../lib/types';
import { describeCafeBean } from '../lib/cafe';
import { METHODS, describeStages } from '../lib/profiles';
import { formatGrind } from '../lib/grind';
import { daysOffRoast, formatDuration, formatRatio, relativeDay, timeOfDay } from '../lib/util';
import { Icon, MethodIcon } from './Icon';
import { BeansInline } from './Tasting';
import { bottleneckLabel, hasBalance } from '../lib/tasting';
import { Radar } from './Radar';

export interface Lookups {
  beans: Map<string, Bean>;
  brewers: Map<string, Brewer>;
  grinders: Map<string, Grinder>;
}

/** Everything needed to label a brew, kept live. */
export const useLookups = (): Lookups | undefined =>
  useLiveQuery(async () => {
    const [beans, brewers, grinders] = await Promise.all([db.beans.toArray(), db.brewers.toArray(), db.grinders.toArray()]);
    return {
      beans: new Map(beans.map((b) => [b.id, b])),
      brewers: new Map(brewers.map((b) => [b.id, b])),
      grinders: new Map(grinders.map((g) => [g.id, g])),
    };
  }, []);

export const beanLabel = (b?: Bean) => (b ? `${b.name}` : 'Unknown bean');

/** One-line summary of the numbers: "18g → 36g · 1:2.0 · 3.4 dial · 0:28". */
export const brewNumbers = (brew: Brew, grinder?: Grinder): string => {
  const parts = [`${brew.doseG}g → ${brew.outG}g`];
  const r = formatRatio(brew.doseG, brew.outG);
  if (r) parts.push(r);
  if (brew.grindSetting !== undefined) parts.push(formatGrind(grinder?.scale, brew.grindSetting));
  if (brew.totalTimeS) parts.push(formatDuration(brew.totalTimeS));
  return parts.join(' · ');
};

export const BrewRow = ({ brew, lookups, onAgain, showDate = true, href }: {
  brew: Brew; lookups: Lookups; onAgain?: (b: Brew) => void; showDate?: boolean; href?: string;
}) => {
  const bean = lookups.beans.get(brew.beanId);
  const brewer = lookups.brewers.get(brew.brewerId);
  const grinder = brew.grinderId ? lookups.grinders.get(brew.grinderId) : undefined;
  return (
    <div className="list-item" style={{ alignItems: 'stretch' }}>
      <Link to={href ?? `/brews/${brew.id}`} className="row grow" style={{ textDecoration: 'none', minWidth: 0, alignItems: 'flex-start' }}>
        <span className="method-icon" style={{ width: 38, height: 38 }}><MethodIcon method={brew.method} size={20} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="strong ellipsis">{beanLabel(bean)}{brew.drink?.name ? <span className="muted" style={{ fontWeight: 500 }}> · {brew.drink.name}</span> : null}</div>
          <div className="small muted ellipsis">
            {brewer?.name ?? METHODS[brew.method].label}
            {brew.profileName ? ` · ${brew.profileName}` : ''}
          </div>
          <div className="small num ellipsis">{brewNumbers(brew, grinder)}</div>
          {(brew.tasting?.stars !== undefined || brew.tasting?.bottleneck) && (
            <div className="row" style={{ gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              <BeansInline value={brew.tasting?.stars} size={22} />
              {brew.tasting?.bottleneck && <span className={`bottleneck-badge ${brew.tasting.bottleneck}`}>{bottleneckLabel(brew.tasting.bottleneck)}</span>}
            </div>
          )}
          {showDate && <div className="tiny muted">{relativeDay(brew.brewedAt)} · {timeOfDay(brew.brewedAt)}</div>}
        </div>
        {hasBalance(brew.tasting) && (
          <span className="row-radar" aria-hidden="true"><Radar values={brew.tasting!} mini size={64} /></span>
        )}
      </Link>
      {onAgain && (
        <button className="btn soft sm" style={{ alignSelf: 'center' }} onClick={() => onAgain(brew)} aria-label="Brew again">
          <Icon name="repeat" size={16} /> Again
        </button>
      )}
    </div>
  );
};

export const BeanCard = ({ bean, to }: { bean: Bean; to: string }) => {
  const days = daysOffRoast(bean.roastDate);
  const left = Math.max(0, bean.remainingWeightG);
  const pct = bean.initialWeightG > 0 ? Math.min(100, (left / bean.initialWeightG) * 100) : 0;
  const low = left < 40;
  return (
    <Link to={to} className="card card-link stack" style={{ gap: 8 }}>
      <div className="row">
        <div className="grow">
          <div className="strong ellipsis">{bean.name}</div>
          <div className="small muted ellipsis">{[bean.roaster, bean.originCountry, bean.process].filter(Boolean).join(' · ')}</div>
        </div>
        {days !== null && <span className="badge accent">{days}d off roast</span>}
      </div>
      <div className={`meter${low ? ' low' : ''}`}><span style={{ width: `${pct}%` }} /></div>
      <div className="row tiny muted">
        <span className="num">{Math.round(left)}g left of {bean.initialWeightG}g</span>
        {low && <span className="badge warn">Running low</span>}
      </div>
    </Link>
  );
};

export const StagesSummary = ({ brew }: { brew: Pick<Brew, 'stages'> }) =>
  brew.stages.length ? <span>{describeStages(brew.stages)}</span> : <span className="muted">No profile</span>;

/** A coffee tasted out, as a list row: drink and café, the bean, the rating. */
export const CafeRow = ({ item, lookups, showDate = true, showCafe = true }: {
  item: CafeTasting; lookups?: Lookups; showDate?: boolean; showCafe?: boolean;
}) => {
  const linked = item.beanId ? lookups?.beans.get(item.beanId) : undefined;
  const bean = linked ? `${linked.roaster} · ${linked.name}` : describeCafeBean(item.bean);
  const drink = item.drink ?? METHODS[item.method].label;
  return (
    <Link to={`/out/${item.id}`} className="list-item" style={{ alignItems: 'flex-start' }}>
      <span className="method-icon cafe" style={{ width: 38, height: 38 }}><Icon name="cafe" size={20} /></span>
      <div className="grow" style={{ minWidth: 0, flex: 1 }}>
        <div className="strong ellipsis">{drink}{showCafe && <span className="muted" style={{ fontWeight: 500 }}> · {item.cafe}</span>}</div>
        <div className="small muted ellipsis">{bean || 'Bean not noted'}</div>
        {item.tasting?.stars !== undefined && (
          <div className="row" style={{ gap: 8, marginTop: 4 }}><BeansInline value={item.tasting.stars} size={22} /></div>
        )}
        {showDate && <div className="tiny muted">{relativeDay(item.tastedAt)} · {timeOfDay(item.tastedAt)}</div>}
      </div>
      {hasBalance(item.tasting) && (
        <span className="row-radar" aria-hidden="true"><Radar values={item.tasting!} mini size={64} /></span>
      )}
    </Link>
  );
};
