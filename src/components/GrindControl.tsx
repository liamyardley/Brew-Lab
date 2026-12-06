import type { GrindScale } from '../lib/types';
import { snapGrind } from '../lib/grind';

/** Big −/+ dial plus slider, locked to one grinder's scale. */
export const GrindControl = ({ scale, value, onChange }: { scale: GrindScale; value: number | undefined; onChange: (v: number) => void }) => {
  const decimals = (String(scale.step).split('.')[1] || '').length;
  const mid = snapGrind(scale, (scale.min + scale.max) / 2);
  const v = value ?? mid;
  const set = (n: number) => onChange(snapGrind(scale, n));
  return (
    <div className="grind">
      <div className="grind-main">
        <button type="button" className="step-btn" aria-label="Finer" onClick={() => set(v - scale.step)}>−</button>
        <div className="grind-value" aria-live="polite">
          {value === undefined ? <span className="muted">—</span> : v.toFixed(decimals)}
          <span className="unit">{scale.unit}</span>
        </div>
        <button type="button" className="step-btn" aria-label="Coarser" onClick={() => set(v + scale.step)}>+</button>
      </div>
      <input type="range" aria-label="Grind setting" min={scale.min} max={scale.max} step={scale.step} value={v} onChange={(e) => set(Number(e.target.value))} />
      <div className="row tiny muted" style={{ justifyContent: 'space-between' }}>
        <span>{scale.min} · finer</span>
        <span>coarser · {scale.max}</span>
      </div>
    </div>
  );
};
