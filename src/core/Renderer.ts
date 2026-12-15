import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export type Quality = 'auto' | 'high' | 'medium' | 'low';
type Tier = Exclude<Quality, 'auto'>;

interface TierCfg { maxDpr: number; shadow: number; bloom: boolean; samples: number; transmission: boolean }

const TIERS: Record<Tier, TierCfg> = {
  high: { maxDpr: 2, shadow: 2048, bloom: true, samples: 4, transmission: true },
  medium: { maxDpr: 1.5, shadow: 1024, bloom: true, samples: 2, transmission: true },
  low: { maxDpr: 1, shadow: 512, bloom: false, samples: 0, transmission: false },
};

export function isMobile(): boolean {
  return matchMedia('(pointer: coarse)').matches || /iPhone|iPad|Android/i.test(navigator.userAgent);
}

/**
 * WebGL-Renderer mit ACES-Tonemapping, weichen Schatten und optionalem Bloom.
 */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  private tier: Tier = 'high';
  private quality: Quality = 'auto';
  private dprScale = 1;
  private frameTimes: number[] = [];
  private lastAdapt = 0;
  onTierChange: ((tier: Tier, cfg: TierCfg) => void) | null = null;
  bloomEnabled = true;

  constructor(container: HTMLElement, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false });
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.0;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.gl.domElement;
    this.canvas.className = 'gl';
    container.appendChild(this.canvas);
    window.addEventListener('resize', () => this.resize());
    this.setQuality('auto');
  }

  get cfg(): TierCfg {
    return TIERS[this.tier];
  }

  get currentTier(): Tier {
    return this.tier;
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.dprScale = 1;
    const tier: Tier = q === 'auto' ? (isMobile() ? 'medium' : 'high') : q;
    this.applyTier(tier);
  }

  setBloom(on: boolean): void {
    this.bloomEnabled = on;
    this.applyTier(this.tier);
  }

  private applyTier(tier: Tier): void {
    this.tier = tier;
    const cfg = TIERS[tier];
    this.composer?.dispose();
    this.composer = null;
    this.bloom = null;
    if (cfg.bloom && this.bloomEnabled) {
      const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: cfg.samples });
      this.composer = new EffectComposer(this.gl, rt);
      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.35, 1.9);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.gl.shadowMap.needsUpdate = true;
    this.resize();
    this.onTierChange?.(tier, cfg);
  }

  resize(): void {
    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, TIERS[this.tier].maxDpr) * this.dprScale;
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      // Bloom in halber Auflösung genügt und spart Füllrate
      this.bloom?.setSize((w * dpr) / 2, (h * dpr) / 2);
    }
  }

  render(dt: number): void {
    if (this.composer) this.composer.render(dt);
    else this.gl.render(this.scene, this.camera);
    this.adapt(dt);
  }

  /** Senkt bei "Auto" die Auflösung, wenn die Bildrate dauerhaft einbricht. */
  private adapt(dt: number): void {
    if (this.quality !== 'auto') return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    const now = performance.now();
    if (now - this.lastAdapt < 2500) return;
    if (avg > 1 / 45) {
      this.lastAdapt = now;
      if (this.dprScale > 0.6) {
        this.dprScale = Math.max(0.6, this.dprScale - 0.15);
        this.resize();
      } else if (this.tier === 'high') this.applyTier('medium');
      else if (this.tier === 'medium') this.applyTier('low');
    }
  }
}
