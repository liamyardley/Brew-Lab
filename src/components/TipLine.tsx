import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import type { MethodKind } from '../lib/types';
import { loadHistory, recordDismissed, saveHistory, tipForBrew, type Tip } from '../lib/tips';
import { Icon } from './Icon';

/**
 * bArIsta's one-line tip on the new brew form. The tip is chosen once per
 * bean and method (so it doesn't change as you type) and remembered as shown.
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
  const key = beanId ? `${beanId}|${method}` : '';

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

  if (!tip || gone) return null;
  const dismiss = () => {
    saveHistory(recordDismissed(loadHistory(), tip));
    setGone(true);
  };
  return (
    <div className="tip-line" role="note">
      <span className="tip-mark" aria-hidden="true">{tip.kind === 'fact' ? '💡' : '☕'}</span>
      <div className="tip-text small"><span className="tip-who">bArIsta</span> {tip.text}</div>
      <button type="button" className="icon-btn sm" aria-label="Dismiss tip" onClick={dismiss}><Icon name="x" size={16} /></button>
    </div>
  );
};
