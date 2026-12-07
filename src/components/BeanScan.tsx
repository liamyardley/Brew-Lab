import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getKey } from '../lib/barista';
import { AiError, lookUpBean, mergeIntoDraft, preparePhoto, readLabel, stillMissing, type BeanDraftLike, type BeanFacts, type Source } from '../lib/scan';

const LABELS: Record<string, string> = {
  roaster: 'roaster', name: 'name', roastDate: 'roast date', initialWeightG: 'bag weight', originCountry: 'country', region: 'region',
  altitudeMasl: 'altitude', process: 'process', varietal: 'varietal', roastLevel: 'roast level', roasterNotes: 'tasting notes', productUrl: 'page link',
};
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * bArIsta on the bean form: photograph the bag and/or look the coffee up on
 * the roaster's site. Only empty fields are filled, and it can be undone.
 */
export const BeanScan = <D extends BeanDraftLike>({ draft, setDraft, isNew, onFilled }: {
  draft: D; setDraft: (d: D) => void; isNew: boolean; onFilled?: () => void;
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ before: D; bag: string[]; web: string[]; site?: string; url?: string; cost: number; missed?: boolean; skipped?: boolean } | null>(null);
  const key = getKey();

  if (!key) {
    return (
      <div className="small muted">
        📷 bArIsta can fill this in from a photo of the bag. <Link to="/settings">Add an AI key in Settings</Link>.
      </div>
    );
  }

  const finish = (before: D, bag: BeanFacts, web: BeanFacts, cost: number, site?: string, url?: string, missed?: boolean, skipped?: boolean) => {
    const { patch, from } = mergeIntoDraft(before, bag, web, { isNew, sourceUrl: url });
    const pick = (s: Source) => Object.entries(from).filter(([, v]) => v === s).map(([k]) => LABELS[k] ?? k);
    setDraft({ ...before, ...patch });
    setDone({ before, bag: pick('bag'), web: pick('web'), site, url, cost, missed, skipped });
    if (Object.keys(patch).length) onFilled?.();
  };

  const run = async (photo?: File) => {
    setError('');
    setDone(null);
    const before = draft;
    let cost = 0;
    try {
      let bag: BeanFacts = {};
      if (photo) {
        setStatus('Reading the label…');
        const r = await readLabel(key, await preparePhoto(photo));
        bag = r.facts;
        cost += r.cost ?? 0;
      }
      const roaster = (before.roaster || bag.roaster || '').trim();
      const name = (before.name || bag.name || '').trim();
      if (!roaster || !name) {
        finish(before, bag, {}, cost);
        if (!photo) setError('Add the roaster and coffee name first, so bArIsta knows what to look for.');
        return;
      }
      // A well-labelled bag needs no search (the search is most of a scan's cost).
      // "Look it up" always searches.
      if (photo && stillMissing(before, bag).length === 0) {
        finish(before, bag, {}, cost, undefined, undefined, false, true);
        return;
      }
      setStatus(`Looking for it on ${roaster}’s website…`);
      try {
        const w = await lookUpBean(key, { roaster, name, originCountry: before.originCountry || bag.originCountry });
        cost += w.cost ?? 0;
        finish(before, bag, w.facts, cost, w.site, w.sourceUrl, !w.found);
      } catch (e) {
        // The label alone is still worth keeping.
        finish(before, bag, {}, cost, undefined, undefined, true);
        if (!photo) throw e;
      }
    } catch (e) {
      setError(e instanceof AiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setStatus(null);
    }
  };

  const filled = done ? done.bag.length + done.web.length : 0;
  return (
    <div className="scan-card">
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="tip-who">bArIsta</span>
        <button type="button" className="btn soft sm" disabled={!!status} onClick={() => fileRef.current?.click()}>📷 Scan the bag</button>
        <button type="button" className="btn ghost sm" disabled={!!status} onClick={() => run()}>🔎 Look it up</button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(f); }} />
      </div>
      {status && <div className="small muted" role="status" style={{ marginTop: 8 }}>{status}</div>}
      {error && <div className="error-text small" style={{ marginTop: 8 }}>{error}</div>}
      {done && !status && (
        <div className="small" style={{ marginTop: 8 }} role="status">
          {filled ? (
            <>
              Filled in {filled} detail{filled === 1 ? '' : 's'}
              {done.bag.length > 0 && <>: {list(done.bag)} from the bag</>}
              {done.web.length > 0 && <>{done.bag.length ? '; ' : ': '}{list(done.web)} from {done.url ? <a href={done.url} target="_blank" rel="noreferrer">{done.site}</a> : done.site}</>}
              . Check them before saving.
            </>
          ) : (
            <>Nothing new to add.</>
          )}
          {done.missed && <span className="muted"> Couldn’t find this coffee on the roaster’s site.</span>}
          {done.skipped && <span className="muted"> The bag had all the details, so no web search was needed (tap “Look it up” if you want one).</span>}
          {done.cost > 0 && <span className="muted num"> · cost ${done.cost.toFixed(3)}</span>}
          {filled > 0 && (
            <button type="button" className="btn ghost sm" style={{ marginLeft: 4 }} onClick={() => { setDraft(done.before); setDone(null); }}>Undo</button>
          )}
        </div>
      )}
    </div>
  );
};
