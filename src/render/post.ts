import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import type { Quality } from './renderer';

/** Final frame: scene + ambient occlusion (medium/high) + tone mapping. Low renders directly. */
export class PostFx {
  private composer: EffectComposer | null = null;
  private ao: GTAOPass | null = null;
  private size = new THREE.Vector2();
  private pixelRatio = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    quality: Quality,
  ) {
    this.setQuality(quality);
  }

  setQuality(q: Quality): void {
    this.composer?.dispose();
    this.ao?.dispose();
    this.composer = null;
    this.ao = null;
    if (q === 'low') return;
    this.renderer.getSize(this.size);
    const target = new THREE.WebGLRenderTarget(this.size.x, this.size.y, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const ao = new GTAOPass(this.scene, this.camera, this.size.x, this.size.y);
    ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: q === 'high' ? 16 : 8, distanceFallOff: 1 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: q === 'high' ? 16 : 8 });
    ao.blendIntensity = 0.85;
    composer.addPass(ao);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.ao = ao;
  }

  render(): void {
    // count draw calls across every pass of the frame (debug overlay / budget checks)
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    if (!this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const s = this.renderer.getSize(new THREE.Vector2());
    const pr = this.renderer.getPixelRatio();
    if (s.x !== this.size.x || s.y !== this.size.y || pr !== this.pixelRatio) {
      this.size.copy(s);
      this.pixelRatio = pr;
      this.composer.setSize(s.x, s.y);
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
    }
    this.composer.render();
  }

  dispose(): void {
    this.composer?.dispose();
    this.ao?.dispose();
  }
}
