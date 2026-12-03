import * as THREE from 'three';
import { type GameTime, SUNRISE, SUNSET, sunFactor } from '../core/clock';

interface SkyColors {
  top: THREE.Color;
  horizon: THREE.Color;
}

const DAY: SkyColors = { top: new THREE.Color('#4f9ad8'), horizon: new THREE.Color('#cfe5ef') };
const DUSK: SkyColors = { top: new THREE.Color('#41609a'), horizon: new THREE.Color('#f0a466') };
const NIGHT: SkyColors = { top: new THREE.Color('#070d22'), horizon: new THREE.Color('#1a2744') };

const SHADOW_RANGE = 45;

/** Gradient sky dome, sun/moon light, hemisphere fill, fog and stars driven by game time. */
export class Sky {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly fog: THREE.Fog;
  /** 0 = day, 1 = full night. */
  night = 0;
  private dome: THREE.Mesh;
  private domeMat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private starMat: THREE.PointsMaterial;
  private top = new THREE.Color();
  private horizon = new THREE.Color();

  constructor(private scene: THREE.Scene) {
    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunGlow: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          gl_Position.z = gl_Position.w; // always at the far plane
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform float sunGlow;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -0.2, 1.0);
          float k = pow(clamp(h, 0.0, 1.0), 0.55);
          vec3 c = mix(horizon, top, k);
          float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          c += vec3(1.0, 0.85, 0.6) * pow(s, 64.0) * sunGlow * 1.6 + vec3(1.0, 0.7, 0.4) * pow(s, 6.0) * sunGlow * 0.25;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.domeMat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    scene.add(this.dome);

    const pts: number[] = [];
    let s = 99;
    const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 900; i++) {
      const u = r() * Math.PI * 2;
      const v = Math.acos(r() * 0.95);
      pts.push(Math.sin(v) * Math.cos(u) * 850, Math.cos(v) * 850, Math.sin(v) * Math.sin(u) * 850);
    }
    this.starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), this.starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    this.hemi = new THREE.HemisphereLight('#d6e8ff', '#6b5a42', 1.1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.6);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -SHADOW_RANGE;
    cam.right = cam.top = SHADOW_RANGE;
    cam.near = 1;
    cam.far = 260;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);

    this.fog = new THREE.Fog('#cfe5ef', 70, 420);
    scene.fog = this.fog;
  }

  setShadowQuality(q: 'low' | 'medium' | 'high'): void {
    this.sun.castShadow = q !== 'low';
    const size = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  /** Update lighting for game time. `focus` is where shadows are needed (the local player). */
  update(t: GameTime, focus?: THREE.Vector3): void {
    const m = t.minutes;
    const day = sunFactor(m);
    this.night = 1 - day;
    // dusk weight peaks around sunrise and sunset
    const near = (c: number) => Math.max(0, 1 - Math.abs(m - c) / 55);
    const dusk = Math.max(near(SUNRISE), near(SUNSET));

    this.top.copy(NIGHT.top).lerp(DAY.top, day).lerp(DUSK.top, dusk * 0.6);
    this.horizon.copy(NIGHT.horizon).lerp(DAY.horizon, day).lerp(DUSK.horizon, dusk * 0.75);
    (this.domeMat.uniforms.top!.value as THREE.Color).copy(this.top);
    (this.domeMat.uniforms.horizon!.value as THREE.Color).copy(this.horizon);
    this.fog.color.copy(this.horizon);
    this.fog.near = 60 + day * 20;
    this.fog.far = 260 + day * 180;
    this.scene.background = this.horizon;

    // sun arcs east (+X) → west (-X), leaning south (+Z); a moon stands in at night
    const a = Math.min(1, Math.max(0, (m - SUNRISE) / (SUNSET - SUNRISE))) * Math.PI;
    const sunDir = new THREE.Vector3(Math.cos(a), Math.max(0.12, Math.sin(a)), 0.45).normalize();
    const moonDir = new THREE.Vector3(-0.35, 0.85, 0.4).normalize();
    const dir = day > 0.02 ? sunDir : moonDir;
    (this.domeMat.uniforms.sunDir!.value as THREE.Vector3).copy(sunDir);
    this.domeMat.uniforms.sunGlow!.value = day;

    this.sun.color.set('#fff1d6').lerp(new THREE.Color('#ffb27a'), dusk * 0.8);
    if (day <= 0.02) this.sun.color.set('#9fb4e6');
    this.sun.intensity = day > 0.02 ? 0.4 + day * 2.4 : 0.6;
    this.hemi.intensity = 0.7 + day * 0.45; // nights stay readable
    this.hemi.color.set('#d6e8ff').lerp(new THREE.Color('#7486b8'), this.night);
    this.hemi.groundColor.set('#6b5a42').lerp(new THREE.Color('#3a3548'), this.night);
    this.starMat.opacity = Math.max(0, this.night - 0.3) * 1.3;

    const f = focus ?? new THREE.Vector3();
    // snap the shadow camera to its texel grid so shadows don't shimmer when walking
    const texel = (SHADOW_RANGE * 2) / this.sun.shadow.mapSize.x;
    const fx = Math.round(f.x / texel) * texel;
    const fz = Math.round(f.z / texel) * texel;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx + dir.x * 120, dir.y * 120, fz + dir.z * 120);
    this.dome.position.set(f.x, 0, f.z);
    this.stars.position.set(f.x, 0, f.z);
  }
}
