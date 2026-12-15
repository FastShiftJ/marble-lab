import * as THREE from 'three';

interface Burst {
  points: THREE.Points;
  vel: Float32Array;
  life: number;
  maxLife: number;
  gravity: number;
}

let sprite: THREE.Texture | null = null;
function spriteTex(): THREE.Texture {
  if (sprite) return sprite;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  sprite = new THREE.CanvasTexture(c);
  return sprite;
}

/** Leichtgewichtige Partikel-Bursts (Ziel, Kristall, Teleport, Booster). */
export class Effects {
  private bursts: Burst[] = [];
  constructor(private scene: THREE.Scene) {}

  burst(pos: THREE.Vector3, opts: { count?: number; colors?: THREE.ColorRepresentation[]; speed?: number; life?: number; size?: number; gravity?: number; up?: number } = {}): void {
    const count = opts.count ?? 40;
    const colors = (opts.colors ?? [0xff7a1a, 0xffd0a0, 0xffffff]).map((c) => new THREE.Color(c));
    const speed = opts.speed ?? 3;
    const pos3 = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos3.set([pos.x, pos.y, pos.z], i * 3);
      const dir = new THREE.Vector3().randomDirection();
      dir.y = Math.abs(dir.y) * (opts.up ?? 1.2) + 0.2;
      dir.normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      vel.set([dir.x, dir.y, dir.z], i * 3);
      const c = colors[i % colors.length];
      // HDR-Farben → leichter Bloom
      col.set([c.r * 2.2, c.g * 2.2, c.b * 2.2], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos3, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: opts.size ?? 0.12, map: spriteTex(), vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    const life = opts.life ?? 1.2;
    this.bursts.push({ points, vel, life, maxLife: life, gravity: opts.gravity ?? 6 });
  }

  update(dt: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.points);
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      const attr = b.points.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const drag = Math.exp(-dt * 1.6);
      for (let k = 0; k < arr.length; k += 3) {
        b.vel[k + 1] -= b.gravity * dt;
        b.vel[k] *= drag;
        b.vel[k + 1] *= drag;
        b.vel[k + 2] *= drag;
        arr[k] += b.vel[k] * dt;
        arr[k + 1] += b.vel[k + 1] * dt;
        arr[k + 2] += b.vel[k + 2] * dt;
      }
      attr.needsUpdate = true;
      (b.points.material as THREE.PointsMaterial).opacity = Math.min(1, (b.life / b.maxLife) * 1.5);
    }
  }

  clear(): void {
    for (const b of this.bursts) {
      this.scene.remove(b.points);
      b.points.geometry.dispose();
    }
    this.bursts = [];
  }
}
