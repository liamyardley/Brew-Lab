export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const nowIso = (): string => new Date().toISOString();

/** Today's date in local time as YYYY-MM-DD. */
export const todayLocal = (d = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Round to the number of decimals implied by `step` (0.1 → 1, 0.25 → 2). */
export const roundToStep = (value: number, step: number, base = 0): number => {
  const decimals = Math.max(0, (String(step).split('.')[1] || '').length);
  const snapped = Math.round((value - base) / step) * step + base;
  return Number(snapped.toFixed(decimals));
};

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** "1:2.0" for espresso-ish ratios, "1:16.7" for filter. Null when not computable. */
export const formatRatio = (doseG?: number, outG?: number): string | null => {
  if (!doseG || !outG || doseG <= 0 || outG <= 0) return null;
  return `1:${(outG / doseG).toFixed(1)}`;
};

/** 45 → "45s", 75 → "1:15", 3600 → "1:00:00". */
export const formatDuration = (seconds: number): string => {
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
};

/** Whole days between a YYYY-MM-DD roast date and a moment (local calendar days). */
export const daysOffRoast = (roastDate: string | undefined, at: Date | string = new Date()): number | null => {
  if (!roastDate) return null;
  const [y, m, d] = roastDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const roast = new Date(y, m - 1, d);
  const when = typeof at === 'string' ? new Date(at) : at;
  const day = new Date(when.getFullYear(), when.getMonth(), when.getDate());
  return Math.round((day.getTime() - roast.getTime()) / 86_400_000);
};

const rtf = typeof Intl !== 'undefined' ? new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' }) : null;

/** "today", "yesterday", "3 days ago", or a short date for older entries. */
export const relativeDay = (iso: string, now = new Date()): string => {
  const then = new Date(iso);
  const a = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.round((a - b) / 86_400_000);
  if (days > -7 && rtf) return rtf.format(days, 'day');
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: then.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
};

export const timeOfDay = (iso: string): string =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Parse a number from a text field; empty → undefined. */
export const parseNum = (text: string): number | undefined => {
  const t = text.trim().replace(',', '.');
  if (t === '') return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};

/** Split "Blueberry, milk chocolate; jasmine" into tidy tags. */
export const parseTags = (text: string): string[] =>
  Array.from(
    new Set(
      text
        .split(/[,;\n]/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => t.charAt(0).toUpperCase() + t.slice(1)),
    ),
  );

/** An ISO time as the value of a datetime-local input (local time, to the minute). */
export const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
