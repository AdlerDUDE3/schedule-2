import * as THREE from 'three';

/**
 * Supply X shared art style: one palette and one set of materials for every object,
 * so characters, buildings, props and interiors all match (spec §10b).
 */
export const PALETTE = {
  grass: '#6f9a4a',
  grassDark: '#557a38',
  dirt: '#9a7b56',
  gravel: '#a39d90',
  asphalt: '#3e4046',
  sidewalk: '#b9b4aa',
  curb: '#cfcac0',
  line: '#f2efe6',
  lineYellow: '#e8c04a',
  pine: '#2f6b3a',
  pineLight: '#3d8247',
  pineDark: '#24532d',
  trunk: '#6b4a30',
  wood: '#a7774d',
  woodDark: '#7b5637',
  trim: '#f1ede4',
  roofGray: '#5b5f66',
  roofBrown: '#6e4b3a',
  roofGreen: '#47614a',
  glass: '#2e3e52',
  glassLit: '#ffd58a',
  metal: '#9aa1a8',
  metalDark: '#55595f',
  water: '#3f7f9c',
  concrete: '#a9a59c',
  rust: '#a5603a',
  red: '#c8433a',
  orange: '#e8892f',
  yellow: '#eac34a',
  cream: '#efe3c8',
  // building body colors (clapboard / stucco / brick tints)
  houses: ['#7fbf6a', '#e7d9a8', '#9cc4d8', '#d9a38a', '#c9c2e0', '#f0f0e6', '#a6c99a', '#e8b96a'],
  brick: ['#a4553f', '#8f4a3a', '#b5704e', '#7d5246'],
  stucco: ['#d8cdb4', '#c9b79c', '#b8c2c2', '#e2d2c0'],
} as const;

const cache = new Map<string, THREE.Material>();

/** Smooth, matte material used for characters and rounded props. */
export function smoothMat(color: string, rough = 0.88): THREE.MeshStandardMaterial {
  const key = `s|${color}|${rough}`;
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
    cache.set(key, m);
  }
  return m;
}

/** Shared vertex-colored material for merged static world geometry. */
export const vertexColorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });

/** Small canvas noise so flat colors look lightly painted instead of plastic. */
export function paintedNoiseTexture(size = 128, strength = 18, seed = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < size * size; i++) {
    const v = 235 + (rnd() - 0.5) * strength;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
}

/**
 * Adds a soft rim light (fresnel) to a standard material — gives characters and props
 * the gently glowing silhouette of the painted art style.
 */
export function addRim<T extends THREE.MeshStandardMaterial>(mat: T, strength = 0.3): T {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{
        float rimK = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        rimK = pow(rimK, 2.6) * ${strength.toFixed(3)};
        outgoingLight += diffuseColor.rgb * rimK + vec3(rimK * 0.12);
      }
      #include <opaque_fragment>`,
    );
  };
  mat.customProgramCacheKey = () => `rim${strength}`;
  return mat;
}
