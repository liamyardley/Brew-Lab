import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import type { MethodKind } from '../lib/types';
import { loadHistory, recordDismissed, saveHistory, tipForBrew, type Tip } from '../lib/tips';
import { beanFacts, generalFacts } from '../lib/facts';
import { dismissDaily, loadDaily, pickDaily, saveDaily, type Line } from '../lib/daily';
import { Icon } from './Icon';

/**
 * bArIsta's line on the new brew form. A tip is chosen once per bean and
 * method (so it doesn't change as you type) and remembered as shown. When no
 * tip is due, or it's dismissed, a fact of the day about the bean (or coffee
 * in general) takes its place, so bArIsta always has something to say.
 */
export const TipLine = ({ beanId, method, brewerId, grinderId }: {
  beanId?: string; method: MethodKind; brewerId?: string; grinderId?: string;
}) => {
  const data = useLiveQuery(async () => {
    const [beans, brews, brewers, grinders, out] = await Promise.all([
      db.beans.toArray(), db.brews.toArray(), db.brewers.toArray(), db.grinders.toArray(), db.cafeTastings.toArray(),
    ]);
    return { beans, brews, brewers, grinders, out };
  }, []);
  const picked = useRef(new Map<string, Tip | null>());
  const [tip, setTip] = useState<Tip | null>(null);
  const [gone, setGone] = useState(false);
  const [fact, setFact] = useState<Line | null>(null);
  const [factBump, setFactBump] = useState(0);
  const key = beanId ? `${beanId}|${method}` : '';
  const enabled = loadHistory().enabled;

  useEffect(() => {
    if (!key || !data) return setTip(null);
    if (picked.current.has(key)) return setTip(picked.current.get(key)!);
    const bean = data.beans.find((b) => b.id === beanId);
    if (!bean) return setTip(null);
    const { tip: t, history } = tipForBrew({
      now: new Date(), method, bean,
      brewer: data.brewers.find((b) => b.id === brewerId),
      grinder: data.grinders.find((g) => g.id === grinderId),
      ...data,
    }, loadHistory());
    picked.current.set(key, t);
    saveHistory(history);
    setGone(false);
    setTip(t);
    // Brewer and grinder only shape the first pick for this bean and method.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, data]);

  // The fallback: today's fact about this bean, or about coffee.
  const needFact = enabled && !!data && (!tip || gone);
  useEffect(() => {
    if (!needFact || !data) return setFact(null);
    const bean = data.beans.find((b) => b.id === beanId);
    // Facts about this bean come first ("mine"); general ones once those are used up.
    const lines: Line[] = [
      ...(bean ? beanFacts(bean) : []).map((f) => ({ ...f, kind: 'mine' as const })),
      ...generalFacts().map((f) => ({ ...f, kind: 'fact' as const })),
    ];
    const { line, state } = pickDaily('brew-form', lines, loadDaily());
    saveDaily(state);
    setFact(line);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needFact, beanId, factBump, !!data]);

  if (!enabled) return null;
  const showTip = tip && !gone;
  const line = showTip ? { text: tip.text, isFact: tip.kind === 'fact' } : fact ? { text: `Did you know? ${fact.text}`, isFact: true } : null;
  if (!line) return null;
  const dismiss = () => {
    if (showTip) {
      saveHistory(recordDismissed(loadHistory(), tip));
      setGone(true);
    } else if (fact) {
      saveDaily(dismissDaily('brew-form', fact.key, loadDaily()));
      setFactBump((n) => n + 1);
    }
  };
  return (
    <div className="tip-line" role="note">
      <span className="tip-mark themed" aria-hidden="true">{line.isFact ? '📖' : '☕'}</span>
      <div className="tip-text small"><span className="tip-who">bArIsta</span> {line.text}</div>
      <button type="button" className="icon-btn sm" aria-label="Dismiss, show another" onClick={dismiss}><Icon name="x" size={16} /></button>
    </div>
  );
};
