// bArIsta's connection to OpenRouter (docs/BARISTA_PLAN.md section 2).
//
// The key is pasted into Settings on each device and kept in this browser's
// storage only. It is never in the code, the repo, the export file or the
// Drive backup (those only contain the database tables), and it is only ever
// sent to OpenRouter.

const KEY = 'brewlab:openrouter-key';
export const OPENROUTER = 'https://openrouter.ai/api/v1';
export const MODEL = 'google/gemma-4-26b-a4b-it';

export const getKey = (): string | null => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};

export const setKey = (key: string) => {
  try { localStorage.setItem(KEY, key.trim()); } catch { /* private mode */ }
};

export const clearKey = () => {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
};

/** "sk-or-…a1b2": enough to recognise a key without showing it. */
export const maskKey = (key: string) => (key.length > 10 ? `${key.slice(0, 6)}…${key.slice(-4)}` : '••••');

/** A quick sanity check before saving, so a half-pasted key is caught early. */
export const looksLikeKey = (key: string) => /^sk-or-[A-Za-z0-9_-]{20,}$/.test(key.trim());

export interface KeyInfo {
  label?: string;
  /** Dollars spent with this key. */
  usage?: number;
  /** The key's credit limit in dollars, if one is set. */
  limit?: number | null;
  remaining?: number | null;
}

/** Ask OpenRouter about the key: does it work, and how much of its limit is left. */
export const checkKey = async (key: string, fetcher: typeof fetch = fetch): Promise<KeyInfo> => {
  let res: Response;
  try {
    res = await fetcher(`${OPENROUTER}/key`, { headers: { Authorization: `Bearer ${key.trim()}` } });
  } catch {
    throw new Error('Could not reach OpenRouter. Check your connection.');
  }
  if (res.status === 401 || res.status === 403) throw new Error('OpenRouter did not accept that key. Check it was copied in full.');
  if (!res.ok) throw new Error(`OpenRouter replied with an error (${res.status}). Try again in a minute.`);
  const body = (await res.json().catch(() => ({}))) as { data?: { label?: string; usage?: number; limit?: number | null; limit_remaining?: number | null } };
  const d = body.data ?? {};
  return {
    label: d.label,
    usage: d.usage,
    limit: d.limit,
    remaining: d.limit_remaining ?? (typeof d.limit === 'number' && typeof d.usage === 'number' ? d.limit - d.usage : null),
  };
};
