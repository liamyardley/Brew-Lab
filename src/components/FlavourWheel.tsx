import { FLAVOUR_WHEEL, familyWeight, groupWeight, type FlavourFamily } from '../lib/flavours';

// Geometry: angles in degrees, 0 at the top, clockwise.
const pt = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)] as const;
};

/** An annular sector from r0 to r1 between angles a0 and a1. */
const sector = (r0: number, r1: number, a0: number, a1: number): string => {
  if (a1 - a0 >= 359.99) {
    // A full ring: two half arcs.
    return `${sector(r0, r1, a0, a0 + 180)} ${sector(r0, r1, a0 + 180, a1)}`;
  }
  const large = a1 - a0 > 180 ? 1 : 0;
  const [x0, y0] = pt(r1, a0);
  const [x1, y1] = pt(r1, a1);
  if (r0 <= 0) return `M0,0 L${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} Z`;
  const [x2, y2] = pt(r0, a1);
  const [x3, y3] = pt(r0, a0);
  return `M${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`;
};

const tint = (colour: string, pct: number) => `color-mix(in srgb, ${colour} ${pct}%, var(--surface))`;

/**
 * A segment's label, laid along the radius or around the ring (whichever fits
 * a bigger font), and turned so it never reads upside down. Long names split
 * onto two lines at " / ", and the font shrinks to fit.
 */
const RadialLabel = ({ name, r0, r1, mid, span, base, selected, bold }: {
  name: string; r0: number; r1: number; mid: number; span: number; base: number; selected: boolean; bold?: boolean;
}) => {
  const rm = (r0 + r1) / 2;
  const lines = name.includes(' / ') ? name.split(' / ').map((l, i, all) => (i < all.length - 1 ? `${l} /` : l)) : [name];
  const longest = Math.max(...lines.map((l) => l.length));
  const depth = r1 - r0 - 8;
  const arc = (Math.PI * rm * span) / 180; // room across the segment
  // Radial: text runs outward. Tangential: text runs around the ring, which
  // suits wide, shallow segments. Use whichever allows the bigger font.
  const radial = Math.min(base, depth / (longest * 0.56), (arc - 2) / (lines.length * 1.15));
  const chord = 2 * rm * Math.sin((Math.min(span, 180) * Math.PI) / 360) * 0.85;
  const around = Math.min(base, chord / (longest * 0.56), depth / (lines.length * 1.2));
  const tangential = around > radial + 0.5;
  const size = Math.max(radial, around);
  if (size < 5.5) return null;
  let transform: string;
  if (tangential) {
    const bottom = mid > 90 && mid < 270;
    transform = bottom ? `rotate(${mid + 180}) translate(0 ${rm})` : `rotate(${mid}) translate(0 ${-rm})`;
  } else {
    const flip = mid > 180;
    transform = `rotate(${mid - 90 + (flip ? 180 : 0)}) translate(${flip ? -rm : rm} 0)`;
  }
  return (
    <text
      className={`wheel-label${selected ? ' on' : ''}`}
      transform={transform}
      textAnchor="middle"
      style={{ fontSize: size, fontWeight: bold || selected ? 700 : 550 }}
    >
      {lines.map((l, i) => (
        <tspan key={i} x={0} dy={i === 0 ? `${(-(lines.length - 1) * 1.15) / 2 + 0.35}em` : '1.15em'}>{l}</tspan>
      ))}
    </text>
  );
};

/**
 * Sunburst flavour wheel. With no `focus`, it shows all nine families and
 * their groups; tapping anywhere in a family zooms into it. Zoomed in, the
 * centre is the family, then its groups, then the specific notes — tap any of
 * them to select it.
 */
export const FlavourWheel = ({ focus, onFocus, selected, onToggle }: {
  focus?: FlavourFamily;
  onFocus: (f: FlavourFamily | undefined) => void;
  selected: Set<string>;
  onToggle: (name: string) => void;
}) => {
  const isOn = (n: string) => selected.has(n.toLowerCase());
  const countIn = (f: FlavourFamily) =>
    f.groups.reduce((c, g) => c + (isOn(g.name) ? 1 : 0) + g.notes.filter(isOn).length, 0);

  if (!focus) {
    const total = FLAVOUR_WHEEL.reduce((n, f) => n + familyWeight(f), 0);
    let a = 0;
    return (
      <svg className="wheel" viewBox="-210 -210 420 420" role="group" aria-label="Flavour wheel: pick a family">
        {FLAVOUR_WHEEL.map((f) => {
          const span = (familyWeight(f) / total) * 360;
          const a0 = a;
          a += span;
          const n = countIn(f) + (isOn(f.name) ? 1 : 0);
          let g0 = a0;
          return (
            <g key={f.name} className="wheel-family" onClick={() => onFocus(f)}>
              <path d={sector(40, 118, a0, a0 + span)} style={{ fill: isOn(f.name) ? f.colour : tint(f.colour, 78) }} className="wheel-seg" />
              {f.groups.map((g) => {
                const gs = (groupWeight(g) / familyWeight(f)) * span;
                const start = g0;
                g0 += gs;
                return (
                  <g key={g.name}>
                    <path d={sector(118, 205, start, start + gs)} style={{ fill: isOn(g.name) || g.notes.some(isOn) ? f.colour : tint(f.colour, 38) }} className="wheel-seg" />
                    <RadialLabel name={g.name} r0={118} r1={205} mid={start + gs / 2} span={gs} base={10} selected={isOn(g.name) || g.notes.some(isOn)} />
                  </g>
                );
              })}
              <RadialLabel name={n ? `${f.name} · ${n}` : f.name} r0={40} r1={118} mid={a0 + span / 2} span={span} base={12} selected={isOn(f.name)} bold />
            </g>
          );
        })}
        <circle r={40} className="wheel-hub" />
        <text className="wheel-hub-text" textAnchor="middle" dy="-0.2em">Tap a</text>
        <text className="wheel-hub-text" textAnchor="middle" dy="1em">family</text>
      </svg>
    );
  }

  const total = familyWeight(focus);
  let a = 0;
  return (
    <svg className="wheel" viewBox="-210 -210 420 420" role="group" aria-label={`${focus.name} flavours`}>
      {focus.groups.map((g) => {
        const span = (groupWeight(g) / total) * 360;
        const a0 = a;
        a += span;
        const leaf = g.notes.length === 0;
        const step = span / Math.max(1, g.notes.length);
        return (
          <g key={g.name}>
            <path
              d={sector(58, leaf ? 205 : 125, a0, a0 + span)}
              style={{ fill: isOn(g.name) ? focus.colour : tint(focus.colour, 62) }}
              className="wheel-seg tappable"
              onClick={() => onToggle(g.name)}
            >
              <title>{g.name}</title>
            </path>
            <RadialLabel name={g.name} r0={58} r1={leaf ? 205 : 125} mid={a0 + span / 2} span={span} base={leaf ? 12 : 11} selected={isOn(g.name)} bold />
            {g.notes.map((n, i) => {
              const s0 = a0 + i * step;
              return (
                <g key={n} onClick={() => onToggle(n)} className="tappable">
                  <path d={sector(125, 205, s0, s0 + step)} style={{ fill: isOn(n) ? focus.colour : tint(focus.colour, 30) }} className="wheel-seg">
                    <title>{n}</title>
                  </path>
                  <RadialLabel name={n} r0={125} r1={205} mid={s0 + step / 2} span={step} base={12} selected={isOn(n)} />
                </g>
              );
            })}
          </g>
        );
      })}
      <g className="tappable" onClick={() => onToggle(focus.name)}>
        <circle r={58} className="wheel-hub" style={{ fill: isOn(focus.name) ? focus.colour : tint(focus.colour, 85) }} />
        {focus.name.split(' / ').map((l, i, all) => (
          <text key={l} className={`wheel-hub-name${isOn(focus.name) ? ' on' : ''}`} textAnchor="middle" dy={`${(i - (all.length - 1) / 2) * 1.15 + 0.35}em`}>
            {i < all.length - 1 ? `${l} /` : l}
          </text>
        ))}
      </g>
    </svg>
  );
};
