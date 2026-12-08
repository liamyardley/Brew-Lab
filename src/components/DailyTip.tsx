import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { dismissDaily, loadDaily, pickDaily, saveDaily, type DailyData, type Line } from '../lib/daily';
import { loadHistory } from '../lib/tips';
import { Icon } from './Icon';

/** The log, for working out a page's lines. */
export const useDailyData = (): DailyData | undefined =>
  useLiveQuery(async () => {
    const [beans, brews, out, brewers, grinders] = await Promise.all([
      db.beans.toArray(), db.brews.toArray(), db.cafeTastings.toArray(), db.brewers.toArray(), db.grinders.toArray(),
    ]);
    return { beans, brews, out, brewers, grinders, now: new Date() };
  }, []);

/** A page's line of the day, worked out from the log by `make` (one of the *Lines functions). */
export const DailyFor = ({ spot, make, sticky, style }: { spot: string; make: (d: DailyData) => Line[]; sticky?: boolean; style?: React.CSSProperties }) => {
  const d = useDailyData();
  const lines = useMemo(() => (d ? make(d) : undefined), [d, make]);
  return <DailyTip spot={spot} lines={lines} sticky={sticky} style={style} />;
};

/**
 * bArIsta's line of the day for one spot. It stays all day; ✕ rests it for a
 * month and shows the next. `sticky` keeps it above the nav bar as you scroll.
 */
export const DailyTip = ({ spot, lines, sticky, style }: { spot: string; lines?: Line[]; sticky?: boolean; style?: React.CSSProperties }) => {
  const [line, setLine] = useState<Line | null>(null);
  const [bump, setBump] = useState(0);
  const sig = useMemo(() => (lines ?? []).map((l) => l.key).join('|'), [lines]);

  useEffect(() => {
    if (!lines || !loadHistory().enabled) return setLine(null);
    const { line: l, state } = pickDaily(spot, lines, loadDaily());
    saveDaily(state);
    setLine(l);
    // Picks again when the candidates change or a line is dismissed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spot, sig, bump]);

  if (!line) return null;
  return (
    <div className={`tip-line${sticky ? ' tip-sticky' : ''}`} role="note" style={style}>
      <span className="tip-mark" aria-hidden="true">{line.kind === 'fact' ? '💡' : line.kind === 'idea' ? '🗺️' : '☕'}</span>
      <div className="tip-text small">
        <span className="tip-who">bArIsta</span> {line.kind === 'fact' ? `Did you know? ${line.text}` : line.text}
      </div>
      <button type="button" className="icon-btn sm" aria-label="Dismiss, show another" onClick={() => {
        saveDaily(dismissDaily(spot, line.key, loadDaily()));
        setBump((n) => n + 1);
      }}><Icon name="x" size={16} /></button>
    </div>
  );
};
