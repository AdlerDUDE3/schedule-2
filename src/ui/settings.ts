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

type NumKey = 'sensitivity' | 'fov' | 'master' | 'music' | 'sfx';
const SLIDERS: { key: NumKey; label: string; min: number; max: number; step: number; fmt: (v: number) => string }[] = [
  { key: 'sensitivity', label: 'Mouse sensitivity', min: 0.2, max: 3, step: 0.05, fmt: (v) => v.toFixed(2) },
  { key: 'fov', label: 'Field of view', min: 60, max: 100, step: 1, fmt: (v) => `${v}°` },
  { key: 'master', label: 'Master volume', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'music', label: 'Music / radio', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'sfx', label: 'Sound effects', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
];

/** Settings form (sliders, invert Y, graphics quality). Saves on every change. Used by the phone and the pause menu. */
export class SettingsPanel {
  private cbs: ((s: Settings) => void)[] = [];
  private settings: Settings;

  constructor(initial: Settings = loadSettings()) {
    this.settings = { ...initial };
  }

  get value(): Settings {
    return this.settings;
  }

  onChange(cb: (s: Settings) => void): void {
    this.cbs.push(cb);
  }

  private emit(): void {
    saveSettings(this.settings);
    for (const cb of this.cbs) cb({ ...this.settings });
  }

  mount(el: HTMLElement): void {
    el.innerHTML = '';
    const form = document.createElement('div');
    form.className = 'settings-form';
    for (const s of SLIDERS) {
      const row = document.createElement('label');
      row.className = 'settings-row';
      const name = document.createElement('span');
      name.textContent = s.label;
      const val = document.createElement('span');
      val.className = 'settings-val';
      val.textContent = s.fmt(this.settings[s.key]);
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(s.min);
      input.max = String(s.max);
      input.step = String(s.step);
      input.value = String(this.settings[s.key]);
      input.dataset.testid = `setting-${s.key}`;
      input.oninput = () => {
        this.settings[s.key] = Number(input.value);
        val.textContent = s.fmt(this.settings[s.key]);
        this.emit();
      };
      const head = document.createElement('div');
      head.className = 'settings-head';
      head.append(name, val);
      row.append(head, input);
      form.appendChild(row);
    }
    const inv = document.createElement('label');
    inv.className = 'settings-row settings-check';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = this.settings.invertY;
    cb.onchange = () => {
      this.settings.invertY = cb.checked;
      this.emit();
    };
    inv.append(cb, document.createTextNode(' Invert mouse Y'));
    form.appendChild(inv);
    const q = document.createElement('div');
    q.className = 'settings-row';
    const qh = document.createElement('div');
    qh.className = 'settings-head';
    qh.textContent = 'Graphics';
    const seg = document.createElement('div');
    seg.className = 'settings-seg';
    for (const level of ['low', 'medium', 'high'] as const) {
      const b = document.createElement('button');
      b.className = `btn${this.settings.quality === level ? ' primary' : ''}`;
      b.textContent = level[0]!.toUpperCase() + level.slice(1);
      b.onclick = () => {
        this.settings.quality = level;
        for (const x of Array.from(seg.children)) x.classList.remove('primary');
        b.classList.add('primary');
        this.emit();
      };
      seg.appendChild(b);
    }
    const note = document.createElement('div');
    note.className = 'settings-note';
    note.textContent = 'Grass and tree density change after a reload.';
    q.append(qh, seg, note);
    form.appendChild(q);
    el.appendChild(form);
  }
}
