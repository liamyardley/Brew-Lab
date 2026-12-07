import { useState } from 'react';
import { checkKey, clearKey, getKey, looksLikeKey, maskKey, setKey, type KeyInfo } from '../lib/barista';
import { Icon } from './Icon';

const money = (n?: number | null) => (typeof n === 'number' ? `$${n.toFixed(2)}` : '—');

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
          Kept only in this browser on this device. Never in the app’s code, the export file or the Drive backup, and only ever sent to OpenRouter.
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
      {error && <div className="error-text small">{error}</div>}
    </div>
  );
};
