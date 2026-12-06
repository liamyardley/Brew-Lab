import type { MethodKind, Stage, StageType } from '../lib/types';
import { METHODS, STAGES, formatParam, nextStage, stageWarnings, totalSeconds } from '../lib/profiles';
import { clamp, formatDuration } from '../lib/util';
import { ProfileGraph } from './ProfileGraph';
import { SliderField } from './ui';
import { Icon } from './Icon';

/** Can stages of this method swap type in place (they share the same sliders)? */
const swappable = (method: MethodKind): boolean => {
  const types = METHODS[method].addable;
  if (types.length < 2) return false;
  const keys = (t: StageType) => STAGES[t].params.map((p) => p.key).join(',');
  return types.every((t) => keys(t) === keys(types[0]));
};

export const StageEditor = ({ method, stages, onChange }: { method: MethodKind; stages: Stage[]; onChange: (s: Stage[]) => void }) => {
  const meta = METHODS[method];
  const warnings = stageWarnings(stages);
  const canSwap = swappable(method);

  const update = (i: number, next: Stage) => onChange(stages.map((s, j) => (j === i ? next : s)));
  const remove = (i: number) => onChange(stages.filter((_, j) => j !== i));
  const move = (i: number, by: number) => {
    const next = [...stages];
    const [s] = next.splice(i, 1);
    next.splice(i + by, 0, s);
    onChange(next);
  };
  const add = (type: StageType) => onChange([...stages, nextStage(method, type, stages)]);
  const swapType = (i: number, type: StageType) => {
    const s = stages[i];
    const values: Record<string, number> = {};
    for (const p of STAGES[type].params) values[p.key] = clamp(s.values[p.key] ?? p.min, p.min, p.max);
    update(i, { ...s, type, values });
  };

  const locked = (i: number) => i === 0 && !!meta.firstStage && stages[0]?.type === meta.firstStage;

  return (
    <div className="stack">
      <div className="card tight">
        <ProfileGraph method={method} stages={stages} />
        <div className="row small muted" style={{ justifyContent: 'space-between' }}>
          <span>{stages.length} stage{stages.length === 1 ? '' : 's'}</span>
          <span className="num">Total {formatDuration(totalSeconds(stages))}</span>
        </div>
      </div>

      {stages.map((s, i) => {
        const def = STAGES[s.type];
        return (
          <div className="stage" key={s.id}>
            <div className="stage-head">
              <span className="stage-num">{i + 1}</span>
              {canSwap && !locked(i) ? (
                <div className="stage-type-switch">
                  {meta.addable.map((t) => (
                    <button key={t} type="button" className={`chip${t === s.type ? ' on' : ''}`} style={{ minHeight: 30, padding: '0 10px' }} onClick={() => swapType(i, t)}>
                      {STAGES[t].label}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="stage-title">{def.label}</span>
              )}
              <span className="spacer" />
              {!locked(i) && (
                <>
                  <button type="button" className="icon-btn sm" aria-label="Move up" disabled={i === 0 || locked(i - 1)} onClick={() => move(i, -1)}><Icon name="up" size={18} /></button>
                  <button type="button" className="icon-btn sm" aria-label="Move down" disabled={i === stages.length - 1} onClick={() => move(i, 1)}><Icon name="down" size={18} /></button>
                  <button type="button" className="icon-btn sm" aria-label="Remove stage" onClick={() => remove(i)}><Icon name="x" size={18} /></button>
                </>
              )}
            </div>
            <div className="hint" style={{ marginTop: -6 }}>
              {s.type === 'taper' ? `From ${prevBar(stages, i)} bar to the pressure below` : def.hint}
            </div>
            {def.params.map((p) => (
              <SliderField
                key={p.key}
                label={p.label}
                value={s.values[p.key] ?? p.min}
                min={p.min}
                max={p.max}
                step={p.step}
                format={(v) => formatParam(p, v)}
                onChange={(v) => update(i, { ...s, values: { ...s.values, [p.key]: v } })}
              />
            ))}
            {warnings[s.id] && <div className="warn-text">{warnings[s.id]}</div>}
          </div>
        );
      })}

      {meta.addable.length > 0 && (
        <div className="segmented">
          {(canSwap ? [meta.addable[0]] : meta.addable).map((t) => (
            <button key={t} type="button" className="btn soft sm" onClick={() => add(t)}>
              <Icon name="plus" size={16} /> {canSwap ? 'Stage' : STAGES[t].label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const prevBar = (stages: Stage[], i: number): string => {
  const b = stages[i - 1]?.values.bar ?? 0;
  return Number.isInteger(b) ? String(b) : b.toFixed(1);
};
