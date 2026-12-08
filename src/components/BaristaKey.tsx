import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  JOB_LABELS, checkKey, clearKey, getKey, looksLikeKey, maskKey, monthKey, previousMonth, setKey, spendFor, type AiJob, type KeyInfo,
} from '../lib/barista';
import { Icon } from './Icon';

const money = (n?: number | null) => (typeof n === 'number' ? `$${n.toFixed(2)}` : '—');
/** Small amounts need more places: $0.004, not $0.00. */
const cents = (n: number) => (n === 0 ? '$0' : n < 0.1 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`);

/** What bArIsta has cost on this device, this month and last. */
const SpendLine = () => {
  const now = spendFor(monthKey());
  const last = spendFor(previousMonth());
  if (!now.count && !last.count) return null;
  const jobs = (Object.entries(now.jobs) as [AiJob, { cost: number; count: number }][])
    .filter(([, t]) => t.count)
    .sort((a, b) => b[1].cost - a[1].cost)
    .map(([j, t]) => `${JOB_LABELS[j]} ${cents(t.cost)} (${t.count})`);
  return (
    <div className="hint">
      <span className="strong">This month: {cents(now.cost)}</span> across {now.count} answer{now.count === 1 ? '' : 's'}
      {jobs.length > 0 && <>: {jobs.join(', ')}</>}.
      {last.count > 0 && <> Last month: {cents(last.cost)}.</>}
      <span className="muted"> Counted on this phone only; OpenRouter’s own figure is the final word.</span>
    </div>
  );
};

/** Settings → bArIsta: paste your OpenRouter key; it stays on this device. */
export const BaristaKeyCard = () => {
  const [saved, setSaved] = useState(getKey());
  const [draft, setDraft] = useState('');
  const [info, setInfo] = useState<KeyInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setError('');
    const k = draft.trim();
    if (!looksLikeKey(k)) return setError('That doesn’t look like an OpenRouter key. They start with “sk-or-”.');
    setBusy(true);
    try {
      const i = await checkKey(k);
      setKey(k);
      setSaved(k);
      setDraft('');
      setInfo(i);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not check the key.');
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    if (!saved) return;
    setError('');
    setBusy(true);
    try { setInfo(await checkKey(saved)); } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the key.'); } finally { setBusy(false); }
  };

  const remove = () => {
    if (!confirm('Remove the OpenRouter key from this device? bArIsta’s AI features stop until you add one again.')) return;
    clearKey();
    setSaved(null);
    setInfo(null);
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div>
        <div className="strong small">AI key (OpenRouter)</div>
        <div className="tiny muted">
          Optional. Kept only on this device, never in the export file or the Drive backup, and only ever sent to OpenRouter.{' '}
          <Link to="/help/ai">How to get a key</Link>.
        </div>
      </div>
      {saved ? (
        <>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <span className="small num grow"><Icon name="check" size={16} /> Key saved: {maskKey(saved)}</span>
            <button type="button" className="btn sm" onClick={check} disabled={busy}>{busy ? 'Checking…' : 'Check'}</button>
            <button type="button" className="btn ghost sm danger" onClick={remove}>Remove</button>
          </div>
          {info && (
            <div className="hint">
              Working.{info.limit != null ? ` ${money(info.remaining)} left of the key’s ${money(info.limit)} limit` : ` ${money(info.usage)} used`}
              {info.limit == null && ' · no spending limit on this key: set one on OpenRouter'}.
            </div>
          )}
        </>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          <input
            className="input"
            type="password"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="sk-or-…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="OpenRouter API key"
          />
          <button type="button" className="btn primary sm" style={{ alignSelf: 'flex-start' }} onClick={save} disabled={busy || !draft.trim()}>
            {busy ? 'Checking…' : 'Save and check'}
          </button>
        </div>
      )}
      <SpendLine />
      {error && <div className="error-text small">{error}</div>}
    </div>
  );
};
