import * as THREE from 'three';
import { makeFrames, samplePath, trackColliders, trackMesh } from './track';
import type { PartDef } from './types';

// Viertelkreis um die Ecke (−0.5, 0, 0.5): Eintritt bei −X, Austritt bei +Z.
const C = new THREE.Vector3(-0.5, 0, 0.5);
const frames = makeFrames(
  samplePath(10, (t) => {
    const a = (t * Math.PI) / 2;
    return new THREE.Vector3(C.x + 0.5 * Math.sin(a), 0, C.z - 0.5 * Math.cos(a));
  }),
);

export const curve: PartDef = {
  type: 'curve',
  name: 'Kurve',
  description: '90°-Kurve. In beide Richtungen befahrbar.',
  icon: '<path d="M3 8h5a8 8 0 0 1 8 8v5M3 14h5a2 2 0 0 1 2 2v5"/>',
  cells: [[0, 0, 0]],
  buildVisual: (_p, mats) => trackMesh(frames, {}, mats),
  buildPhysics: () => ({ colliders: trackColliders(frames), zones: [] }),
};
