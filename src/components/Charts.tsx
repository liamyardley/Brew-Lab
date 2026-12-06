import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ScatterPoint, TrendPoint } from '../lib/insights';
import { relativeDay } from '../lib/util';

// Small single-series SVG charts in the app's accent colour. Tap (or hover)
// anywhere on a chart to read the nearest point underneath it; every chart
// also has its numbers as a table.

const W = 340;
const PAD = { l: 28, r: 12, t: 10, b: 26 };

/** Ratings run 0.5–5; draw the 1–5 gridlines. */
const yRating = (h: number) => (v: number) => PAD.t + (1 - (v - 0.5) / 4.5) * (h - PAD.t - PAD.b);

const nice = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

/** Find the point nearest the pointer, in chart units. */
const useNearest = <T,>(points: T[], pos: (p: T) => [number, number]) => {
  const ref = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const pick = (e: React.PointerEvent) => {
    if (!ref.current || !points.length) return;
    const r = ref.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * (r.height * (W / r.width));
    let best = 0;
    let bestD = Infinity;
    points.forEach((p, i) => {
      const [px, py] = pos(p);
      const d = Math.hypot(px - x, (py - y) * 0.5);
      if (d < bestD) { bestD = d; best = i; }
    });
    setActive(best);
  };
  return { ref, active, setActive, handlers: { onPointerDown: pick, onPointerMove: (e: React.PointerEvent) => e.pointerType === 'mouse' && pick(e) } };
};

const Readout = ({ children }: { children?: ReactNode }) => (
  <div className="chart-readout small" aria-live="polite">{children ?? <span className="muted">Tap a point to read it.</span>}</div>
);

/** Every rated cup as a dot, with the running average of the last five as a line. */
export const TrendChart = ({ points }: { points: TrendPoint[] }) => {
  const H = 180;
  const t0 = new Date(points[0].at).getTime();
  const t1 = new Date(points[points.length - 1].at).getTime();
  const span = Math.max(1, t1 - t0);
  const x = (at: string) => (points.length === 1 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((new Date(at).getTime() - t0) / span) * (W - PAD.l - PAD.r));
  const y = yRating(H);
  const { ref, active, handlers } = useNearest(points, (p) => [x(p.at), y(p.stars)]);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)},${y(p.rolling).toFixed(1)}`).join(' ');
  const a = active !== null ? points[active] : undefined;
  const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  return (
    <div className="chart">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={`Rating over time, ${points.length} cups`} {...handlers}>
        {[1, 2, 3, 4, 5].map((v) => (
          <g key={v}>
            <line className="chart-grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
            <text className="chart-tick" x={PAD.l - 8} y={y(v)} textAnchor="end" dominantBaseline="middle">{v}</text>
          </g>
        ))}
        <text className="chart-tick" x={PAD.l} y={H - 6}>{fmt(points[0].at)}</text>
        {points.length > 1 && <text className="chart-tick" x={W - PAD.r} y={H - 6} textAnchor="end">{fmt(points[points.length - 1].at)}</text>}
        {a && <line className="chart-cross" x1={x(a.at)} x2={x(a.at)} y1={PAD.t} y2={H - PAD.b} />}
        {points.length > 1 && <path className="chart-line" d={line} />}
        {points.map((p, i) => (
          <circle key={p.id} className={`chart-dot${p.kind === 'out' ? ' out' : ''}${i === active ? ' on' : ''}`} cx={x(p.at)} cy={y(p.stars)} r={i === active ? 6 : 4} />
        ))}
      </svg>
      <Readout>
        {a && (
          <Link to={a.kind === 'out' ? `/out/${a.id}` : `/brews/${a.id}`}>
            <span className="strong">{a.stars} beans</span> · {a.label} · {relativeDay(a.at)}
            {points.length > 1 && <span className="muted"> · running average {a.rolling.toFixed(1)}</span>}
          </Link>
        )}
      </Readout>
      <div className="chart-key tiny muted">
        <span><i className="key-dot" /> home brew</span>
        <span><i className="key-dot out" /> tasted out</span>
        {points.length > 1 && <span><i className="key-line" /> average of the last five</span>}
      </div>
    </div>
  );
};

/** Rating against one setting, one dot per brew. */
export const ScatterChart = ({ points, xLabel, format }: { points: ScatterPoint[]; xLabel: string; format: (v: number) => string }) => {
  const H = 190;
  const xs = points.map((p) => p.x);
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 1; x1 += 1; }
  const padX = (x1 - x0) * 0.08;
  x0 -= padX;
  x1 += padX;
  const x = (v: number) => PAD.l + ((v - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const y = yRating(H);
  // Same setting and rating: nudge sideways so both dots show.
  const seen = new Map<string, number>();
  const placed = points.map((p) => {
    const k = `${p.x}|${p.y}`;
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    return { ...p, cx: x(p.x) + (n ? (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 7 : 0), cy: y(p.y) };
  });
  const { ref, active, handlers } = useNearest(placed, (p) => [p.cx, p.cy]);
  const ticks = [x0 + padX, (x0 + x1) / 2, x1 - padX];
  const a = active !== null ? placed[active] : undefined;

  return (
    <div className="chart">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={`Rating against ${xLabel}, ${points.length} brews`} {...handlers}>
        {[1, 2, 3, 4, 5].map((v) => (
          <g key={v}>
            <line className="chart-grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
            <text className="chart-tick" x={PAD.l - 8} y={y(v)} textAnchor="end" dominantBaseline="middle">{v}</text>
          </g>
        ))}
        {ticks.map((t, i) => (
          <text key={i} className="chart-tick" x={x(t)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{format(nice(t))}</text>
        ))}
        {a && <line className="chart-cross" x1={a.cx} x2={a.cx} y1={PAD.t} y2={H - PAD.b} />}
        {placed.map((p, i) => <circle key={p.id} className={`chart-dot${i === active ? ' on' : ''}`} cx={p.cx} cy={p.cy} r={i === active ? 6 : 5} />)}
      </svg>
      <Readout>
        {a && <Link to={`/brews/${a.id}`}><span className="strong">{a.y} beans</span> at {xLabel.toLowerCase()} {format(a.x)} · open brew</Link>}
      </Readout>
    </div>
  );
};

/**
 * Ranked horizontal bars as plain rows: name, a thin bar, and the value in
 * text, so nothing depends on reading the bar alone.
 */
export const BarRows = ({ rows, max, value, note, dot }: {
  rows: { key: string; label: string; v: number; n?: number; colour?: string }[];
  max: number;
  value: (v: number) => string;
  note?: (n: number) => string;
  dot?: boolean;
}) => (
  <div className="bar-rows">
    {rows.map((r) => (
      <div key={r.key} className="bar-row">
        <div className="bar-label ellipsis">
          {dot && r.colour && <span className="dot" style={{ background: r.colour, marginRight: 6 }} />}
          {r.label}
        </div>
        <div className="bar-track"><span style={{ width: `${Math.max(2, (r.v / max) * 100)}%` }} /></div>
        <div className="bar-value num">
          <span className="strong">{value(r.v)}</span>
          {note && r.n !== undefined && <span className="tiny muted"> {note(r.n)}</span>}
        </div>
      </div>
    ))}
  </div>
);

/** The numbers behind a chart. */
export const DataTable = ({ head, rows }: { head: string[]; rows: (string | number)[][] }) => (
  <details className="sub-more" style={{ marginTop: 6 }}>
    <summary>As a table</summary>
    <div style={{ overflowX: 'auto', marginTop: 8 }}>
      <table className="data-table">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </details>
);
