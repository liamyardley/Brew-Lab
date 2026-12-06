import { useRef } from 'react';
import { BALANCE, type BalanceKey } from '../lib/tasting';
import { clamp } from '../lib/util';

type Values = Partial<Record<BalanceKey, number>>;

const N = BALANCE.length;
const angle = (i: number) => (-90 + (360 / N) * i) * (Math.PI / 180);

/**
 * Five-axis taste profile (aroma, acidity, sweetness, body, bitterness), 1–5.
 * With `onChange`, tap or drag along an axis to set it.
 * With `mini`, it is a small label-free glyph for list rows.
 */
export const Radar = ({ values, size = 240, mini = false, onChange, compare }: {
  values: Values; size?: number; mini?: boolean; onChange?: (key: BalanceKey, v: number) => void;
  /** Optional second, fainter shape (e.g. the bean's average). */
  compare?: Values;
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const pad = mini ? 3 : 46;
  const vb = 200 + pad * 2;
  const c = vb / 2;
  const R = 100;
  const pt = (i: number, v: number) => [c + Math.cos(angle(i)) * (R * v) / 5, c + Math.sin(angle(i)) * (R * v) / 5] as const;
  const shape = (vals: Values) => BALANCE.map((b, i) => pt(i, vals[b.key] ?? 0).map((n) => n.toFixed(1)).join(',')).join(' ');
  const anySet = BALANCE.some((b) => values[b.key] !== undefined);

  const pick = (e: React.PointerEvent) => {
    if (!onChange || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * vb - c;
    const y = ((e.clientY - rect.top) / rect.height) * vb - c;
    const dist = Math.hypot(x, y);
    if (!dragging.current && dist < 8) return; // a tap on the very centre means nothing
    // Nearest axis by angle.
    const a = Math.atan2(y, x);
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < N; i++) {
      const d = Math.abs(Math.atan2(Math.sin(a - angle(i)), Math.cos(a - angle(i))));
      if (d < bestD) { bestD = d; best = i; }
    }
    const along = dist * Math.cos(bestD);
    const v = clamp(Math.round((along / R) * 5 * 2) / 2, 1, 5);
    onChange(BALANCE[best].key, v);
  };

  return (
    <svg
      ref={svgRef}
      className={`radar${mini ? ' mini' : ''}${onChange ? ' interactive' : ''}`}
      viewBox={`0 0 ${vb} ${vb}`}
      width={mini ? size : undefined}
      height={mini ? size : undefined}
      role="img"
      aria-label={`Taste profile: ${BALANCE.map((b) => `${b.short} ${values[b.key] ?? 'not set'}`).join(', ')}`}
      onPointerDown={onChange ? (e) => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); pick(e); } : undefined}
      onPointerMove={onChange ? (e) => dragging.current && pick(e) : undefined}
      onPointerUp={onChange ? () => { dragging.current = false; } : undefined}
      onPointerCancel={onChange ? () => { dragging.current = false; } : undefined}
    >
      {[1, 2, 3, 4, 5].map((ring) => (
        <polygon key={ring} className={`radar-ring${ring === 5 ? ' outer' : ''}`} points={BALANCE.map((_, i) => pt(i, ring).join(',')).join(' ')} />
      ))}
      {!mini && BALANCE.map((b, i) => {
        const [x, y] = pt(i, 5);
        return <line key={b.key} className="radar-axis" x1={c} y1={c} x2={x} y2={y} />;
      })}
      {compare && <polygon className="radar-compare" points={shape(compare)} />}
      {anySet && <polygon className="radar-shape" points={shape(values)} />}
      {!mini && BALANCE.map((b, i) => {
        const v = values[b.key];
        if (v === undefined) return null;
        const [x, y] = pt(i, v);
        return <circle key={b.key} className="radar-dot" cx={x} cy={y} r={onChange ? 6 : 4} />;
      })}
      {!mini && BALANCE.map((b, i) => {
        const [x, y] = pt(i, 5.9);
        const v = values[b.key];
        const anchor = Math.abs(x - c) < 10 ? 'middle' : x > c ? 'start' : 'end';
        return (
          <text key={b.key} className={`radar-label${v === undefined ? ' unset' : ''}`} x={x} y={y} textAnchor={anchor} dominantBaseline="middle">
            {b.short}{v !== undefined && <tspan className="radar-val"> {v % 1 ? v.toFixed(1) : v}</tspan>}
          </text>
        );
      })}
    </svg>
  );
};
