import type { GrindScale } from './types';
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
