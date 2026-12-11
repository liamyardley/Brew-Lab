import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { FlavourWheel } from './FlavourWheel';
import type { Bean, Tasting } from '../lib/types';
import { BALANCE, BOTTLENECKS, anchorFor, bottleneckLabel, emptyTasting, hasTasting, mergeNotes, type BalanceDef, type BalanceKey } from '../lib/tasting';
import { Radar } from './Radar';
import { FLAVOUR_WHEEL, flavourColour, searchFlavours } from '../lib/flavours';
import { roundToStep } from '../lib/util';
import { Icon } from './Icon';
import { More } from './ui';

// ---- Tier 1 ----------------------------------------------------------------

/**
 * Five coffee beans, half-bean precision: tap the left half of a bean for .5.
 * Tap the same value again to clear it.
 */
export const BeanRating = ({ value, onChange, size = 40 }: { value?: number; onChange: (v: number | undefined) => void; size?: number }) => {
  const set = (v: number) => onChange(value === v ? undefined : v);
  return (
    <div className="stars" role="radiogroup" aria-label="Enjoyment">
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = value === undefined ? 0 : value >= n ? 1 : value >= n - 0.5 ? 0.5 : 0;
        return (
          <span key={n} className="star" style={{ width: size, height: size }}>
            <BeanSvg fill={fill} size={size} />
            <button type="button" className="star-half left" aria-label={`${n - 0.5} beans`} onClick={() => set(n - 0.5)} />
            <button type="button" className="star-half right" aria-label={`${n} bean${n > 1 ? 's' : ''}`} onClick={() => set(n)} />
          </span>
        );
      })}
      <span className="stars-value num">{value === undefined ? '' : value.toFixed(1)}</span>
    </div>
  );
};

/** A tilted coffee bean; `fill` 0, 0.5 (left half) or 1. */
const BeanSvg = ({ fill, size }: { fill: number; size: number }) => {
  const id = `bean-half-${size}`;
  const body = <ellipse cx="12" cy="12" rx="7.2" ry="10" transform="rotate(-28 12 12)" />;
  const crease = <path d="M10.2 3.6c3.2 2.6.4 6.6 1.9 9.4 1 1.9 1.7 4.4-.3 7.4" transform="rotate(-28 12 12) translate(.3 0)" />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <clipPath id={id}><rect x="0" y="0" width="12" height="24" /></clipPath>
      </defs>
      <g className="bean-empty">{body}</g>
      {fill > 0 && <g className="bean-full" clipPath={fill === 0.5 ? `url(#${id})` : undefined}>{body}</g>}
      <g className={fill === 1 ? 'bean-crease on' : 'bean-crease'}>{crease}</g>
    </svg>
  );
};

/** Read-only beans for lists and summaries. */
export const BeansInline = ({ value, size = 18 }: { value?: number; size?: number }) =>
  value === undefined ? null : (
    <span className="stars-inline" aria-label={`${value} out of 5 beans`}>
      {[1, 2, 3, 4, 5].map((n) => <BeanSvg key={n} size={size} fill={value >= n ? 1 : value >= n - 0.5 ? 0.5 : 0} />)}
    </span>
  );

export const BottleneckPills = ({ value, onChange }: { value?: Tasting['bottleneck']; onChange: (v: Tasting['bottleneck']) => void }) => {
  const current = BOTTLENECKS.find((b) => b.value === value);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="segmented">
        {BOTTLENECKS.map((b) => (
          <button
            key={b.value}
            type="button"
            className={`chip${value === b.value ? ' on' : ''}${b.value === 'spot_on' ? ' spot-on' : ''}`}
            aria-pressed={value === b.value}
            onClick={() => onChange(value === b.value ? undefined : b.value)}
          >
            {b.label}
          </button>
        ))}
      </div>
      {current && <div className="hint">{current.hint}</div>}
    </div>
  );
};

// ---- Tier 2 ----------------------------------------------------------------

/** A 1–5 slider that starts unset, labelled by food anchors. */
export const BalanceSlider = ({ def, value, onChange }: { def: BalanceDef; value?: number; onChange: (v: number | undefined) => void }) => {
  const v = value ?? 3;
  return (
    <div className={`slider-field balance${value === undefined ? ' unset' : ''}`}>
      <div className="slider-top">
        <span className="label">{def.label} <span className="tiny muted" style={{ fontWeight: 400 }}>{def.short}</span></span>
        {value === undefined ? (
          <span className="small muted">Not set</span>
        ) : (
          <button type="button" className="btn ghost sm" style={{ minHeight: 26, padding: '0 6px' }} onClick={() => onChange(undefined)} aria-label={`Clear ${def.label}`}>
            <Icon name="x" size={14} />
          </button>
        )}
      </div>
      <input
        type="range" min={1} max={5} step={0.5} value={v} aria-label={def.label}
        aria-valuetext={value === undefined ? 'Not set' : anchorFor(def, v)}
        onChange={(e) => onChange(roundToStep(Number(e.target.value), 0.5))}
        onPointerDown={() => value === undefined && onChange(v)}
      />
      <div className="balance-anchor">
        {value === undefined ? <span className="muted">Drag to compare with {def.anchors[0].toLowerCase()} … {def.anchors[4].toLowerCase()}</span> : <><span className="num strong">{v.toFixed(1)}</span> {anchorFor(def, v)}</>}
      </div>
    </div>
  );
};

// ---- Tier 3 ----------------------------------------------------------------

const Dot = ({ note }: { note: string }) => {
  const c = flavourColour(note);
  return c ? <span className="dot" style={{ background: c }} /> : null;
};

/**
 * "Did you taste?" chips: the bag's notes and past discoveries, plus anything
 * picked today. "+ Other flavours" opens the full flavour wheel as its own
 * page (?flavours=1), so the phone's back button closes it.
 */
/** Where "did you taste" suggestions come from: a bean on the shelf, or one described at a café. */
export type NoteSource = Pick<Bean, 'name' | 'roasterNotes' | 'discoveredNotes'>;

export const NoteChips = ({ bean, notes, onChange }: { bean?: NoteSource; notes: string[]; onChange: (n: string[]) => void }) => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const open = params.get('flavours') === '1';
  const suggested = mergeNotes(bean?.roasterNotes ?? [], bean?.discoveredNotes ?? []);
  const all = mergeNotes(suggested, notes);
  const on = new Set(notes.map((n) => n.toLowerCase()));
  const toggle = (n: string) =>
    onChange(on.has(n.toLowerCase()) ? notes.filter((x) => x.toLowerCase() !== n.toLowerCase()) : [...notes, n]);

  const openWheel = () => {
    const next = new URLSearchParams(params);
    next.set('flavours', '1');
    navigate({ search: next.toString() }, { state: { ...(location.state ?? {}), flavourPage: true } });
  };
  const closeWheel = () => {
    if ((location.state as { flavourPage?: boolean } | null)?.flavourPage) navigate(-1);
    else {
      const next = new URLSearchParams(params);
      next.delete('flavours');
      setParams(next, { replace: true });
    }
  };

  return (
    <div className="stack" style={{ gap: 8 }}>
      {suggested.length > 0 && <div className="hint">From the bag{bean?.discoveredNotes.length ? ' and your past cups' : ''} — tap what you can taste.</div>}
      <div className="tags">
        {all.map((n) => (
          <button key={n} type="button" className={`chip note${on.has(n.toLowerCase()) ? ' on' : ''}`} aria-pressed={on.has(n.toLowerCase())} onClick={() => toggle(n)}>
            <Dot note={n} />{n}
          </button>
        ))}
        <button type="button" className="chip add" onClick={openWheel}>
          <Icon name="plus" size={16} /> {all.length ? 'Other flavours' : 'Pick from the flavour wheel'}
        </button>
      </div>
      {open && <FlavourPage selected={notes} onChange={onChange} onClose={closeWheel} beanName={bean?.name} />}
    </div>
  );
};

/**
 * Full-screen flavour wheel. Zoom into a family on the wheel, then tap the
 * family (centre), a group or a specific note — stop at whichever ring you
 * can name. A list below the wheel does the same with bigger targets, and
 * search reaches any ring directly or adds something not on the wheel.
 */
const FlavourPage = ({ selected, onChange, onClose, beanName }: {
  selected: string[]; onChange: (n: string[]) => void; onClose: () => void; beanName?: string;
}) => {
  const [focusName, setFocusName] = useState<string | undefined>();
  const [query, setQuery] = useState('');
  const focus = FLAVOUR_WHEEL.find((f) => f.name === focusName);
  const on = new Set(selected.map((n) => n.toLowerCase()));
  const toggle = (n: string) =>
    onChange(on.has(n.toLowerCase()) ? selected.filter((x) => x.toLowerCase() !== n.toLowerCase()) : [...selected, n]);
  const hits = searchFlavours(query);
  const typed = query.trim() ? query.trim().charAt(0).toUpperCase() + query.trim().slice(1) : '';
  const custom = typed && !hits.some((h) => h.note.toLowerCase() === typed.toLowerCase()) ? typed : '';

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return (
    <div className="flavour-page" role="dialog" aria-modal="true" aria-label="Flavour wheel">
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={() => (focus ? setFocusName(undefined) : onClose())}><Icon name="back" /></button>
        <h1>{focus ? focus.name : 'Flavour wheel'}</h1>
        <button type="button" className="btn primary sm" style={{ marginRight: 8 }} onClick={onClose}>Done</button>
      </header>
      <div className="page stack" style={{ gap: 12 }}>
        {beanName && !focus && <div className="small muted">What else can you taste in {beanName}? Tap a family to open it.</div>}

        <div className="tags" aria-live="polite">
          {selected.length === 0 && <span className="small muted">Nothing picked yet.</span>}
          {selected.map((n) => (
            <button key={n} type="button" className="chip note on" onClick={() => toggle(n)} aria-label={`Remove ${n}`}>
              <Dot note={n} />{n}<Icon name="x" size={14} />
            </button>
          ))}
        </div>

        <input className="input" placeholder="Search flavours, or type your own" value={query} onChange={(e) => setQuery(e.target.value)} />

        {query ? (
          <div className="list">
            {hits.map((h) => (
              <button key={`${h.path}-${h.note}`} type="button" className="list-item" onClick={() => toggle(h.note)}>
                <span className="dot" style={{ background: h.colour }} />
                <span style={{ flex: 1 }}>{h.note} <span className="tiny muted">{h.path}</span></span>
                {on.has(h.note.toLowerCase()) && <Icon name="check" size={18} />}
              </button>
            ))}
            {custom && (
              <button type="button" className="list-item" onClick={() => { toggle(custom); setQuery(''); }}>
                <Icon name="plus" size={18} /><span style={{ flex: 1 }}>Add “{custom}” (not on the wheel)</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <FlavourWheel
              focus={focus}
              onFocus={(f) => setFocusName(f?.name)}
              selected={on}
              onToggle={toggle}
            />
            {focus ? (
              <div className="stack" style={{ gap: 10 }}>
                <div className="hint" style={{ textAlign: 'center' }}>Tap the centre, a group or a specific note — stop wherever you can name it.</div>
                <button type="button" className={`chip${on.has(focus.name.toLowerCase()) ? ' on' : ''}`} style={{ alignSelf: 'flex-start' }} onClick={() => toggle(focus.name)}>
                  {on.has(focus.name.toLowerCase()) && <Icon name="check" size={14} />} Just “{focus.name}”
                </button>
                {focus.groups.map((g) => (
                  <div key={g.name} className="stack" style={{ gap: 6 }}>
                    <div className="tags">
                      <button type="button" className={`chip${on.has(g.name.toLowerCase()) ? ' on' : ''}`} onClick={() => toggle(g.name)} style={{ fontWeight: 700 }}>
                        <span className="dot" style={{ background: focus.colour }} />{g.name}
                      </button>
                      {g.notes.map((n) => (
                        <button key={n} type="button" className={`chip note${on.has(n.toLowerCase()) ? ' on' : ''}`} onClick={() => toggle(n)}>{n}</button>
                      ))}
                    </div>
                  </div>
                ))}
                <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setFocusName(undefined)}>
                  <Icon name="back" size={16} /> All families
                </button>
              </div>
            ) : (
              <div className="wheel-legend">
                {FLAVOUR_WHEEL.map((f) => (
                  <button key={f.name} type="button" className="chip" onClick={() => setFocusName(f.name)}>
                    <span className="dot" style={{ background: f.colour }} />{f.name}
                  </button>
                ))}
              </div>
            )}
            <p className="tiny muted" style={{ textAlign: 'center' }}>Structure follows the SCA / World Coffee Research Coffee Taster’s Flavor Wheel.</p>
          </>
        )}
      </div>
    </div>
  );
};

// ---- All three tiers together ---------------------------------------------

export const TastingEditor = ({ tasting, onChange, bean, openDetail, compare, hideBottleneck }: {
  tasting: Tasting; onChange: (t: Tasting) => void; bean?: NoteSource; openDetail?: boolean;
  /** For coffees made by someone else, where "what went wrong" has no recipe to fix. */
  hideBottleneck?: boolean;
  /** Faint second shape on the radar, e.g. this bean's average. */
  compare?: Partial<Record<BalanceKey, number>>;
}) => {
  const set = (patch: Partial<Tasting>) => onChange({ ...tasting, ...patch });
  const balanceSet = BALANCE.filter((b) => tasting[b.key] !== undefined).length;
  return (
    <div className="stack" style={{ gap: 14 }}>
      <BeanRating value={tasting.stars} onChange={(stars) => set({ stars })} />
      {!hideBottleneck && <BottleneckPills value={tasting.bottleneck} onChange={(bottleneck) => set({ bottleneck })} />}
      <More
        title="Taste profile"
        open={openDetail && balanceSet > 0}
        badge={<span className="small muted" style={{ fontWeight: 400 }}>{balanceSet ? `${balanceSet} of ${BALANCE.length} set` : 'optional'}</span>}
      >
        {/* Answer the food comparisons; the radar below draws itself from them. */}
        <div className="stack" style={{ gap: 12 }}>
          {BALANCE.map((b) => <BalanceSlider key={b.key} def={b} value={tasting[b.key]} onChange={(v) => set({ [b.key]: v })} />)}
        </div>
        <div className="label" style={{ marginTop: 6 }}>Your cup’s shape</div>
        <Radar values={tasting} compare={compare} />
        <div className="tiny muted" style={{ textAlign: 'center', marginTop: -6 }}>
          {balanceSet ? 'Drawn from your answers above.' : 'Answer the questions above to draw it.'}
          {compare && ' Dashed line: this bean’s average.'}
        </div>
      </More>
      <div className="stack" style={{ gap: 6 }}>
        <div className="label">Did you taste…</div>
        <NoteChips bean={bean} notes={tasting.notes} onChange={(notes) => set({ notes })} />
      </div>
      {hasTasting(tasting) && (
        <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => onChange({ notes: [] })}>Clear tasting</button>
      )}
    </div>
  );
};

/** A saved tasting, read-only: the rating, what went wrong, the radar and the notes. */
export const TastingView = ({ tasting, compare, hideBottleneck }: {
  tasting: Tasting; compare?: Partial<Record<BalanceKey, number>>; hideBottleneck?: boolean;
}) => {
  const balanceSet = BALANCE.some((b) => tasting[b.key] !== undefined);
  const bottleneck = !hideBottleneck ? bottleneckLabel(tasting.bottleneck) : undefined;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {(tasting.stars !== undefined || bottleneck) && (
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <BeansInline value={tasting.stars} size={26} />
          {bottleneck && <span className="tag">{bottleneck}</span>}
        </div>
      )}
      {balanceSet && (
        <>
          <Radar values={tasting} compare={compare} />
          {compare && <div className="tiny muted" style={{ textAlign: 'center', marginTop: -6 }}>Dashed line: this bean’s average.</div>}
        </>
      )}
      {tasting.notes.length > 0 && (
        <div className="tags">{tasting.notes.map((n) => <span key={n} className="tag">{n}</span>)}</div>
      )}
    </div>
  );
};

/**
 * The tasting on a brew or café page. Once saved it shows read-only (radar, not
 * sliders) so it can't be changed by an accidental tap; Edit opens the editor,
 * and nothing is saved until you press Save.
 */
export const EditableTasting = ({ initial, save, bean, compare, hideBottleneck }: {
  initial?: Tasting; save: (t: Tasting) => unknown; bean?: NoteSource;
  compare?: Partial<Record<BalanceKey, number>>; hideBottleneck?: boolean;
}) => {
  const saved = initial ?? emptyTasting();
  const [editing, setEditing] = useState(!hasTasting(saved));
  const [draft, setDraft] = useState<Tasting>(saved);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);

  if (!editing) {
    return (
      <div className="stack" style={{ gap: 12 }}>
        <TastingView tasting={saved} compare={compare} hideBottleneck={hideBottleneck} />
        <button type="button" className="btn soft sm" style={{ alignSelf: 'flex-start' }} onClick={() => { setDraft(saved); setEditing(true); }}>
          <Icon name="edit" size={16} /> Edit tasting
        </button>
      </div>
    );
  }
  const done = async () => {
    await save(draft);
    if (hasTasting(draft)) setEditing(false);
  };
  return (
    <div className="stack" style={{ gap: 14 }}>
      <TastingEditor tasting={draft} onChange={setDraft} bean={bean} openDetail compare={compare} hideBottleneck={hideBottleneck} />
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn primary" style={{ flex: 1 }} onClick={done} disabled={!changed}>Save tasting</button>
        {hasTasting(saved) && <button type="button" className="btn ghost" onClick={() => { setDraft(saved); setEditing(false); }}>Cancel</button>}
      </div>
    </div>
  );
};
