export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  sensitivity: number;
  invertY: boolean;
  fov: number;
  master: number;
  music: number;
  sfx: number;
  quality: Quality;
}

export const DEFAULT_SETTINGS: Settings = { sensitivity: 1, invertY: false, fov: 75, master: 0.8, music: 0.5, sfx: 0.8, quality: 'medium' };
const KEY = 'supplyx/settings';

const clamp = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return {
      sensitivity: clamp(raw.sensitivity, 0.2, 3, DEFAULT_SETTINGS.sensitivity),
      invertY: raw.invertY === true,
      fov: clamp(raw.fov, 60, 100, DEFAULT_SETTINGS.fov),
      master: clamp(raw.master, 0, 1, DEFAULT_SETTINGS.master),
      music: clamp(raw.music, 0, 1, DEFAULT_SETTINGS.music),
      sfx: clamp(raw.sfx, 0, 1, DEFAULT_SETTINGS.sfx),
      quality: raw.quality === 'low' || raw.quality === 'high' ? raw.quality : 'medium',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}
