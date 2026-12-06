// What this device remembers about Drive backup: whether the user connected,
// whether auto-backup is on, and the last backup/result. Kept in localStorage
// (it is per-device by nature) with a tiny subscribe API for React.

import { useSyncExternalStore } from 'react';

export interface DriveState {
  connected: boolean;
  autoBackup: boolean;
  lastBackupAt?: string;
  lastBackupCounts?: { brews: number; beans: number };
  /** Set when an automatic backup was skipped or failed, cleared on success. */
  lastProblem?: string;
}

const KEY = 'brewlab:drive';
const initial: DriveState = { connected: false, autoBackup: true };

const read = (): DriveState => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...initial, ...(JSON.parse(raw) as Partial<DriveState>) } : initial;
  } catch {
    return initial;
  }
};

let state = read();
const listeners = new Set<() => void>();

export const getDriveState = () => state;

export const setDriveState = (patch: Partial<DriveState>) => {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useDriveState = () => useSyncExternalStore(subscribe, getDriveState, getDriveState);

/** Whole days since the last backup, or null if there has never been one. */
export const daysSinceBackup = (s: DriveState, now = Date.now()): number | null =>
  s.lastBackupAt ? Math.floor((now - new Date(s.lastBackupAt).getTime()) / 86_400_000) : null;
