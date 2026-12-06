import type { GrindGuide, GrindScale, Grinder, MethodKind } from './types';
import { clamp, roundToStep } from './util';

/** Snap a value onto the grinder's own scale. */
export const snapGrind = (scale: GrindScale, value: number): number =>
  clamp(roundToStep(value, scale.step, scale.min), scale.min, scale.max);

export const grindOptionsCount = (scale: GrindScale): number =>
  Math.floor((scale.max - scale.min) / scale.step + 1e-9) + 1;

export const formatGrind = (scale: GrindScale | undefined, value: number | undefined): string => {
  if (value === undefined) return '—';
  if (!scale) return String(value);
  const decimals = (String(scale.step).split('.')[1] || '').length;
  return `${value.toFixed(decimals)} ${scale.unit}`.trim();
};

export const isValidScale = (s: Partial<GrindScale>): s is GrindScale =>
  typeof s.min === 'number' && typeof s.max === 'number' && typeof s.step === 'number' &&
  s.step > 0 && s.max > s.min && (s.max - s.min) / s.step <= 2000;

/**
 * Guides for this method, best match first: a guide whose label shares a word
 * with the brewer's name ("Chemex" for "Chemex 6-cup") beats the others.
 */
export const guidesFor = (grinder: Pick<Grinder, 'guides'> | undefined, method: MethodKind, brewerName = ''): GrindGuide[] => {
  const words = brewerName.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const score = (g: GrindGuide) => (words.some((w) => g.label.toLowerCase().includes(w)) ? 1 : 0);
  return (grinder?.guides ?? []).filter((g) => g.method === method).sort((a, b) => score(b) - score(a));
};

export const guideMid = (scale: GrindScale, g: GrindGuide): number => snapGrind(scale, (g.min + g.max) / 2);
