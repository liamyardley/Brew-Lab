import type { GrindGuide, GrindScale } from '../lib/types';
import { guideMid, snapGrind } from '../lib/grind';

/**
 * Big −/+ dial plus slider, locked to one grinder's scale. Guides for the
 * current method show as a band on the track; the first one is where −/+
 * start from when nothing is set yet.
 */
export const GrindControl = ({ scale, value, onChange, guides = [] }: {
  scale: GrindScale; value: number | undefined; onChange: (v: number) => void; guides?: GrindGuide[];
}) => {
  const decimals = (String(scale.step).split('.')[1] || '').length;
  const start = guides[0] ? guideMid(scale, guides[0]) : snapGrind(scale, (scale.min + scale.max) / 2);
  const v = value ?? start;
  const set = (n: number) => onChange(snapGrind(scale, n));
  const pct = (n: number) => ((n - scale.min) / (scale.max - scale.min)) * 100;
  const fmt = (n: number) => n.toFixed(decimals);
  return (
    <div className="grind">
      <div className="grind-main">
        <button type="button" className="step-btn" aria-label="Finer" onClick={() => set(value === undefined ? start : v - scale.step)}>−</button>
        <div className="grind-value" aria-live="polite">
          {value === undefined ? <span className="muted">—</span> : fmt(v)}
          <span className="unit">{scale.unit}</span>
        </div>
        <button type="button" className="step-btn" aria-label="Coarser" onClick={() => set(value === undefined ? start : v + scale.step)}>+</button>
      </div>
      <div className="grind-track">
        <span className="grind-bands">
        {guides.map((g, i) => (
          <span
            key={g.id}
            className={`grind-band${i === 0 ? ' main' : ''}`}
            style={{ left: `${pct(g.min)}%`, width: `${Math.max(1.5, pct(g.max) - pct(g.min))}%` }}
            title={`${g.label}: ${fmt(g.min)}–${fmt(g.max)}`}
          />
        ))}
        </span>
        <input type="range" aria-label="Grind setting" min={scale.min} max={scale.max} step={scale.step} value={v} onChange={(e) => set(Number(e.target.value))} />
      </div>
      <div className="row tiny muted" style={{ justifyContent: 'space-between' }}>
        <span>{scale.min} · finer</span>
        <span>coarser · {scale.max}</span>
      </div>
      {guides.length > 0 && (
        <div className="tags">
          {guides.map((g, i) => {
            const inside = value !== undefined && value >= g.min && value <= g.max;
            return (
              <button key={g.id} type="button" className={`chip guide-chip${i === 0 ? ' main' : ''}${inside ? ' inside' : ''}`} onClick={() => set(guideMid(scale, g))} title="Jump to the middle of this range">
                {g.label} {fmt(g.min)}–{fmt(g.max)}{inside ? ' ✓' : ''}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
