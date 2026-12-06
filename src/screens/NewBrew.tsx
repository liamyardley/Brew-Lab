import { useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, recentBrews } from '../lib/db';
import type { MethodKind } from '../lib/types';
import { METHODS, METHOD_ORDER } from '../lib/profiles';
import { Page, Section } from '../components/ui';
import { BrewRow, useLookups } from '../components/shared';
import { Icon, MethodIcon } from '../components/Icon';

/** Step 1: what are you brewing? */
export const NewBrew = () => {
  const [params] = useSearchParams();
  const brewers = useLiveQuery(() => db.brewers.filter((b) => b.isActive).toArray(), []);
  if (!brewers) return <Page title="New brew">{null}</Page>;
  const qs = params.toString() ? `?${params.toString()}` : '';
  const owned = (m: MethodKind) => brewers.filter((b) => b.method === m);
  const order = [...METHOD_ORDER].sort((a, b) => Number(owned(b).length > 0) - Number(owned(a).length > 0));
  return (
    <Page title="New brew">
      <div className="stack" style={{ marginTop: 8 }}>
        {order.map((m) => {
          const mine = owned(m);
          return (
            <Link key={m} to={`/brew/new/${m}${qs}`} className="card card-link method-tile">
              <span className="method-icon"><MethodIcon method={m} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="strong">{METHODS[m].label}</div>
                <div className="small muted ellipsis">{mine.length ? mine.map((b) => b.name).join(', ') : METHODS[m].blurb}</div>
              </div>
              <span className="muted"><Icon name="chev" size={18} /></span>
            </Link>
          );
        })}
        <Link to="/out/new" className="card card-link method-tile">
          <span className="method-icon cafe"><Icon name="cafe" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="strong">Tasting out</div>
            <div className="small muted ellipsis">A coffee at a café: where, what and how it tasted</div>
          </div>
          <span className="muted"><Icon name="chev" size={18} /></span>
        </Link>
      </div>
    </Page>
  );
};

/** Step 2: start from one of your recent brews of this method, or fresh. */
export const StartFrom = () => {
  const { method = 'espresso' } = useParams() as { method: MethodKind };
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const brews = useLiveQuery(() => recentBrews(8, method), [method]);
  const lookups = useLookups();

  const extra = (() => {
    const p = new URLSearchParams(params);
    return p.toString() ? `&${p.toString()}` : '';
  })();
  const fresh = `/brew/form?method=${method}${extra}`;

  // Nothing to start from yet: go straight to the form.
  useEffect(() => {
    if (brews && brews.length === 0) navigate(fresh, { replace: true });
  }, [brews, fresh, navigate]);

  if (!brews || !lookups || brews.length === 0) return <Page title={METHODS[method].label} back="/brew/new">{null}</Page>;

  return (
    <Page title={METHODS[method].label} back="/brew/new">
      <Link to={fresh} className="btn soft big block" style={{ marginTop: 8 }}>
        <Icon name="plus" /> Start fresh
      </Link>
      <Section title="Or start from a recent brew">
        <div className="list">
          {brews.map((b) => (
            <BrewRow key={b.id} brew={b} lookups={lookups} href={`/brew/form?from=${b.id}${extra}`} />
          ))}
        </div>
        <p className="hint" style={{ marginTop: 8 }}>Everything is copied — change just what you are tweaking today.</p>
      </Section>
    </Page>
  );
};
