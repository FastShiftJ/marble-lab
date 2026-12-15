import * as THREE from 'three';
import { makeFrames, samplePath, trackColliders, trackMesh } from './track';
import { LEVEL_H, type PartDef } from './types';

// Weiches Gefälle über eine Zelle, eine Ebene tiefer (Smoothstep → tangential an beiden Enden).
const frames = makeFrames(
  samplePath(10, (t) => new THREE.Vector3(-0.5 + t, -LEVEL_H * (t * t * (3 - 2 * t)), 0)),
);

export const slope: PartDef = {
  type: 'slope',
  name: 'Gefälle',
  description: 'Führt eine Ebene nach unten und gibt Schwung.',
  icon: '<path d="M3 6c6 0 9 12 18 12M3 11c5 0 8 10 13 10"/>',
  cells: [[0, 0, 0], [0, -1, 0]],
  buildVisual: (_p, mats) => trackMesh(frames, {}, mats),
  buildPhysics: () => ({ colliders: trackColliders(frames), zones: [] }),
};
