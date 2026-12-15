import * as THREE from 'three';
import { makeFrames, samplePath, trackMesh, trackPhysics } from './track';
import { LEVEL_H, type PartDef } from './types';

// Förderband/Aufzug: hebt Murmeln über zwei Zellen um zwei Ebenen an.
const RISE = 2 * LEVEL_H;
const ease = (t: number) => t * t * (3 - 2 * t);
const frames = makeFrames(samplePath(16, (t) => new THREE.Vector3(-0.5 + 2 * t, RISE * ease(t), 0)));
const SPEED = 2.6;

function slopeAt(x: number): number {
  const t = Math.min(1, Math.max(0, (x + 0.5) / 2));
  return (RISE * 6 * t * (1 - t)) / 2;
}

export const conveyor: PartDef = {
  type: 'conveyor',
  name: 'Förderband',
  description: 'Aufzug: transportiert Murmeln zwei Ebenen nach oben.',
  icon: '<path d="M3 19L19 7"/><circle cx="4" cy="19" r="1.6"/><circle cx="19" cy="7" r="1.6"/><path d="M6 21L21 9"/>',
  cells: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 2, 0]],
  buildVisual: (_p, mats) => {
    const g = new THREE.Group();
    g.add(trackMesh(frames, { floorMat: 2 }, mats, mats.belt));
    for (const x of [-0.42, 1.42]) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.62, 16), mats.metal);
      roller.rotation.x = Math.PI / 2;
      const t = (x + 0.5) / 2;
      roller.position.set(x, RISE * ease(t) - 0.06, 0);
      g.add(roller);
    }
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.12), mats.dark);
    motor.position.set(1.35, RISE - 0.02, -0.38);
    g.add(motor);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), mats.glow(0x30d158, 5));
    led.position.set(1.35, RISE + 0.07, -0.38);
    g.add(led);
    return g;
  },
  buildPhysics: () => ({
    ...trackPhysics(frames, { friction: 0.9 }),
    zones: [{ id: 'belt', min: [-0.5, -0.05, -0.27], max: [1.5, RISE + 0.35, 0.27] }],
  }),
  onZone: (ctx) => {
    const p = ctx.localPos;
    // nur nahe der Bandoberfläche wirken
    const t = Math.min(1, Math.max(0, (p.x + 0.5) / 2));
    const surface = RISE * ease(t);
    if (p.y - surface > 0.3) return;
    const tan = new THREE.Vector3(1, slopeAt(p.x), 0).normalize();
    const v = ctx.localVel.clone();
    const target = SPEED * ctx.marble.boost;
    const along = v.dot(tan);
    const lateral = v.clone().sub(tan.clone().multiplyScalar(along));
    const nextAlong = along + Math.min(target - along, 30 * ctx.dt);
    lateral.z *= 0.8;
    // Normalanteil leicht dämpfen, damit die Murmel auf dem Band bleibt
    const n = new THREE.Vector3(-tan.y, tan.x, 0);
    const vn = lateral.dot(n);
    lateral.addScaledVector(n, vn > 0 ? -vn * 0.3 : 0);
    ctx.setLocalVel(tan.multiplyScalar(nextAlong).add(lateral), true);
  },
  animate: (obj, _p, time) => {
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && Array.isArray(m.material)) {
        const belt = m.material[2] as THREE.MeshStandardMaterial;
        if (belt.map) belt.map.offset.x = -time * SPEED * 2;
      }
    });
  },
};
