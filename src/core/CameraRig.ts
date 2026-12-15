import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Orbit-Kamera (Rechtsklick-Orbit, Mittelklick-Pan, Rad-Zoom, zwei Finger auf Touch),
 * Murmel-Verfolgung und Kamera-Shake.
 */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
  readonly controls: OrbitControls;
  private followTarget: THREE.Vector3 | null = null;
  private shakeAmp = 0;
  private shakeOffset = new THREE.Vector3();

  constructor() {
    this.camera.position.set(14, 12, 18);
    this.controls = new OrbitControls(this.camera);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 45;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.zoomToCursor = false;
    this.controls.screenSpacePanning = false;
    // Linke Maustaste gehört dem Bauen
    this.controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE } as unknown as typeof this.controls.mouseButtons;
    // Ein Finger baut, zwei Finger bewegen die Kamera
    this.controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE } as unknown as typeof this.controls.touches;
  }

  attach(dom: HTMLElement): void {
    this.controls.connect(dom);
  }

  frame(center: THREE.Vector3, span: number, instant = false): void {
    const dist = Math.max(8, span * 1.35);
    const target = center.clone().add(new THREE.Vector3(0, span * 0.08, 0));
    const pos = target.clone().add(new THREE.Vector3(0.55, 0.62, 0.78).normalize().multiplyScalar(dist));
    if (instant) {
      this.controls.target.copy(target);
      this.camera.position.copy(pos);
    } else {
      this.tweenTo(target, pos);
    }
    this.controls.update();
  }

  private tween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number } | null = null;

  tweenTo(target: THREE.Vector3, pos: THREE.Vector3): void {
    this.tween = { from: this.camera.position.clone(), to: pos, tFrom: this.controls.target.clone(), tTo: target, t: 0 };
  }

  follow(target: THREE.Vector3 | null): void {
    this.followTarget = target;
  }

  get following(): boolean {
    return this.followTarget !== null;
  }

  shake(amount: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  /** Langsames Kreisen im Hauptmenü. */
  setAutoRotate(speed: number): void {
    this.controls.autoRotate = speed !== 0;
    this.controls.autoRotateSpeed = speed;
  }

  update(dt: number): void {
    // Shake des letzten Frames entfernen
    this.camera.position.sub(this.shakeOffset);
    this.shakeOffset.set(0, 0, 0);

    if (this.tween) {
      this.tween.t = Math.min(1, this.tween.t + dt * 1.8);
      const e = 1 - Math.pow(1 - this.tween.t, 3);
      this.camera.position.lerpVectors(this.tween.from, this.tween.to, e);
      this.controls.target.lerpVectors(this.tween.tFrom, this.tween.tTo, e);
      if (this.tween.t >= 1) this.tween = null;
    } else if (this.followTarget) {
      const k = 1 - Math.exp(-dt * 5);
      const delta = this.followTarget.clone().sub(this.controls.target).multiplyScalar(k);
      this.controls.target.add(delta);
      this.camera.position.add(delta);
    }
    this.controls.update(dt);

    if (this.shakeAmp > 0.0005) {
      this.shakeOffset.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).multiplyScalar(this.shakeAmp);
      this.camera.position.add(this.shakeOffset);
      this.shakeAmp *= Math.exp(-dt * 7);
    } else {
      this.shakeAmp = 0;
    }
  }
}
