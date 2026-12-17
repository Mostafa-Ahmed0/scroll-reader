import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'sepia' | 'dark' | 'black';
export type FontChoice = 'serif' | 'sans';

export interface Settings {
  theme: Theme;
  font: FontChoice;
  fontSize: number; // px
  lineHeight: number;
  width: number; // max line length in characters (ch)
  justify: boolean;
}

export const DEFAULT_SETTINGS: Settings = { theme: 'light', font: 'serif', fontSize: 19, lineHeight: 1.6, width: 66, justify: false };

export const LIMITS = {
  fontSize: { min: 14, max: 32, step: 1 },
  lineHeight: { min: 1.2, max: 2.2, step: 0.1 },
  width: { min: 35, max: 100, step: 1 },
} as const;

const KEY = 'scroll-reader.settings';
const THEMES: Theme[] = ['light', 'sepia', 'dark', 'black'];

const clamp = (v: unknown, lim: { min: number; max: number }, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(lim.max, Math.max(lim.min, v)) : fallback;

/** Anything read from storage goes through here, so a bad value can never break the reader. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const d = DEFAULT_SETTINGS;
  return {
    theme: THEMES.includes(r.theme as Theme) ? (r.theme as Theme) : d.theme,
    font: r.font === 'sans' || r.font === 'serif' ? r.font : d.font,
    fontSize: clamp(r.fontSize, LIMITS.fontSize, d.fontSize),
    lineHeight: Math.round(clamp(r.lineHeight, LIMITS.lineHeight, d.lineHeight) * 10) / 10,
    width: clamp(r.width, LIMITS.width, d.width),
    justify: typeof r.justify === 'boolean' ? r.justify : d.justify,
  };
}

function load(): Settings {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  current = sanitizeSettings({ ...current, ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // storage full or blocked: keep the settings for this visit only
  }
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getSettings,
  );
}
