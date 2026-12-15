import * as THREE from 'three';
import { line, makeFrames, trackMesh, trackPhysics } from './track';
import type { PartDef } from './types';

// Beschleuniger: schiebt Murmeln kräftig in +X-Richtung.
const frames = makeFrames(line([-0.5, 0, 0], [0.5, 0, 0]));
const TARGET = 7;

function chevron(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.045), mat);
    bar.position.set(-0.04, 0, s * 0.065);
    bar.rotation.y = s * 0.7;
    g.add(bar);
  }
  return g;
}

export const booster: PartDef = {
  type: 'booster',
  name: 'Booster',
  description: 'Beschleunigt die Murmel in Pfeilrichtung.',
  icon: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>',
  cells: [[0, 0, 0]],
  buildVisual: (_p, mats) => {
    const g = new THREE.Group();
    g.add(trackMesh(frames, { floorMat: 2 }, mats, mats.dark));
    const glow = mats.glowOrange;
    for (let i = 0; i < 3; i++) {
      const c = chevron(glow);
      c.position.set(-0.27 + i * 0.25, 0.008, 0);
      c.name = `chev${i}`;
      g.add(c);
    }
    return g;
  },
  buildPhysics: () => ({
    ...trackPhysics(frames),
    zones: [{ id: 'boost', min: [-0.48, -0.02, -0.26], max: [0.48, 0.42, 0.26] }],
  }),
  onZone: (ctx) => {
    const v = ctx.localVel.clone();
    const target = TARGET * ctx.marble.boost;
    if (v.x < target) v.x = Math.min(target, v.x + 45 * ctx.dt * ctx.marble.boost);
    v.z *= 0.85;
    ctx.setLocalVel(v, true);
    if (ctx.entered) ctx.sim.emit({ type: 'boost', part: ctx.part.id, volume: 0.7 });
  },
  animate: (obj, _p, time) => {
    for (let i = 0; i < 3; i++) {
      const c = obj.getObjectByName(`chev${i}`);
      if (c) c.position.y = 0.008 + Math.max(0, Math.sin(time * 9 - i * 1.3)) * 0.012;
    }
  },
};
