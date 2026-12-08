// bArIsta reads a bean bag: first the photo of the label (thinking off), then
// a web search for the roaster's own page to fill the gaps. The bag always
// wins; the website only fills what the bag doesn't say, and only if the page
// it cites really came back from the search. See docs/BARISTA_PLAN.md.

import { MODEL, OPENROUTER, recordSpend, type AiJob } from './barista';
import { normaliseCountry } from './origins';

// ---- Talking to OpenRouter ----------------------------------------------------

export interface Citation { url: string; title?: string }

export interface AiReply {
  text: string;
  citations: Citation[];
  /** Dollars, when OpenRouter reports it. */
  cost?: number;
}

type Content = string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[];

export interface AiRequest {
  key: string;
  system: string;
  user: Content;
  /** JSON schema the answer must follow. */
  schema?: { name: string; schema: object };
  /** Search the web first (OpenRouter's web plugin, Exa). */
  web?: boolean;
  /** Let the model think before answering (the thinking isn't sent back). */
  think?: boolean;
  /** Which job this is, for the monthly spend tally in Settings. */
  job?: AiJob;
  maxTokens?: number;
}

export class AiError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

const explain = (status: number, detail: string) => {
  if (status === 401 || status === 403) return 'OpenRouter didn’t accept the AI key. Check it in Settings → bArIsta.';
  if (status === 402) return 'The AI key is out of credit (or hit its spending limit). Top up or raise the limit on OpenRouter.';
  if (status === 404) return 'No provider can take this request with your privacy settings right now. Try again later.';
  if (status === 408 || status === 504) return 'bArIsta took too long to answer. Try again.';
  if (status === 429) return 'bArIsta is busy (too many requests). Wait a minute and try again.';
  return `bArIsta couldn’t answer (${status})${detail ? `: ${detail}` : ''}.`;
};

/**
 * One chat request. Only providers that don't keep prompts are used. If no
 * provider offers strict JSON for the request, it's retried once without it
 * (the prompts ask for JSON anyway).
 */
export const askAi = async (req: AiRequest, fetcher: typeof fetch = fetch): Promise<AiReply> => {
  const send = async (strict: boolean) => {
    const body = {
      model: MODEL,
      messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.user }],
      max_tokens: req.maxTokens ?? 1200,
      temperature: 0.2,
      ...(req.schema && strict ? { response_format: { type: 'json_schema', json_schema: { name: req.schema.name, strict: true, schema: req.schema.schema } } } : {}),
      ...(req.web ? { plugins: [{ id: 'web', engine: 'exa', max_results: 5 }] } : {}),
      ...(req.think ? { reasoning: { enabled: true, exclude: true } } : {}),
      provider: { data_collection: 'deny', ...(req.schema && strict ? { require_parameters: true } : {}) },
      usage: { include: true },
    };
    try {
      return await fetcher(`${OPENROUTER}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${req.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new AiError('Couldn’t reach OpenRouter. bArIsta needs a connection.');
    }
  };

  let res = await send(true);
  if (res.status === 404 && req.schema) res = await send(false);
  if (!res.ok) {
    let detail = '';
    try { detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ''; } catch { /* not JSON */ }
    throw new AiError(explain(res.status, detail), res.status);
  }
  const j = (await res.json()) as {
    choices?: { message?: { content?: string; annotations?: { type?: string; url_citation?: { url: string; title?: string } }[] } }[];
    usage?: { cost?: number };
  };
  const msg = j.choices?.[0]?.message;
  recordSpend(req.job ?? 'other', j.usage?.cost);
  return {
    text: msg?.content ?? '',
    citations: (msg?.annotations ?? []).filter((a) => a.type === 'url_citation' && a.url_citation?.url).map((a) => ({ url: a.url_citation!.url, title: a.url_citation!.title })),
    cost: j.usage?.cost,
  };
};

/** The JSON object in a reply, even if it came wrapped in prose or ``` fences. */
export const parseJson = <T,>(text: string): T => {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new AiError('bArIsta’s answer didn’t make sense. Try again.');
  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    throw new AiError('bArIsta’s answer didn’t make sense. Try again.');
  }
};

// ---- What a bag can tell us ----------------------------------------------------

export const ROASTS = ['Light', 'Medium-light', 'Medium', 'Medium-dark', 'Dark'] as const;

export interface BeanFacts {
  name?: string;
  roaster?: string;
  /** YYYY-MM-DD; from the bag only. */
  roastDate?: string;
  originCountry?: string;
  region?: string;
  altitudeMasl?: number;
  process?: string;
  varietal?: string;
  roasterNotes?: string[];
  weightG?: number;
  roastLevel?: (typeof ROASTS)[number];
}

const nullable = (type: string) => ({ type: [type, 'null'] });
const FIELDS = {
  name: nullable('string'),
  roaster: nullable('string'),
  originCountry: nullable('string'),
  region: nullable('string'),
  altitudeMasl: nullable('number'),
  process: nullable('string'),
  varietal: nullable('string'),
  roasterNotes: { type: ['array', 'null'], items: { type: 'string' } },
  roastLevel: { type: ['string', 'null'], enum: [...ROASTS, null] },
};
const LABEL_SCHEMA = {
  name: 'bean_label',
  schema: {
    type: 'object', additionalProperties: false,
    properties: { ...FIELDS, roastDate: nullable('string'), weightG: nullable('number') },
    required: [...Object.keys(FIELDS), 'roastDate', 'weightG'],
  },
};
const PAGE_SCHEMA = {
  name: 'roaster_page',
  schema: {
    type: 'object', additionalProperties: false,
    properties: { found: { type: 'boolean' }, sourceUrl: nullable('string'), ...FIELDS },
    required: ['found', 'sourceUrl', ...Object.keys(FIELDS)],
  },
};

const PERSONA = 'You are bArIsta, the barista inside BrewTheory, a personal coffee log. Be exact. Coffee only.';

export const LABEL_PROMPT = `${PERSONA}

Read the coffee bag in the photo. Copy only what is printed; do not infer or invent.
Use null for anything not on the bag.
- name: the coffee's name as printed (often the farm, washing station or a blend name).
- roaster: the roasting company.
- roastDate: YYYY-MM-DD. If only a "best before" date is shown, use null.
- originCountry: the English country name.
- altitudeMasl: metres above sea level as a number; for a range use the middle.
- roasterNotes: the tasting notes as a list of short phrases, e.g. ["Blueberry", "Milk chocolate"].
- weightG: the bag's net weight in grams.
- roastLevel: one of ${ROASTS.join(', ')}, only if the bag says it.
Answer with JSON only.`;

export const PAGE_PROMPT = `${PERSONA}

The user names a coffee. Using ONLY the web search results provided, find that exact coffee on its roaster's own website
(a shop selling it is the second choice). Copy the details from that page; do not infer or invent.
If no result is clearly this coffee from this roaster, answer {"found": false} with everything else null.
- sourceUrl: the address of the page you used, exactly as in the search results.
- originCountry: the English country name. altitudeMasl: a number in metres; for a range use the middle.
- roasterNotes: the tasting notes as short phrases.
Answer with JSON only.`;

type Raw = { [K in keyof BeanFacts]?: BeanFacts[K] | null } & { found?: boolean; sourceUrl?: string | null };

/** Drop nulls, empty strings and anything malformed; tidy the country. */
export const cleanFacts = (r: Raw, opts: { allowDate: boolean; allowWeight: boolean }): BeanFacts => {
  const s = (v: unknown) => (typeof v === 'string' && v.trim() && !/^(null|n\/?a|unknown)$/i.test(v.trim()) ? v.trim() : undefined);
  const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : undefined);
  const date = s(r.roastDate);
  const notes = Array.isArray(r.roasterNotes) ? r.roasterNotes.map(s).filter((x): x is string => !!x).slice(0, 8) : undefined;
  const out: BeanFacts = {
    name: s(r.name),
    roaster: s(r.roaster),
    roastDate: opts.allowDate && date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : undefined,
    originCountry: normaliseCountry(s(r.originCountry)),
    region: s(r.region),
    altitudeMasl: num(r.altitudeMasl, 100, 3000),
    process: s(r.process),
    varietal: s(r.varietal),
    roasterNotes: notes?.length ? notes : undefined,
    weightG: opts.allowWeight ? num(r.weightG, 50, 5000) : undefined,
    roastLevel: ROASTS.find((x) => x.toLowerCase() === String(r.roastLevel ?? '').toLowerCase()),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as BeanFacts;
};

/** Read the label from a photo (a data: URL). */
export const readLabel = async (key: string, photo: string, fetcher?: typeof fetch) => {
  const r = await askAi({
    key, system: LABEL_PROMPT, schema: LABEL_SCHEMA, maxTokens: 700, job: 'scan',
    user: [{ type: 'text', text: 'Here is the bag.' }, { type: 'image_url', image_url: { url: photo } }],
  }, fetcher);
  return { facts: cleanFacts(parseJson<Raw>(r.text), { allowDate: true, allowWeight: true }), cost: r.cost };
};

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/**
 * Look the coffee up on its roaster's site. Only trusted if the page it says
 * it used is one the search actually returned.
 */
export const lookUpBean = async (key: string, q: { roaster: string; name: string; originCountry?: string }, fetcher?: typeof fetch) => {
  const r = await askAi({
    key, system: PAGE_PROMPT, schema: PAGE_SCHEMA, web: true, maxTokens: 900, job: 'lookup',
    user: `${q.roaster} ${q.name}${q.originCountry ? ` ${q.originCountry}` : ''} coffee`,
  }, fetcher);
  const raw = parseJson<Raw>(r.text);
  const url = typeof raw.sourceUrl === 'string' ? raw.sourceUrl.trim() : '';
  const searched = r.citations.map((c) => host(c.url));
  const trusted = raw.found !== false && /^https?:\/\//.test(url) && (!r.citations.length || searched.includes(host(url)));
  return {
    found: trusted,
    sourceUrl: trusted ? url : undefined,
    site: trusted ? host(url) : undefined,
    facts: trusted ? cleanFacts(raw, { allowDate: false, allowWeight: false }) : {},
    cost: r.cost,
  };
};

/** The details worth a web search for; if the bag (or you) gave them all, the search is skipped. */
export const SEARCH_FOR = ['originCountry', 'region', 'process', 'varietal', 'altitudeMasl'] as const;

/** What's still unknown after reading the bag, counting anything already typed in. */
export const stillMissing = (draft: Pick<BeanDraftLike, (typeof SEARCH_FOR)[number]>, bag: BeanFacts) =>
  SEARCH_FOR.filter((k) => {
    const typed = draft[k];
    const has = typeof typed === 'string' ? !!typed.trim() : typed !== undefined;
    return !has && bag[k] === undefined;
  });

// ---- Putting it into the form ---------------------------------------------------

export type Source = 'bag' | 'web';

export interface BeanDraftLike {
  name: string; roaster: string; roastDate: string; initialWeightG?: number;
  originCountry: string; region: string; altitudeMasl?: number; process: string; varietal: string; roastLevel?: string;
  roasterNotes: string; productUrl: string;
}

/**
 * What to fill in: only fields still empty, the bag before the website. A new
 * bean's default 250 g is replaced by the weight printed on the bag.
 */
export const mergeIntoDraft = <D extends BeanDraftLike>(draft: D, bag: BeanFacts, web: BeanFacts, opts: { isNew: boolean; sourceUrl?: string }) => {
  const patch: Partial<BeanDraftLike> = {};
  const from: Partial<Record<keyof BeanDraftLike, Source>> = {};
  const fill = <K extends keyof BeanDraftLike>(k: K, empty: boolean, b: BeanDraftLike[K] | undefined, w: BeanDraftLike[K] | undefined) => {
    if (!empty) return;
    if (b !== undefined) { patch[k] = b; from[k] = 'bag'; } else if (w !== undefined) { patch[k] = w; from[k] = 'web'; }
  };
  const blank = (v: string) => !v.trim();
  fill('roaster', blank(draft.roaster), bag.roaster, web.roaster);
  fill('name', blank(draft.name), bag.name, web.name);
  fill('roastDate', blank(draft.roastDate), bag.roastDate, undefined);
  fill('originCountry', blank(draft.originCountry), bag.originCountry, web.originCountry);
  fill('region', blank(draft.region), bag.region, web.region);
  fill('altitudeMasl', draft.altitudeMasl === undefined, bag.altitudeMasl, web.altitudeMasl);
  fill('process', blank(draft.process), bag.process, web.process);
  fill('varietal', blank(draft.varietal), bag.varietal, web.varietal);
  fill('roastLevel', !draft.roastLevel, bag.roastLevel, web.roastLevel);
  fill('roasterNotes', blank(draft.roasterNotes), bag.roasterNotes?.join(', '), web.roasterNotes?.join(', '));
  fill('productUrl', blank(draft.productUrl), undefined, opts.sourceUrl);
  if (bag.weightG !== undefined && (draft.initialWeightG === undefined || (opts.isNew && draft.initialWeightG === 250))) {
    patch.initialWeightG = bag.weightG;
    from.initialWeightG = 'bag';
  }
  return { patch: patch as Partial<D>, from };
};

/** Shrink a photo before sending: long side 1280 px, JPEG. Keeps requests small and cheap. */
export const preparePhoto = (file: File, maxSide = 1280): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new AiError('Couldn’t open that photo.')); };
    img.src = url;
  });
