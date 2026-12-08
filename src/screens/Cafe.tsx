import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteCafeTasting, saveCafeBeanToWishlist, saveCafeTasting, saveCafeTaste } from '../lib/db';
import type { CafeBean, CafeTasting, MethodKind, Tasting } from '../lib/types';
import { CAFE_DRINKS, cafeKey, mapLink, summariseCafes, topCafes, type CafeSummary } from '../lib/cafe';
import { METHODS, METHOD_ORDER } from '../lib/profiles';
import { emptyTasting, hasTasting } from '../lib/tasting';
import { nowIso, parseTags, relativeDay, timeOfDay, toLocalInput } from '../lib/util';
import { Empty, Field, More, NumberInput, Page, Section, Segmented, TextInput, useToast } from '../components/ui';
import { AutoSaveTasting, BeansInline, TastingEditor, type NoteSource } from '../components/Tasting';
import { CafeRow, useLookups } from '../components/shared';
import { Icon } from '../components/Icon';
import { CountryOptions, PROCESSES } from './Beans';

interface Draft {
  cafe: string;
  place?: { lat: number; lng: number };
  method: MethodKind;
  drink: string;
  beanId?: string;
  bean: { roaster: string; name: string; originCountry: string; process: string; notes: string };
  keepBean: boolean;
  price?: number;
  tasting: Tasting;
  notes: string;
  tastedAt: string;
}

const blankBean = (): Draft['bean'] => ({ roaster: '', name: '', originCountry: '', process: '', notes: '' });

const beanFields = (b?: CafeBean): Draft['bean'] => ({
  roaster: b?.roaster ?? '', name: b?.name ?? '', originCountry: b?.originCountry ?? '', process: b?.process ?? '',
  notes: (b?.roasterNotes ?? []).join(', '),
});

/** "Tasted here before": same café, drink and bean as last time; fresh tasting. */
const fromTasting = (t: CafeTasting, keepTaste: boolean): Draft => ({
  cafe: t.cafe, place: t.place, method: t.method, drink: t.drink ?? '', beanId: t.beanId, bean: beanFields(t.bean),
  keepBean: false, price: t.price,
  tasting: keepTaste && t.tasting ? { ...t.tasting, notes: [...t.tasting.notes] } : emptyTasting(),
  notes: keepTaste ? t.notes ?? '' : '', tastedAt: keepTaste ? t.tastedAt : nowIso(),
});

const freshDraft = (): Draft => ({
  cafe: '', method: 'espresso', drink: '', bean: blankBean(), keepBean: false, tasting: emptyTasting(), notes: '', tastedAt: nowIso(),
});

const hasBeanDetails = (b: Draft['bean']) => !!(b.roaster.trim() || b.name.trim() || b.originCountry.trim() || b.process.trim());

/** New or edited café tasting: where, what, the bean (optional) and the taste. */
export const CafeForm = () => {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);
  const [placeFrom, setPlaceFrom] = useState<'here' | 'before' | undefined>();
  const [saving, setSaving] = useState(false);

  const past = useLiveQuery(() => db.cafeTastings.orderBy('tastedAt').reverse().toArray(), []);
  const beans = useLiveQuery(async () => (await db.beans.toArray()).filter((b) => b.isActive || b.wishlist).sort((a, b) => a.name.localeCompare(b.name)), []);

  useEffect(() => {
    const from = id ?? params.get('from');
    const at = params.get('at');
    if (!from && at) {
      // "New tasting here": just the café and its spot.
      db.cafeTastings.get(at).then((t) => {
        setDraft({ ...freshDraft(), cafe: t?.cafe ?? '', place: t?.place });
        if (t?.place) setPlaceFrom('before');
      });
      return;
    }
    if (!from) {
      setDraft(freshDraft());
      return;
    }
    db.cafeTastings.get(from).then((t) => {
      if (!t) {
        if (id) navigate('/brews', { replace: true });
        else setDraft(freshDraft());
        return;
      }
      setDraft(fromTasting(t, !!id));
      if (t.place) setPlaceFrom('before');
    });
  }, [id, params, navigate]);

  const cafes = useMemo(() => summariseCafes(past ?? []), [past]);
  const drinkChips = useMemo(() => {
    if (!draft) return [];
    const mine = (past ?? []).filter((t) => t.method === draft.method && t.drink).map((t) => t.drink!);
    const seen = new Set<string>();
    return [...mine, ...CAFE_DRINKS[draft.method]].filter((d) => {
      const k = d.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 12);
  }, [past, draft]);

  if (!draft || !beans) return <Page title="Tasting out" back>{null}</Page>;
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const setBean = (patch: Partial<Draft['bean']>) => set({ bean: { ...draft.bean, ...patch } });
  const linked = draft.beanId ? beans.find((b) => b.id === draft.beanId) : undefined;
  const noteSource: NoteSource = linked ?? { name: draft.bean.name || draft.cafe, roasterNotes: parseTags(draft.bean.notes), discoveredNotes: [] };

  const setCafe = (cafe: string) => {
    // A café you have been to before: reuse its saved spot.
    const known = cafes.find((c) => cafeKey(c.name) === cafeKey(cafe));
    if (known?.place && (!draft.place || placeFrom === 'before')) {
      set({ cafe, place: known.place });
      setPlaceFrom('before');
    } else if (!known && placeFrom === 'before') {
      set({ cafe, place: undefined });
      setPlaceFrom(undefined);
    } else set({ cafe });
  };

  const locate = () => {
    if (!('geolocation' in navigator)) return setError('This browser cannot share your location.');
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        set({ place: { lat: Math.round(pos.coords.latitude * 1e5) / 1e5, lng: Math.round(pos.coords.longitude * 1e5) / 1e5 } });
        setPlaceFrom('here');
      },
      (e) => {
        setLocating(false);
        setError(e.code === e.PERMISSION_DENIED ? 'Location is blocked for BrewTheory. Allow it in the browser settings, or skip it.' : 'Could not get your location. Try again, or skip it.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const save = async () => {
    if (!draft.cafe.trim()) return setError('Add the café name.');
    setSaving(true);
    try {
      const beanSnapshot: CafeBean | undefined = linked
        ? { roaster: linked.roaster, name: linked.name, originCountry: linked.originCountry, process: linked.process, roasterNotes: linked.roasterNotes }
        : { ...draft.bean, roasterNotes: parseTags(draft.bean.notes) };
      const newId = await saveCafeTasting({
        id,
        cafe: draft.cafe,
        place: draft.place,
        method: draft.method,
        drink: draft.drink,
        bean: beanSnapshot,
        beanId: draft.beanId,
        price: draft.price,
        tasting: draft.tasting,
        notes: draft.notes,
        tastedAt: draft.tastedAt,
      });
      if (draft.keepBean && !draft.beanId && hasBeanDetails(draft.bean)) {
        await saveCafeBeanToWishlist(newId);
        toast('Saved — the bean is on your to-buy list');
      } else toast(id ? 'Tasting updated' : 'Tasting saved');
      navigate(`/out/${newId}`, { replace: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page title={id ? 'Edit tasting' : 'Tasting out'} back>
      <Section title="Café">
        <div className="stack">
          <TextInput value={draft.cafe} onChange={setCafe} placeholder="e.g. Prufrock" list="cafes" autoFocus={!id && !params.get('from')} aria-label="Café name" />
          <datalist id="cafes">{cafes.map((c) => <option key={c.name} value={c.name} />)}</datalist>
          <div className="place-row">
            {draft.place ? (
              <>
                <span className="small row" style={{ gap: 4 }}><Icon name="pin" size={16} /> {placeFrom === 'before' ? 'Spot from your last visit' : 'Spot saved'}</span>
                <a className="small" href={mapLink(draft.place)} target="_blank" rel="noreferrer">Map</a>
                <button type="button" className="btn ghost sm" onClick={() => { set({ place: undefined }); setPlaceFrom(undefined); }}>Remove</button>
                {placeFrom === 'before' && <button type="button" className="btn ghost sm" onClick={locate} disabled={locating}>Use where I am</button>}
              </>
            ) : (
              <button type="button" className="btn soft sm" onClick={locate} disabled={locating}>
                <Icon name="pin" size={16} /> {locating ? 'Finding you…' : 'Use my location'}
              </button>
            )}
          </div>
        </div>
      </Section>

      <Section title="What you had">
        <div className="stack">
          <Segmented
            options={METHOD_ORDER.map((m) => ({ value: m, label: METHODS[m].label }))}
            value={draft.method}
            onChange={(m) => m && set({ method: m, drink: CAFE_DRINKS[draft.method].includes(draft.drink) ? '' : draft.drink })}
          />
          <div className="tags">
            {drinkChips.map((d) => (
              <button key={d} type="button" className={`chip note${draft.drink.toLowerCase() === d.toLowerCase() ? ' on' : ''}`} onClick={() => set({ drink: draft.drink.toLowerCase() === d.toLowerCase() ? '' : d })}>{d}</button>
            ))}
          </div>
          <TextInput value={draft.drink} onChange={(v) => set({ drink: v })} placeholder="Or type the drink" aria-label="Drink" />
        </div>
      </Section>

      <Section title="The bean" action={<span className="small muted">optional</span>}>
        <div className="stack">
          {beans.length > 0 && (
            <Field label="One of your beans?">
              <select className="input" value={draft.beanId ?? ''} onChange={(e) => set({ beanId: e.target.value || undefined })}>
                <option value="">No — describe it below</option>
                {beans.map((b) => <option key={b.id} value={b.id}>{b.roaster} · {b.name}{b.wishlist ? ' (to buy)' : ''}</option>)}
              </select>
            </Field>
          )}
          {linked ? (
            <div className="hint">Linked to <Link to={`/beans/${linked.id}`}>{linked.name}</Link>. Flavours you find are remembered on it.</div>
          ) : (
            <>
              <div className="grid-2">
                <Field label="Roaster"><TextInput value={draft.bean.roaster} onChange={(v) => setBean({ roaster: v })} placeholder="Square Mile" /></Field>
                <Field label="Coffee"><TextInput value={draft.bean.name} onChange={(v) => setBean({ name: v })} placeholder="Red Brick" /></Field>
              </div>
              <div className="grid-2">
                <Field label="Origin">
                  <TextInput value={draft.bean.originCountry} onChange={(v) => setBean({ originCountry: v })} placeholder="Ethiopia" list="coffee-countries" />
                  <CountryOptions />
                </Field>
                <Field label="Process">
                  <TextInput value={draft.bean.process} onChange={(v) => setBean({ process: v })} list="cafe-processes" placeholder="Washed" />
                  <datalist id="cafe-processes">{PROCESSES.map((p) => <option key={p} value={p} />)}</datalist>
                </Field>
              </div>
              <Field label="Their tasting notes" hint="From the menu or the bag, separated by commas. They become tap-to-confirm chips below.">
                <TextInput value={draft.bean.notes} onChange={(v) => setBean({ notes: v })} placeholder="Plum, cocoa, brown sugar" />
              </Field>
              {hasBeanDetails(draft.bean) && (
                <label className="check-row small">
                  <input type="checkbox" checked={draft.keepBean} onChange={(e) => set({ keepBean: e.target.checked })} />
                  <span>Save to my beans as one to buy <span className="muted">(not on the shelf, no stock)</span></span>
                </label>
              )}
            </>
          )}
        </div>
      </Section>

      <Section title="Taste" action={<span className="small muted">{hasTasting(draft.tasting) ? '' : 'rate now or later'}</span>}>
        <div className="card">
          <TastingEditor tasting={draft.tasting} onChange={(tasting) => set({ tasting })} bean={noteSource} hideBottleneck />
        </div>
      </Section>

      <Section title="Notes">
        <div className="stack">
          <Field label="Price"><NumberInput value={draft.price} onChange={(v) => set({ price: v })} suffix="£" placeholder="optional" /></Field>
          <textarea className="input" placeholder="Anything worth remembering — the barista, the cup, the vibe" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
          <More title="Date & time" badge={<span className="small muted" style={{ fontWeight: 400 }}>{relativeDay(draft.tastedAt)}</span>}>
            <input className="input" type="datetime-local" value={toLocalInput(draft.tastedAt)} onChange={(e) => e.target.value && set({ tastedAt: new Date(e.target.value).toISOString() })} />
          </More>
        </div>
      </Section>

      {error && <div className="error-text" style={{ marginTop: 12 }}>{error}</div>}
      <div className="sticky-save">
        <button className="btn primary big block" onClick={save} disabled={saving}>
          <Icon name="check" /> {id ? 'Save changes' : 'Save tasting'}
        </button>
      </div>
    </Page>
  );
};

export const CafeDetail = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const item = useLiveQuery(async () => (await db.cafeTastings.get(id)) ?? null, [id]);
  const lookups = useLookups();
  if (item === undefined || !lookups) return <Page title="Tasting" back>{null}</Page>;
  if (item === null) return <Page title="Tasting" back="/brews"><Empty title="Tasting not found" /></Page>;

  const linked = item.beanId ? lookups.beans.get(item.beanId) : undefined;
  const b = item.bean;
  const noteSource: NoteSource | undefined = linked ?? (b ? { name: b.name ?? item.cafe, roasterNotes: b.roasterNotes ?? [], discoveredNotes: [] } : undefined);
  const details: [string, React.ReactNode][] = [
    ['Roaster', b?.roaster], ['Coffee', linked ? <Link to={`/beans/${linked.id}`}>{linked.name}</Link> : b?.name],
    ['Origin', b?.originCountry], ['Process', b?.process],
    ['Their notes', b?.roasterNotes?.join(', ')],
  ].filter(([, v]) => v) as [string, React.ReactNode][];

  const remove = async () => {
    if (!confirm('Delete this tasting?')) return;
    await deleteCafeTasting(item.id);
    toast('Tasting deleted');
    navigate('/brews', { replace: true });
  };
  const keepBean = async () => {
    const beanId = await saveCafeBeanToWishlist(item.id);
    if (beanId) toast('Added to your beans to buy');
  };

  return (
    <Page
      title={item.drink ?? METHODS[item.method].label}
      back
      actions={<Link to={`/out/${item.id}/edit`} className="icon-btn" aria-label="Edit tasting"><Icon name="edit" /></Link>}
    >
      <div className="muted small" style={{ marginTop: -4 }}>
        <Link to={`/cafes#${encodeURIComponent(cafeKey(item.cafe))}`}>{item.cafe}</Link> · {relativeDay(item.tastedAt)} at {timeOfDay(item.tastedAt)}
        {item.price !== undefined && <> · £{item.price.toFixed(2)}</>}
        {item.place && <> · <a href={mapLink(item.place)} target="_blank" rel="noreferrer">Map</a></>}
      </div>

      <Section title={hasTasting(item.tasting) ? 'Taste' : 'How was it?'}>
        <div className="card">
          <AutoSaveTasting key={item.id} initial={item.tasting} save={(t) => saveCafeTaste(item.id, t)} bean={noteSource} hideBottleneck />
        </div>
      </Section>

      <Link to={`/out/new?from=${item.id}`} className="btn primary big block" style={{ marginTop: 14 }}>
        <Icon name="repeat" /> Had it again
      </Link>

      <Section title="The bean">
        {details.length ? (
          <div className="card stack">
            <dl className="kv" style={{ margin: 0 }}>
              {details.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
            </dl>
            {!item.beanId && b && (
              <button className="btn soft sm" style={{ alignSelf: 'flex-start' }} onClick={keepBean}><Icon name="plus" size={16} /> Save to my beans to buy</button>
            )}
            {linked?.wishlist && <div className="hint">On your to-buy list.</div>}
          </div>
        ) : (
          <div className="small muted">Not noted. <Link to={`/out/${item.id}/edit`}>Add it</Link> if you find out.</div>
        )}
      </Section>

      {item.notes && (
        <Section title="Notes">
          <div className="card" style={{ whiteSpace: 'pre-wrap' }}>{item.notes}</div>
        </Section>
      )}

      <Section>
        <button className="btn danger" onClick={remove}><Icon name="trash" size={18} /> Delete tasting</button>
      </Section>
    </Page>
  );
};

/** The cafés you have logged most cups at, with your average rating at each. */
export const TopCafes = ({ cafes, n = 5 }: { cafes: CafeSummary[]; n?: number }) => (
  <div className="list">
    {topCafes(cafes, n).map((c, i) => (
      <Link key={c.name} to={`/cafes#${encodeURIComponent(cafeKey(c.name))}`} className="list-item">
        <span className="stage-num">{i + 1}</span>
        <span className="grow" style={{ flex: 1, minWidth: 0 }}>
          <span className="ellipsis" style={{ display: 'block' }}>{c.name}</span>
          <span className="tiny muted">{c.visits} cup{c.visits === 1 ? '' : 's'}{c.rating !== null ? ` · avg ${c.rating.toFixed(1)}` : ''}</span>
        </span>
        {c.rating !== null && <BeansInline value={Math.round(c.rating * 2) / 2} size={18} />}
      </Link>
    ))}
  </div>
);

/** Every café you have tasted at, with your average rating there. */
export const Cafes = () => {
  const all = useLiveQuery(() => db.cafeTastings.toArray(), []);
  const lookups = useLookups();
  const { hash } = useLocation();
  const open = decodeURIComponent(hash.slice(1));
  useEffect(() => {
    if (open && all) document.getElementById(`cafe-${open}`)?.scrollIntoView({ block: 'start' });
  }, [open, all]);
  if (!all || !lookups) return <Page title="Cafés" back>{null}</Page>;
  const cafes = summariseCafes(all);

  return (
    <Page title="Cafés" back actions={<Link to="/out/new" className="icon-btn" aria-label="New tasting out"><Icon name="plus" /></Link>}>
      {cafes.length === 0 ? (
        <div style={{ marginTop: 8 }}>
          <Empty title="No café tastings yet">
            <p>Out for a coffee? Note the café, what you had and how it tasted.</p>
            <Link to="/out/new" className="btn primary">Tasting out</Link>
          </Empty>
        </div>
      ) : (
        <>
          {cafes.length > 1 && (
            <Section title={`Your top ${Math.min(5, cafes.length)}`}>
              <TopCafes cafes={cafes} />
            </Section>
          )}
          <Section title="All cafés">
            <div className="stack">
              {cafes.map((c) => (
                <details key={`${c.name}-${open === cafeKey(c.name)}`} id={`cafe-${cafeKey(c.name)}`} className="card cafe-card" open={open === cafeKey(c.name) || cafes.length === 1}>
                  <summary className="row">
                    <span className="method-icon cafe" style={{ width: 38, height: 38 }}><Icon name="cafe" size={20} /></span>
                    <div className="grow">
                      <div className="strong ellipsis">{c.name}</div>
                      <div className="small muted">
                        {c.visits} cup{c.visits === 1 ? '' : 's'} · last {relativeDay(c.last)}
                        {c.rating !== null && <> · avg {c.rating.toFixed(1)}</>}
                      </div>
                    </div>
                    {c.place && (
                      <a href={mapLink(c.place)} target="_blank" rel="noreferrer" className="icon-btn sm" aria-label={`Map of ${c.name}`} onClick={(e) => e.stopPropagation()}>
                        <Icon name="pin" size={18} />
                      </a>
                    )}
                    <span className="chev"><Icon name="chev" size={18} /></span>
                  </summary>
                  <div className="list" style={{ marginTop: 12 }}>
                    {c.tastings.map((t) => <CafeRow key={t.id} item={t} lookups={lookups} showCafe={false} />)}
                  </div>
                  <Link to={`/out/new?at=${c.tastings[0].id}`} className="btn soft sm" style={{ marginTop: 10 }}>
                    <Icon name="plus" size={16} /> New tasting here
                  </Link>
                </details>
              ))}
            </div>
          </Section>
        </>
      )}
    </Page>
  );
};

