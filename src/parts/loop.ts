import * as THREE from 'three';
import { makeFrames, trackMesh, trackPhysics } from './track';
import type { PartDef, Vec3 } from './types';

// Looping mit seitlichem Versatz (Korkenzieher): Eintritt Spur z=0, Austritt Spur z=1, Radius 0.55.
const R = 0.55;
const CX = 0.5;
const N = 96;
const pts: THREE.Vector3[] = [];
const ups: THREE.Vector3[] = [];
for (let i = 0; i <= 4; i++) {
  pts.push(new THREE.Vector3(-0.5 + (i / 4) * (CX + 0.5), 0, 0));
  ups.push(new THREE.Vector3(0, 1, 0));
}
for (let i = 1; i < N; i++) {
  const th = (i / N) * Math.PI * 2;
  const s = th / (Math.PI * 2);
  // Spurwechsel nur im oberen Bogen, wo die Murmel leicht ist (unten bremst seitlicher Wanddruck)
  const k = Math.min(1, Math.max(0, (s - 0.18) / 0.64));
  const z = k * k * (3 - 2 * k);
  pts.push(new THREE.Vector3(CX + R * Math.sin(th), R - R * Math.cos(th), z));
  ups.push(new THREE.Vector3(-Math.sin(th), Math.cos(th), 0));
}
for (let i = 0; i <= 4; i++) {
  pts.push(new THREE.Vector3(CX + (i / 4) * (1.5 - CX), 0, 1));
  ups.push(new THREE.Vector3(0, 1, 0));
}
const frames = makeFrames(pts, ups);

const cells: Vec3[] = [];
for (let x = 0; x <= 1; x++) for (let z = 0; z <= 1; z++) for (let y = 0; y <= 2; y++) cells.push([x, y, z]);

export const loop: PartDef = {
  type: 'loop',
  name: 'Looping',
  description: 'Überschlag! Braucht viel Schwung (Booster). Ausgang eine Spur versetzt.',
  icon: '<path d="M3 19h8a5 5 0 1 0-5-5v0"/><path d="M13 21h8"/>',
  cells,
  buildVisual: (_p, mats) => {
    const g = new THREE.Group();
    g.add(trackMesh(frames, {}, mats));
    // Stützbügel
    for (const z of [-0.38, 1.38]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, R * 2 + 0.3, 10), mats.pillar);
      leg.position.set(CX, R + 0.05, z);
      g.add(leg);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.76, 8), mats.pillar);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(CX, R * 2 + 0.2, 0.5);
    g.add(bar);
    return g;
  },
  buildPhysics: () => ({ ...trackPhysics(frames), zones: [] }),
};
