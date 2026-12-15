import * as THREE from 'three';
import { makeFrames, trackMesh, trackPhysics } from './track';
import { LEVEL_H, type PartDef, type Vec3 } from './types';

// Abwärtsspirale: 2¼ Umdrehungen um (0.5, 0.5), 4 Ebenen tief. Eintritt −X, Austritt +Z (bei x=1).
const C = new THREE.Vector3(0.5, 0, 0.5);
const R = 0.5;
const DROP = 4 * LEVEL_H;
const TH_END = 4 * Math.PI + Math.PI / 2;
const N = 72;
const pts: THREE.Vector3[] = [];
const ups: THREE.Vector3[] = [];
const UP = new THREE.Vector3(0, 1, 0);
for (let i = 0; i < 4; i++) {
  pts.push(new THREE.Vector3(-0.5 + i * 0.25, 0, 0));
  ups.push(UP.clone());
}
for (let i = 0; i <= N; i++) {
  const th = (i / N) * TH_END;
  const p = new THREE.Vector3(C.x + R * Math.sin(th), -DROP * (th / TH_END), C.z - R * Math.cos(th));
  pts.push(p);
  // leichte Überhöhung nach innen
  const inward = new THREE.Vector3(C.x - p.x, 0, C.z - p.z).normalize();
  const bank = Math.min(1, Math.min(i, N - i) / 6) * 0.38;
  ups.push(UP.clone().addScaledVector(inward, bank).normalize());
}
for (let i = 1; i <= 4; i++) {
  pts.push(new THREE.Vector3(1, -DROP, 0.5 + i * 0.25));
  ups.push(UP.clone());
}
const frames = makeFrames(pts, ups);

const cells: Vec3[] = [];
for (let x = 0; x <= 1; x++) for (let z = 0; z <= 1; z++) for (let y = -4; y <= 0; y++) cells.push([x, y, z]);

export const spiral: PartDef = {
  type: 'spiral',
  name: 'Spirale',
  description: 'Schraubt sich vier Ebenen nach unten (2×2 Felder).',
  icon: '<path d="M12 3a8 3 0 1 1-8 3M4 9a8 3 0 1 0 16 0M4 15a8 3 0 1 0 16 0"/>',
  cells,
  buildVisual: (_p, mats) => {
    const g = new THREE.Group();
    g.add(trackMesh(frames, {}, mats));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, DROP + 0.5, 12), mats.metal);
    pole.position.set(C.x, -DROP / 2 + 0.1, C.z);
    g.add(pole);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), mats.accent);
    cap.position.set(C.x, 0.37, C.z);
    g.add(cap);
    return g;
  },
  buildPhysics: () => ({ ...trackPhysics(frames), zones: [] }),
};
