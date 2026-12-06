import { useState } from 'react';
import type { Bean, Tasting } from '../lib/types';
import { BALANCE, BOTTLENECKS, anchorFor, hasTasting, mergeNotes, type BalanceDef, type BalanceKey } from '../lib/tasting';
import { Radar } from './Radar';
import { FLAVOUR_WHEEL, flavourColour, searchFlavours, type FlavourFamily, type FlavourGroup } from '../lib/flavours';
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
        <span className="label">{def.label}</span>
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

/** "Did you taste?" chips: the bag's notes and past discoveries, plus anything picked today. */
export const NoteChips = ({ bean, notes, onChange }: { bean?: Bean; notes: string[]; onChange: (n: string[]) => void }) => {
  const [picking, setPicking] = useState(false);
  const suggested = mergeNotes(bean?.roasterNotes ?? [], bean?.discoveredNotes ?? []);
  const all = mergeNotes(suggested, notes);
  const on = new Set(notes.map((n) => n.toLowerCase()));
  const toggle = (n: string) =>
    onChange(on.has(n.toLowerCase()) ? notes.filter((x) => x.toLowerCase() !== n.toLowerCase()) : [...notes, n]);

  return (
    <div className="stack" style={{ gap: 8 }}>
      {suggested.length > 0 && <div className="hint">From the bag{bean?.discoveredNotes.length ? ' and your past cups' : ''} — tap what you can taste.</div>}
      <div className="tags">
        {all.map((n) => (
          <button key={n} type="button" className={`chip note${on.has(n.toLowerCase()) ? ' on' : ''}`} aria-pressed={on.has(n.toLowerCase())} onClick={() => toggle(n)}>
            <Dot note={n} />{n}
          </button>
        ))}
        <button type="button" className="chip add" onClick={() => setPicking(true)}>
          <Icon name="plus" size={16} /> {all.length ? 'Other' : 'Add a flavour'}
        </button>
      </div>
      {picking && <FlavourPicker selected={notes} onChange={onChange} onClose={() => setPicking(false)} />}
    </div>
  );
};

/**
 * Three-ring flavour picker. Each ring has an "Add <name>" button, so you can
 * stop at "Fruity", "Berry" or go all the way to "Blueberry". A search box
 * reaches any ring directly, and anything not on the wheel can be added as-is.
 */
export const FlavourPicker = ({ selected, onChange, onClose }: { selected: string[]; onChange: (n: string[]) => void; onClose: () => void }) => {
  const [family, setFamily] = useState<FlavourFamily | undefined>();
  const [group, setGroup] = useState<FlavourGroup | undefined>();
  const [query, setQuery] = useState('');
  const on = new Set(selected.map((n) => n.toLowerCase()));
  const toggle = (n: string) =>
    onChange(on.has(n.toLowerCase()) ? selected.filter((x) => x.toLowerCase() !== n.toLowerCase()) : [...selected, n]);
  const hits = searchFlavours(query);
  const custom = query.trim() && !hits.some((h) => h.note.toLowerCase() === query.trim().toLowerCase()) ? query.trim().charAt(0).toUpperCase() + query.trim().slice(1) : '';

  const back = () => (group ? setGroup(undefined) : setFamily(undefined));
  const ringName = group?.name ?? family?.name;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Pick flavours" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          {family && !query ? (
            <button type="button" className="icon-btn" aria-label="Back" onClick={back}><Icon name="back" /></button>
          ) : <span style={{ width: 8 }} />}
          <div className="grow strong">
            {query ? 'Search' : family ? <>{family.name}{group && <span className="muted"> › {group.name}</span>}</> : 'Flavour wheel'}
          </div>
          <button type="button" className="btn primary sm" onClick={onClose}>Done</button>
        </div>

        <input className="input" placeholder="Search flavours, or type your own" value={query} onChange={(e) => setQuery(e.target.value)} />

        {selected.length > 0 && (
          <div className="tags">
            {selected.map((n) => (
              <button key={n} type="button" className="chip note on" onClick={() => toggle(n)} aria-label={`Remove ${n}`}>
                <Dot note={n} />{n}<Icon name="x" size={14} />
              </button>
            ))}
          </div>
        )}

        <div className="sheet-body">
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
                  <Icon name="plus" size={18} /><span style={{ flex: 1 }}>Add “{custom}”</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {ringName && (
                <button type="button" className={`btn block ${on.has(ringName.toLowerCase()) ? 'primary' : 'soft'}`} style={{ marginBottom: 12 }} onClick={() => toggle(ringName)}>
                  {on.has(ringName.toLowerCase()) ? <><Icon name="check" size={18} /> {ringName} added</> : <>Add “{ringName}”</>}
                </button>
              )}
              {!family && (
                <div className="wheel-grid">
                  {FLAVOUR_WHEEL.map((f) => (
                    <button key={f.name} type="button" className="wheel-tile" style={{ ['--tile' as string]: f.colour }} onClick={() => setFamily(f)}>
                      {f.name}
                    </button>
                  ))}
                </div>
              )}
              {family && !group && (
                <div className="wheel-grid">
                  {family.groups.map((g) => (
                    <button key={g.name} type="button" className="wheel-tile" style={{ ['--tile' as string]: family.colour }} onClick={() => setGroup(g)}>
                      {g.name}
                      <span className="tiny" style={{ opacity: 0.8 }}>{g.notes.slice(0, 3).join(', ')}…</span>
                    </button>
                  ))}
                </div>
              )}
              {group && (
                <div className="tags">
                  {group.notes.map((n) => (
                    <button key={n} type="button" className={`chip note${on.has(n.toLowerCase()) ? ' on' : ''}`} onClick={() => toggle(n)}>
                      <span className="dot" style={{ background: family!.colour }} />{n}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ---- All three tiers together ---------------------------------------------

export const TastingEditor = ({ tasting, onChange, bean, openDetail, compare }: {
  tasting: Tasting; onChange: (t: Tasting) => void; bean?: Bean; openDetail?: boolean;
  /** Faint second shape on the radar, e.g. this bean's average. */
  compare?: Partial<Record<BalanceKey, number>>;
}) => {
  const set = (patch: Partial<Tasting>) => onChange({ ...tasting, ...patch });
  const [lastAxis, setLastAxis] = useState<BalanceKey | undefined>();
  const balanceSet = BALANCE.filter((b) => tasting[b.key] !== undefined).length;
  const last = BALANCE.find((b) => b.key === lastAxis);
  const lastVal = last ? tasting[last.key] : undefined;
  return (
    <div className="stack" style={{ gap: 14 }}>
      <BeanRating value={tasting.stars} onChange={(stars) => set({ stars })} />
      <BottleneckPills value={tasting.bottleneck} onChange={(bottleneck) => set({ bottleneck })} />
      <More
        title="Taste profile"
        open={openDetail && balanceSet > 0}
        badge={<span className="small muted" style={{ fontWeight: 400 }}>{balanceSet ? `${balanceSet} of ${BALANCE.length} set` : 'optional'}</span>}
      >
        <Radar
          values={tasting}
          compare={compare}
          onChange={(key, v) => { setLastAxis(key); set({ [key]: v }); }}
        />
        <div className="small" style={{ textAlign: 'center', minHeight: '1.4em' }}>
          {last && lastVal !== undefined
            ? <><span className="strong">{last.short} {lastVal.toFixed(1)}</span> · <span className="muted">like {anchorFor(last, lastVal).toLowerCase()}</span></>
            : <span className="muted">Tap or drag along an axis — or use the food comparisons below.</span>}
        </div>
        {compare && <div className="tiny muted" style={{ textAlign: 'center', marginTop: -6 }}>Dashed line: this bean’s average</div>}
        <details className="sub-more">
          <summary>Compare with foods</summary>
          <div className="stack" style={{ gap: 12, marginTop: 10 }}>
            {BALANCE.map((b) => <BalanceSlider key={b.key} def={b} value={tasting[b.key]} onChange={(v) => { setLastAxis(b.key); set({ [b.key]: v }); }} />)}
          </div>
        </details>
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
