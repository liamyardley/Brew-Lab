import type { MethodKind, Stage } from '../lib/types';
import { METHODS, STAGES, profilePoints, stageSeconds, totalSeconds } from '../lib/profiles';
import { formatDuration } from '../lib/util';

const W = 320;
const PAD_L = 30;
const PAD_R = 8;
const PAD_T = 16;
const PAD_B = 18;

/** Pressure (espresso) or water (filter) over time; step blocks for the rest. */
export const ProfileGraph = ({ method, stages, height = 120 }: { method: MethodKind; stages: Stage[]; height?: number }) => {
  const meta = METHODS[method];
  const total = Math.max(1, totalSeconds(stages));
  const iw = W - PAD_L - PAD_R;
  const ih = height - PAD_T - PAD_B;
  const x = (t: number) => PAD_L + (t / total) * iw;

  if (meta.graph === 'segments') {
    let t = 0;
    const segH = Math.min(36, ih);
    const y0 = PAD_T + (ih - segH) / 2;
    return (
      <svg className="graph" viewBox={`0 0 ${W} ${height}`} role="img" aria-label="Profile steps">
        {stages.map((s, i) => {
          const d = stageSeconds(s);
          const x0 = x(t);
          const w = Math.max(2, x(t + d) - x0);
          t += d;
          return (
            <g key={s.id}>
              <rect className="seg" x={x0} y={y0} width={w} height={segH} rx={6} />
              {w > 34 && (
                <text className="seg-label" x={x0 + w / 2} y={y0 + segH / 2 + 3.5} textAnchor="middle">
                  {w > 60 ? STAGES[s.type].label : `${i + 1}`}
                </text>
              )}
            </g>
          );
        })}
        <line className="axis" x1={PAD_L} x2={W - PAD_R} y1={height - PAD_B} y2={height - PAD_B} />
        <text x={PAD_L} y={height - 4}>0</text>
        <text x={W - PAD_R} y={height - 4} textAnchor="end">{formatDuration(total)}</text>
      </svg>
    );
  }

  const pts = profilePoints(method, stages);
  const maxData = Math.max(...pts.map((p) => p.y), 0);
  const yMax = method === 'espresso' ? Math.max(10, Math.ceil(maxData)) : Math.max(50, Math.ceil((maxData * 1.1) / 50) * 50);
  const y = (v: number) => PAD_T + ih - (v / yMax) * ih;
  const ticks = method === 'espresso' ? [0, 3, 6, 9].filter((v) => v <= yMax) : [0, yMax / 2, yMax].map(Math.round);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const area = `${path} L${x(pts[pts.length - 1].t).toFixed(1)},${y(0)} L${x(0)},${y(0)} Z`;

  // Faint markers where each stage starts.
  let t = 0;
  const bounds = stages.map((s) => {
    const at = t;
    t += stageSeconds(s);
    return at;
  });

  return (
    <svg className="graph" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${meta.graphLabel} over time`}>
      {ticks.map((v) => (
        <g key={v}>
          <line className="grid" x1={PAD_L} x2={W - PAD_R} y1={y(v)} y2={y(v)} />
          <text x={PAD_L - 4} y={y(v) + 3} textAnchor="end">{v}</text>
        </g>
      ))}
      {bounds.slice(1).map((b, i) => (
        <line key={i} className="grid" x1={x(b)} x2={x(b)} y1={PAD_T} y2={height - PAD_B} />
      ))}
      <path className="area" d={area} />
      <path className="line" d={path} />
      <line className="axis" x1={PAD_L} x2={W - PAD_R} y1={height - PAD_B} y2={height - PAD_B} />
      <text x={PAD_L} y={height - 4}>0</text>
      <text x={W - PAD_R} y={height - 4} textAnchor="end">{formatDuration(total)}</text>
      <text x={PAD_L + 4} y={PAD_T - 6} style={{ fontSize: 9 }}>{meta.graphUnit}</text>
    </svg>
  );
};
