import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import { clamp, parseNum, roundToStep } from '../lib/util';

// ---- Page chrome -----------------------------------------------------------

export const Page = ({ title, back, actions, children }: { title: string; back?: string | true; actions?: ReactNode; children: ReactNode }) => {
  const navigate = useNavigate();
  useEffect(() => {
    document.title = title === 'BrewTheory' ? 'BrewTheory' : `${title} · BrewTheory`;
  }, [title]);
  return (
    <>
      <header className="topbar">
        {back && (
          <button className="icon-btn back" aria-label="Back" onClick={() => (back === true ? navigate(-1) : navigate(back))}>
            <Icon name="back" />
          </button>
        )}
        <h1>{title}</h1>
        {actions && <div className="topbar-actions">{actions}</div>}
      </header>
      <main className="page">{children}</main>
    </>
  );
};

export const Section = ({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) => (
  <section className="section">
    {(title || action) && (
      <div className="section-head">
        {title && <h2>{title}</h2>}
        {action}
      </div>
    )}
    {children}
  </section>
);

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty card">
    <h3>{title}</h3>
    {children}
  </div>
);

export const ListLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="list-item">
    <div className="grow" style={{ flex: 1, minWidth: 0 }}>{children}</div>
    <span className="chev"><Icon name="chev" size={18} /></span>
  </Link>
);

// ---- Fields ----------------------------------------------------------------

export const Field = ({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) => (
  <div className="field">
    <label>{label}</label>
    {children}
    {hint && <div className="hint">{hint}</div>}
  </div>
);

export const TextInput = ({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) => (
  <input className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
);

/**
 * A text box that holds a number. Keeps the raw text while typing (so "1." or
 * "" are allowed) and reports the parsed value, or undefined when empty.
 */
export const NumberInput = ({
  value, onChange, suffix, big, placeholder, decimal = true, ariaLabel,
}: {
  value: number | undefined; onChange: (v: number | undefined) => void; suffix?: string; big?: boolean;
  placeholder?: string; decimal?: boolean; ariaLabel?: string;
}) => {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      if (parseNum(text) !== value) setText(value === undefined ? '' : String(value));
    }
  }, [value, text]);
  return (
    <div className="input-wrap">
      <input
        className={`input${big ? ' big' : ''}`}
        inputMode={decimal ? 'decimal' : 'numeric'}
        value={text}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseNum(e.target.value);
          last.current = n;
          onChange(n);
        }}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </div>
  );
};

/** Text box for times typed as "2:45" or "165". */
export const DurationInput = ({ value, onChange, placeholder }: { value: number | undefined; onChange: (v: number | undefined) => void; placeholder?: string }) => {
  const fmt = (v: number | undefined) => (v === undefined ? '' : v >= 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : String(v));
  const [text, setText] = useState(fmt(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(fmt(value));
    }
  }, [value]);
  return (
    <div className="input-wrap">
      <input
        className="input"
        inputMode="numeric"
        value={text}
        placeholder={placeholder ?? 'm:ss'}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseDuration(e.target.value);
          last.current = v;
          onChange(v);
        }}
      />
      <span className="suffix">{text.includes(':') ? 'm:s' : 's'}</span>
    </div>
  );
};

export const parseDuration = (t: string): number | undefined => {
  const s = t.trim();
  if (!s) return undefined;
  if (s.includes(':')) {
    const [m, sec] = s.split(':');
    const mm = Number(m || 0);
    const ss = Number(sec || 0);
    if (!Number.isFinite(mm) || !Number.isFinite(ss)) return undefined;
    return Math.round(mm * 60 + ss);
  }
  const n = parseNum(s);
  return n === undefined ? undefined : Math.round(n);
};

export const Segmented = <T extends string>({ options, value, onChange, allowNone }: {
  options: { value: T; label: string }[]; value: T | undefined; onChange: (v: T | undefined) => void; allowNone?: boolean;
}) => (
  <div className="segmented" role="radiogroup">
    {options.map((o) => (
      <button
        type="button"
        key={o.value}
        role="radio"
        aria-checked={value === o.value}
        className={`chip${value === o.value ? ' on' : ''}`}
        onClick={() => onChange(allowNone && value === o.value ? undefined : o.value)}
      >
        {o.label}
      </button>
    ))}
  </div>
);

/** Slider with − / + buttons, snapping to `step`. */
export const SliderField = ({
  label, value, min, max, step, onChange, format,
}: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string;
}) => {
  const set = (v: number) => onChange(clamp(roundToStep(v, step, min), min, max));
  return (
    <div className="slider-field">
      <div className="slider-top">
        <span className="label">{label}</span>
        <span className="slider-value">{format(value)}</span>
      </div>
      <div className="slider-row">
        <button type="button" className="step-btn" aria-label={`Less ${label}`} onClick={() => set(value - step)}>−</button>
        <input
          type="range" min={min} max={max} step={step} value={value} aria-label={label}
          onChange={(e) => set(Number(e.target.value))}
        />
        <button type="button" className="step-btn" aria-label={`More ${label}`} onClick={() => set(value + step)}>+</button>
      </div>
    </div>
  );
};

export const More = ({ title, open, children, badge }: { title: string; open?: boolean; children: ReactNode; badge?: ReactNode }) => (
  <details className="more" open={open}>
    <summary>
      {title}
      {badge}
      <span className="chev"><Icon name="chev" size={18} /></span>
    </summary>
    <div className="more-body">{children}</div>
  </details>
);

// ---- Toast -----------------------------------------------------------------

const ToastCtx = createContext<(msg: string) => void>(() => {});

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </ToastCtx.Provider>
  );
};

export const useToast = () => useContext(ToastCtx);
