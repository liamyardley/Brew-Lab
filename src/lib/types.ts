// Core data shapes. Everything is stored in IndexedDB (see db.ts) and
// exported/imported as one JSON document (see backup.ts), so keep these
// plain and serialisable.

export type MethodKind = 'espresso' | 'filter' | 'immersion' | 'coldbrew';

export interface Bean {
  id: string;
  name: string;
  roaster: string;
  originCountry?: string;
  region?: string;
  altitudeMasl?: number;
  process?: string;
  varietal?: string;
  roastLevel?: string;
  /** YYYY-MM-DD */
  roastDate?: string;
  initialWeightG: number;
  remainingWeightG: number;
  roasterNotes: string[];
  discoveredNotes: string[];
  productUrl?: string;
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Brewer {
  id: string;
  name: string;
  method: MethodKind;
  productUrl?: string;
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GrindScale {
  min: number;
  max: number;
  step: number;
  /** Display word, e.g. "clicks", "dial", "µm". */
  unit: string;
}

export interface Grinder {
  id: string;
  name: string;
  scale: GrindScale;
  productUrl?: string;
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * One step of a brew profile. Which `values` keys exist depends on `type`;
 * the stage registry in profiles.ts is the source of truth for that.
 */
export interface Stage {
  id: string;
  type: StageType;
  values: Record<string, number>;
}

export type StageType =
  | 'preinfusion'
  | 'hold'
  | 'taper'
  | 'bloom'
  | 'pour'
  | 'drawdown'
  | 'steep'
  | 'stir'
  | 'press'
  | 'coldsteep';

export interface Profile {
  id: string;
  name: string;
  method: MethodKind;
  stages: Stage[];
  /** Shipped with the app. Can be copied but not edited or deleted. */
  builtIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Brew {
  id: string;
  method: MethodKind;
  beanId: string;
  brewerId: string;
  grinderId?: string;
  grindSetting?: number;
  doseG: number;
  /** Espresso: yield in the cup. Everything else: water poured. */
  outG: number;
  waterTempC?: number;
  /** Measured total time, as opposed to the planned profile. */
  totalTimeS?: number;
  /** Snapshot of the stages used — kept even if the profile changes later. */
  stages: Stage[];
  profileId?: string;
  profileName?: string;
  notes?: string;
  brewedAt: string;
  createdAt: string;
  updatedAt: string;
}
