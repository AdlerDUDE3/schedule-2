export interface Appearance {
  name: string;
  build: number;
  skin: number;
  face: number;
  eyes: number;
  eyeColor: number;
  brows: number;
  mouth: number;
  facialHair: number;
  hair: number;
  hairColor: number;
  topStyle: number;
  topColor: number;
  pantsStyle: number;
  pantsColor: number;
  shoesColor: number;
  hat: number;
  hatColor: number;
  glasses: number;
}

export function defaultAppearance(): Appearance {
  return { name: 'Player', build: 1, skin: 3, face: 0, eyes: 0, eyeColor: 0, brows: 0, mouth: 0, facialHair: 0, hair: 1, hairColor: 1, topStyle: 0, topColor: 4, pantsStyle: 0, pantsColor: 2, shoesColor: 0, hat: 0, hatColor: 0, glasses: 0 };
}

type NumericKey = Exclude<keyof Appearance, 'name'>;

export const OPTION_COUNTS: Record<NumericKey, number> = {
  build: 3,
  skin: 12,
  face: 3,
  eyes: 6,
  eyeColor: 8,
  brows: 5,
  mouth: 5,
  facialHair: 5,
  hair: 10,
  hairColor: 12,
  topStyle: 4,
  topColor: 12,
  pantsStyle: 3,
  pantsColor: 12,
  shoesColor: 12,
  hat: 3,
  hatColor: 12,
  glasses: 4,
};

export const OPTION_LABELS: Record<NumericKey, string[] | null> = {
  build: ['Slim', 'Average', 'Stocky'],
  skin: null,
  face: ['Round', 'Strong Jaw', 'Long'],
  eyes: ['Bright', 'Wide', 'Happy', 'Sharp', 'Side-Eye', 'Sparkly'],
  eyeColor: null,
  brows: ['Natural', 'Thick', 'Thin', 'Angry', 'Worried'],
  mouth: ['Smirk', 'Grin', 'Flat', 'Frown', 'Open'],
  facialHair: ['None', 'Stubble', 'Mustache', 'Goatee', 'Full Beard'],
  hair: ['Bald', 'Buzz', 'Short', 'Side Part', 'Spiky', 'Curly', 'Afro', 'Bun', 'Long', 'Mohawk'],
  hairColor: null,
  topStyle: ['T-Shirt', 'Hoodie', 'Jacket', 'Tank Top'],
  topColor: null,
  pantsStyle: ['Jeans', 'Cargo', 'Shorts'],
  pantsColor: null,
  shoesColor: null,
  hat: ['None', 'Cap', 'Beanie'],
  hatColor: null,
  glasses: ['None', 'Round', 'Square', 'Shades'],
};

export const SKIN_TONES = ['#fde3cf', '#f6cfae', '#eebf94', '#e0a87c', '#c98e62', '#b07850', '#966040', '#7c4c32', '#633a26', '#4c2c1e', '#f1c7a8', '#d7a07a'];
export const HAIR_COLORS = ['#141210', '#3b2516', '#6b4325', '#9a6a3a', '#d3a458', '#efd68f', '#b8482c', '#8f8f8f', '#e9e4da', '#3a5fd1', '#d9468e', '#3dbb6d'];
export const EYE_COLORS = ['#5b3a24', '#2f6fb8', '#3f8f4f', '#7a7f87', '#9a6a3a', '#5a3fa0', '#1d1d1d', '#c08a2e'];
export const COLORS = ['#e7e2d6', '#2b2b2e', '#c8342f', '#e48a2e', '#3f8f4f', '#2f6fb8', '#6b3fa0', '#e3c94b', '#7a5236', '#5f6b75', '#2a3b5a', '#d97aa6'];

export function validateAppearance(x: unknown): Appearance {
  const out = defaultAppearance();
  if (typeof x !== 'object' || x === null) return out;
  const src = x as Record<string, unknown>;
  for (const k of Object.keys(OPTION_COUNTS) as NumericKey[]) {
    const v = src[k];
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = Math.min(OPTION_COUNTS[k] - 1, Math.max(0, Math.floor(v)));
    }
  }
  const name = typeof src.name === 'string' ? src.name.trim().slice(0, 16) : '';
  out.name = name.length > 0 ? name : 'Player';
  return out;
}

export function randomAppearance(rng: () => number, name = 'Player'): Appearance {
  const a = defaultAppearance();
  for (const k of Object.keys(OPTION_COUNTS) as NumericKey[]) {
    a[k] = Math.min(OPTION_COUNTS[k] - 1, Math.floor(rng() * OPTION_COUNTS[k]));
  }
  a.name = name;
  return a;
}

const LS_KEY = 'supplyx/appearance';

export function loadLocalAppearance(): Appearance | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? validateAppearance(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLocalAppearance(a: Appearance): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(a));
  } catch {
    /* storage unavailable */
  }
}
