import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { GROUPS, badgeStates, nextUp, seenKey, type BadgeData, type BadgeState } from '../lib/badges';
import { COFFEE_COUNTRIES } from '../lib/origins';
import { Page, Section } from '../components/ui';
import { Icon } from '../components/Icon';

// ---- Shared bits (also used by the notice and The Daily Grind) ---------------

export const useBadgeData = (): BadgeData | undefined =>
  useLiveQuery(async () => {
    const [beans, brews, out, drinks] = await Promise.all([db.beans.toArray(), db.brews.toArray(), db.cafeTastings.toArray(), db.drinks.toArray()]);
    return { beans, brews, out, drinks };
  }, []);

const SEEN = 'brewlab:badges-seen';
/** Badges this device has already announced; null before the first look. */
export const loadSeen = (): Set<string> | null => {
  try {
    const raw = localStorage.getItem(SEEN);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
};
export const saveSeen = (keys: Iterable<string>) => {
  try { localStorage.setItem(SEEN, JSON.stringify([...keys])); } catch { /* private mode */ }
};

export const Coin = ({ b, size = 64, isNew }: { b: BadgeState; size?: number; isNew?: boolean }) => (
  <span className={`coin tier-${b.unlocked ? b.tier : 'locked'}`} style={{ width: size, height: size, fontSize: size * 0.46 }} aria-hidden="true">
    <span className="coin-face">{b.unlocked ? b.def.emoji : '?'}</span>
    {b.unlocked && b.def.levels && b.level > 1 && <span className="coin-level">×{b.level}</span>}
    {isNew && <span className="coin-new">New</span>}
  </span>
);

const progressText = (b: BadgeState) => {
  if (!b.unlocked) return `${b.count} of ${b.def.need ?? 1}`;
  if (b.def.levels && b.next) return `${b.count} so far · next level at ${b.next}`;
  return 'Earned';
};

// ---- New-badge pop-up ---------------------------------------------------------

/** "Level 3 · Silver", "Hidden find", or nothing for a plain one-off badge. */
const earnedLine = (b: BadgeState) => {
  if (b.def.group === 'rare') return 'Hidden find!';
  if (b.def.levels && b.level > 1) return `Level ${b.level}`;
  return '';
};

/**
 * When something new is earned, anywhere in the app, a sheet slides up listing
 * every badge just earned (like Untappd). The first time ever, it lists what
 * your log has already earned.
 */
export const BadgeNotice = () => {
  const data = useBadgeData();
  const { pathname } = useLocation();
  const [fresh, setFresh] = useState<{ first: boolean; list: BadgeState[] } | null>(null);

  useEffect(() => {
    if (!data || pathname === '/badges') return; // the page itself marks things seen
    const earned = badgeStates(data).filter((b) => b.unlocked);
    const keys = earned.map(seenKey);
    const seen = loadSeen();
    if (seen === null) {
      saveSeen(keys);
      if (earned.length) setFresh({ first: true, list: earned });
      return;
    }
    const list = earned.filter((b) => !seen.has(seenKey(b)));
    if (!list.length) return;
    saveSeen(new Set([...seen, ...keys]));
    // Hidden finds first, then the rest in badge order. Adds to anything still open.
    setFresh((prev) => {
      const all = [...(prev?.list ?? []), ...list.filter((b) => !prev?.list.some((p) => p.def.id === b.def.id))];
      return { first: prev?.first ?? false, list: all.sort((x, y) => Number(y.def.group === 'rare') - Number(x.def.group === 'rare')) };
    });
  }, [data, pathname]);

  if (!fresh || pathname === '/badges') return null;
  const close = () => setFresh(null);
  const n = fresh.list.length;
  const title = fresh.first
    ? `Your log has already earned ${n} badge${n === 1 ? '' : 's'}`
    : n === 1 ? (fresh.list[0].def.levels && fresh.list[0].level > 1 ? 'Level up!' : 'New badge!') : `${n} new badges!`;
  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet card earned-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="earned-title">🏅 {title}</div>
        <ul className="earned-list">
          {fresh.list.map((b) => (
            <li key={b.def.id}>
              <Coin b={b} size={48} />
              <div style={{ minWidth: 0 }}>
                <div className="strong">{b.def.name}{earnedLine(b) && <span className={`earned-tag${b.def.group === 'rare' ? ' rare' : ''}`}>{earnedLine(b)}</span>}</div>
                <div className="small muted">{b.def.what}</div>
              </div>
            </li>
          ))}
        </ul>
        <div className="row" style={{ gap: 8, width: '100%' }}>
          <Link to="/badges" className="btn soft" style={{ flex: 1 }} onClick={close}>See all badges</Link>
          <button type="button" className="btn primary" style={{ flex: 1 }} onClick={close}>Nice!</button>
        </div>
      </div>
    </div>
  );
};

// ---- The page ---------------------------------------------------------------

export const Badges = () => {
  const data = useBadgeData();
  const states = useMemo(() => (data ? badgeStates(data) : undefined), [data]);
  const [open, setOpen] = useState<BadgeState | undefined>();
  // What was new when the page opened; then everything counts as seen.
  const fresh = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!states) return;
    const seen = loadSeen() ?? new Set<string>();
    const earned = states.filter((b) => b.unlocked).map(seenKey);
    if (!fresh.current) fresh.current = new Set(earned.filter((k) => !seen.has(k)));
    saveSeen(new Set([...seen, ...earned]));
  }, [states]);

  if (!states) return <Page title="Bean There, Done That" back>{null}</Page>;
  const earned = states.filter((b) => b.unlocked);
  const hiddenGroups = new Set(GROUPS.filter((g) => g.hidden).map((g) => g.key));
  const hiddenLeft = states.filter((b) => hiddenGroups.has(b.def.group) && !b.unlocked).length;
  const up = nextUp(states, 3);
  const isNew = (b: BadgeState) => !!fresh.current?.has(seenKey(b));

  return (
    <Page title="Bean There, Done That" back>
      <div className="card badge-summary" style={{ marginTop: 8 }}>
        <div className="badge-count"><span className="num">{earned.length}</span><span className="small muted">badges earned</span></div>
        {up.length > 0 ? (
          <div className="stack" style={{ gap: 6, flex: 1, minWidth: 0 }}>
            <div className="label">Next up</div>
            {up.map(({ b, left }) => (
              <button key={b.def.id} type="button" className="next-up" onClick={() => setOpen(b)}>
                <span className="next-emoji" aria-hidden="true">{b.def.emoji}</span>
                <span className="ellipsis small" style={{ flex: 1, minWidth: 0 }}>{b.def.name}</span>
                <span className="tiny muted num">{left} to go</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="small muted" style={{ flex: 1 }}>Log a brew or a café cup and your first badges appear here.</div>
        )}
      </div>

      {GROUPS.map((g) => {
        const all = states.filter((b) => b.def.group === g.key);
        const got = all.filter((b) => b.unlocked);
        if (g.hidden && !got.length) return null;
        const shown = g.showLocked ? all : got;
        const stampCount = g.key === 'countries' ? got.filter((b) => b.def.id.startsWith('country:')).length : 0;
        return (
          <Section key={g.key} title={g.title} action={<span className="small muted num">{g.showLocked ? `${got.length} of ${all.length}` : `${got.length} earned`}</span>}>
            {g.key === 'countries' && (
              <div className="small muted" style={{ marginBottom: 8 }}>
                {stampCount} of {COFFEE_COUNTRIES.length} coffee countries stamped. <Link to="/map">See the bean map</Link>
              </div>
            )}
            {shown.length ? (
              <div className="badge-grid">
                {shown.map((b) => (
                  <button key={b.def.id} type="button" className={`badge-cell${b.unlocked ? '' : ' locked'}`} onClick={() => setOpen(b)}
                    aria-label={`${b.def.name}${b.unlocked ? '' : ', not earned yet'}`}>
                    <Coin b={b} isNew={isNew(b)} />
                    <span className="badge-name">{b.def.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="small muted">None yet: {g.key === 'varietals' ? 'add the varietal to your beans to start collecting.' : 'they appear as you log.'}</div>
            )}
          </Section>
        );
      })}

      {hiddenLeft > 0 && (
        <p className="small muted" style={{ textAlign: 'center', marginTop: 24 }}>
          🕵️ {hiddenLeft} hidden badge{hiddenLeft === 1 ? '' : 's'} still to find. Rare beans, special days, odd hours, curious drinks…
        </p>
      )}

      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(undefined)}>
          <div className="sheet card" role="dialog" aria-label={open.def.name} onClick={(e) => e.stopPropagation()}>
            <Coin b={open} size={96} />
            <h2 style={{ margin: '10px 0 2px' }}>{open.def.name}</h2>
            <div className="small">{open.def.what}</div>
            <div className="small muted" style={{ marginTop: 6 }}>{progressText(open)}</div>
            <button type="button" className="btn soft sm" style={{ marginTop: 14 }} onClick={() => setOpen(undefined)}>
              <Icon name="x" size={16} /> Close
            </button>
          </div>
        </div>
      )}
    </Page>
  );
};
