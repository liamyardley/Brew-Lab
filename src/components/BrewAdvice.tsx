import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveAdvice } from '../lib/db';
import { getKey } from '../lib/barista';
import { canAdvise, dialIn, startingRecipe, type AdviceInput, type StartingRecipe } from '../lib/advice';
import { formatGrind } from '../lib/grind';
import { formatDuration } from '../lib/util';
import { AiError } from '../lib/scan';
import { supportMail } from '../config';
import type { Brew, Grinder, MethodKind, NextSettings, ReasonKey, Reasons } from '../lib/types';
import { METHODS } from '../lib/profiles';

/** Everything bArIsta needs to know, loaded once. */
const useAdviceData = () =>
  useLiveQuery(async () => {
    const [beans, brews, brewers, grinders, profiles] = await Promise.all([
      db.beans.toArray(), db.brews.toArray(), db.brewers.toArray(), db.grinders.toArray(), db.profiles.toArray(),
    ]);
    return { beans, brews, brewers, grinders, profiles };
  }, []);

const message = (e: unknown) => (e instanceof AiError || e instanceof Error ? e.message : 'Something went wrong. Try again.');
const cost = (c?: number) => (c ? <span className="muted num"> · cost ${c.toFixed(3)}</span> : null);

/** "18g → 40g (1:2.2) · grind 3.2 · 94°C" for whatever is set. */
export const describeSettings = (s: NextSettings & { timeS?: number }, grinder?: Grinder) =>
  [
    s.doseG !== undefined && s.outG !== undefined ? `${s.doseG}g → ${s.outG}g (1:${(s.outG / s.doseG).toFixed(1)})` : s.doseG !== undefined ? `${s.doseG}g` : null,
    s.grindSetting !== undefined ? `grind ${formatGrind(grinder?.scale, s.grindSetting)}` : null,
    s.waterTempC !== undefined ? `${s.waterTempC}°C` : null,
    s.timeS ? `about ${formatDuration(s.timeS)}` : null,
  ].filter(Boolean).join(' · ');

/** One line per setting bArIsta explained: "Grind 3.2 · 0.2 finer than last time: it ran fast at 17 s". */
const ReasonList = ({ s, reasons, grinder, profile, method }: {
  s: NextSettings & { timeS?: number }; reasons?: Reasons; grinder?: Grinder; profile?: string; method: MethodKind;
}) => {
  if (!reasons) return null;
  const outLabel = METHODS[method].outLabel;
  const rows: [ReasonKey, string | null][] = [
    ['dose', s.doseG !== undefined ? `Dose ${s.doseG} g` : 'Dose'],
    ['out', s.outG !== undefined ? `${outLabel} ${s.outG} g` : outLabel],
    ['grind', s.grindSetting !== undefined ? `Grind ${formatGrind(grinder?.scale, s.grindSetting)}` : 'Grind'],
    ['temp', s.waterTempC !== undefined ? `${s.waterTempC} °C` : 'Temperature'],
    ['time', s.timeS ? `About ${formatDuration(s.timeS)}` : 'Time'],
    ['profile', profile ? `Profile “${profile}”` : 'Profile'],
  ];
  const shown = rows.filter(([k]) => reasons[k]);
  if (!shown.length) return null;
  return (
    <ul className="reason-list">
      {shown.map(([k, label]) => (
        <li key={k} className="small"><span className="strong">{label}</span> · {reasons[k]}</li>
      ))}
    </ul>
  );
};

/** Lets someone flag a bad or inappropriate AI answer by email (Google Play's AI content policy). */
export const ReportAnswer = ({ what, text }: { what: string; text: string }) => {
  const href = supportMail(`BrewTheory: report a bArIsta answer (${what})`, `What was wrong with it?\n\n\n— The answer —\n${text}\n\n— BrewTheory ${__APP_VERSION__}`);
  return href ? <a href={href} className="tiny muted">Report this answer</a> : null;
};

const Thinking = () => <div className="small muted" role="status">bArIsta is thinking… (this can take 20–30 seconds)</div>;

// ---- Before brewing ------------------------------------------------------------

/** "Ask bArIsta" on the new brew form. "Use this" fills the form. */
export const StartingRecipeCard = ({ method, beanId, brewerId, grinderId, onUse }: {
  method: MethodKind; beanId?: string; brewerId?: string; grinderId?: string;
  onUse: (r: StartingRecipe) => void;
}) => {
  const data = useAdviceData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ for: string; r: StartingRecipe } | null>(null);
  const key = getKey();
  const forKey = `${beanId}|${method}|${brewerId}|${grinderId}`;
  if (!key || !data || !beanId || !brewerId) return null;
  const bean = data.beans.find((b) => b.id === beanId);
  if (!bean) return null;
  const grinder = data.grinders.find((g) => g.id === grinderId);
  const input: AdviceInput = { method, bean, brewer: data.brewers.find((b) => b.id === brewerId), grinder, brews: data.brews, profiles: data.profiles };

  const ask = async () => {
    setError('');
    setBusy(true);
    try {
      setResult({ for: forKey, r: await startingRecipe(key, input, data.grinders) });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const r = result?.for === forKey ? result.r : null;
  return (
    <div className="scan-card">
      {!r && !busy && (
        <button type="button" className="btn soft sm" onClick={ask}>✨ Ask bArIsta for a starting recipe</button>
      )}
      {busy && <Thinking />}
      {error && <div className="error-text small" style={{ marginTop: 6 }}>{error}</div>}
      {r && !busy && (
        <div className="stack" style={{ gap: 6 }}>
          <div className="small"><span className="tip-who">bArIsta</span> <span className="strong">{describeSettings(r, grinder)}</span>{r.profile && <> · profile “{r.profile}”</>}</div>
          {r.why && <div className="small">{r.why}</div>}
          <ReasonList s={r} reasons={r.reasons} grinder={grinder} profile={r.profile} method={method} />
          {r.technique && <div className="small"><span className="muted">Technique:</span> {r.technique}</div>}
          <div className="row tiny" style={{ gap: 10 }}>
            {r.cost ? <span>{cost(r.cost)}</span> : null}
            <ReportAnswer what="starting recipe" text={[describeSettings(r, grinder), r.why, ...Object.entries(r.reasons ?? {}).map(([k, v]) => `${k}: ${v}`), r.technique].filter(Boolean).join('\n')} />
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn primary sm" onClick={() => { onUse(r); setResult(null); }}>Use this</button>
            <button type="button" className="btn ghost sm" onClick={() => setResult(null)}>Dismiss</button>
          </div>
        </div>
      )}
    </div>
  );
};

// ---- After tasting --------------------------------------------------------------

/** The settings to carry into "Brew again with this". */
export const brewAgainUrl = (brew: Brew, next: NextSettings) => {
  const q = new URLSearchParams({ from: brew.id });
  if (next.doseG !== undefined) q.set('dose', String(next.doseG));
  if (next.outG !== undefined) q.set('out', String(next.outG));
  if (next.grindSetting !== undefined) q.set('grind', String(next.grindSetting));
  if (next.waterTempC !== undefined) q.set('temp', String(next.waterTempC));
  return `/brew/form?${q.toString()}`;
};

/** "What should I change?" on a brew's page; the answer is kept with the brew. */
export const DialInCard = ({ brew }: { brew: Brew }) => {
  const data = useAdviceData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = getKey();
  const a = brew.advice;
  if (!data) return null;
  const grinder = data.grinders.find((g) => g.id === brew.grinderId);

  if (!a && !canAdvise(brew)) {
    return key ? <div className="small muted">Rate it above and bArIsta can suggest what to change next time.</div> : null;
  }
  if (!a && !key) {
    return <div className="small muted">bArIsta can suggest what to change next time. <Link to="/help/ai">Set up bArIsta’s AI</Link>.</div>;
  }

  const ask = async () => {
    const bean = data.beans.find((b) => b.id === brew.beanId);
    if (!bean || !key) return;
    setError('');
    setBusy(true);
    try {
      const advice = await dialIn(key, brew, {
        method: brew.method, bean, brewer: data.brewers.find((b) => b.id === brew.brewerId), grinder,
        brews: data.brews, profiles: data.profiles, now: new Date(brew.brewedAt),
      }, data.grinders);
      await saveAdvice(brew.id, advice);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="scan-card">
      {busy ? <Thinking /> : a ? (
        <div className="stack" style={{ gap: 6 }}>
          <div className="small"><span className="tip-who">bArIsta</span> <span className="strong">{a.change}</span></div>
          {a.why && <div className="small">{a.why}</div>}
          {a.expect && <div className="small"><span className="muted">Expect:</span> {a.expect}</div>}
          {a.alsoCheck && <div className="small"><span className="muted">Also check:</span> {a.alsoCheck}</div>}
          {Object.keys(a.next).length > 0 && <div className="small num muted">Next: {describeSettings(a.next, grinder)}{cost(a.cost)}</div>}
          <ReasonList s={a.next} reasons={a.reasons} grinder={grinder} method={brew.method} />
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Link to={brewAgainUrl(brew, a.next)} className="btn primary sm">Brew again with this</Link>
            {key && <button type="button" className="btn ghost sm" onClick={ask}>Ask again</button>}
          </div>
          <ReportAnswer what="dial-in help" text={[a.change, a.why, a.expect, a.alsoCheck, ...Object.entries(a.reasons ?? {}).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('\n')} />
        </div>
      ) : (
        <button type="button" className="btn soft sm" onClick={ask}>✨ What should I change next time?</button>
      )}
      {error && <div className="error-text small" style={{ marginTop: 6 }}>{error}</div>}
    </div>
  );
};
