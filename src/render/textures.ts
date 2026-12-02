import * as THREE from 'three';

/** Canvas-generated textures in the Supply X painted style. All tile seamlessly. */
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function speckle(g: CanvasRenderingContext2D, s: number, n: number, alpha: number, seed: number, dark = true): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const v = dark ? Math.floor(r() * 60) : 200 + Math.floor(r() * 55);
    g.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    const sz = 1 + r() * 3;
    g.fillRect(r() * s, r() * s, sz, sz);
  }
}

const cache = new Map<string, THREE.Texture>();
function once(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}

/** Light paint texture (near-white) — tinted by vertex color. 1 tile = 2 m. */
export const paintTex = () =>
  once('paint', () =>
    canvasTex(128, (g, s) => {
      g.fillStyle = '#f2f2f2';
      g.fillRect(0, 0, s, s);
      speckle(g, s, 700, 0.035, 3);
    }),
  );

/** Horizontal clapboard siding. 1 tile = 1 m, 5 boards. */
export const sidingTex = () =>
  once('siding', () =>
    canvasTex(128, (g, s) => {
      g.fillStyle = '#f4f4f4';
      g.fillRect(0, 0, s, s);
      const n = 5;
      for (let i = 0; i < n; i++) {
        const y = (i * s) / n;
        const grd = g.createLinearGradient(0, y, 0, y + s / n);
        grd.addColorStop(0, 'rgba(255,255,255,0.0)');
        grd.addColorStop(0.85, 'rgba(0,0,0,0.06)');
        grd.addColorStop(1, 'rgba(0,0,0,0.28)');
        g.fillStyle = grd;
        g.fillRect(0, y, s, s / n);
      }
      speckle(g, s, 300, 0.05, 5);
    }),
  );

/** Brick. 1 tile = 1 m. */
export const brickTex = () =>
  once('brick', () =>
    canvasTex(128, (g, s) => {
      g.fillStyle = '#d9d4cc';
      g.fillRect(0, 0, s, s);
      const rows = 8;
      const r = rng(11);
      for (let row = 0; row < rows; row++) {
        const y = (row * s) / rows;
        const off = row % 2 ? s / 8 : 0;
        for (let i = -1; i < 4; i++) {
          const x = off + (i * s) / 4;
          const v = 225 + Math.floor(r() * 30);
          g.fillStyle = `rgb(${v},${v - 4},${v - 8})`;
          g.fillRect(x + 1.5, y + 1.5, s / 4 - 3, s / rows - 3);
        }
      }
    }),
  );

/** Roof shingles. 1 tile = 1 m. */
export const shingleTex = () =>
  once('shingle', () =>
    canvasTex(128, (g, s) => {
      g.fillStyle = '#e8e8e8';
      g.fillRect(0, 0, s, s);
      const rows = 6;
      for (let row = 0; row < rows; row++) {
        const y = (row * s) / rows;
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(0, y + s / rows - 3, s, 3);
        const off = row % 2 ? s / 10 : 0;
        for (let i = 0; i < 6; i++) g.fillRect(off + (i * s) / 5, y, 2, s / rows);
      }
      speckle(g, s, 400, 0.08, 7);
    }),
  );

/** Asphalt with grit. 1 tile = 4 m. */
export const asphaltTex = () =>
  once('asphalt', () =>
    canvasTex(256, (g, s) => {
      g.fillStyle = '#4a4c52';
      g.fillRect(0, 0, s, s);
      speckle(g, s, 5000, 0.35, 13);
      speckle(g, s, 1500, 0.2, 17, false);
      const r = rng(21);
      g.strokeStyle = 'rgba(20,20,22,0.35)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        let x = r() * s;
        let y = r() * s;
        g.moveTo(x, y);
        for (let k = 0; k < 6; k++) {
          x += (r() - 0.5) * 40;
          y += (r() - 0.5) * 40;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    }),
  );

/** Grass ground. 1 tile = 8 m. */
export const grassTex = () =>
  once('grass', () =>
    canvasTex(256, (g, s) => {
      g.fillStyle = '#76a04f';
      g.fillRect(0, 0, s, s);
      const r = rng(31);
      for (let i = 0; i < 60; i++) {
        const v = r();
        g.fillStyle = v > 0.5 ? 'rgba(90,130,55,0.35)' : 'rgba(140,170,85,0.3)';
        g.beginPath();
        g.ellipse(r() * s, r() * s, 10 + r() * 30, 8 + r() * 20, r() * 3, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 2500; i++) {
        g.fillStyle = r() > 0.5 ? 'rgba(60,95,40,0.5)' : 'rgba(150,185,95,0.45)';
        g.fillRect(r() * s, r() * s, 1, 2 + r() * 3);
      }
    }),
  );

/** Gravel / dirt. 1 tile = 3 m. */
export const gravelTex = () =>
  once('gravel', () =>
    canvasTex(256, (g, s) => {
      g.fillStyle = '#e4e0d8';
      g.fillRect(0, 0, s, s);
      speckle(g, s, 6000, 0.35, 41);
      speckle(g, s, 2000, 0.5, 43, false);
    }),
  );

/** Concrete sidewalk slabs. 1 tile = 2 m. */
export const concreteTex = () =>
  once('concrete', () =>
    canvasTex(128, (g, s) => {
      g.fillStyle = '#efefec';
      g.fillRect(0, 0, s, s);
      speckle(g, s, 1200, 0.12, 51);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(0, 0, s, 2);
      g.fillRect(0, 0, 2, s);
    }),
  );

/** Wood planks. 1 tile = 1 m. */
export const woodTex = () =>
  once('wood', () =>
    canvasTex(128, (g, s) => {
      g.fillStyle = '#f0f0f0';
      g.fillRect(0, 0, s, s);
      const r = rng(61);
      for (let i = 0; i < 4; i++) {
        const y = (i * s) / 4;
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(0, y, s, 2);
        for (let k = 0; k < 6; k++) {
          g.fillStyle = 'rgba(0,0,0,0.07)';
          g.fillRect(0, y + 4 + r() * (s / 4 - 8), s, 1);
        }
      }
    }),
  );

/** A painted sign: big bold text centered on a colored board with a border. */
export function signTexture(text: string, bg: string, fg: string, w = 512, h = 128, border = '#00000055'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = border;
  g.lineWidth = Math.max(4, h * 0.06);
  g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lines = text.split('\n');
  let size = Math.floor((h * 0.62) / lines.length);
  g.font = `900 ${size}px "Trebuchet MS", "Arial Black", sans-serif`;
  while (lines.some((l) => g.measureText(l).width > w * 0.9) && size > 10) {
    size -= 2;
    g.font = `900 ${size}px "Trebuchet MS", "Arial Black", sans-serif`;
  }
  lines.forEach((l, i) => g.fillText(l, w / 2, (h * (i + 0.5)) / lines.length + size * 0.04));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Soft radial glow used for lamp light pools and neon halos. */
export const glowTex = () =>
  once('glow', () =>
    canvasTex(
      128,
      (g, s) => {
        const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        grd.addColorStop(0, 'rgba(255,220,160,0.9)');
        grd.addColorStop(0.4, 'rgba(255,200,130,0.35)');
        grd.addColorStop(1, 'rgba(255,190,120,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, s, s);
      },
      true,
    ),
  );
