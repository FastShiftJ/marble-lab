import * as THREE from 'three';
import { line, makeFrames, samplePath, trackMesh, trackPhysics } from './track';
import type { PartDef } from './types';

// Schanze: kurzer gerader Anlauf, dann Kreisbogen nach oben (40°) – die Murmel hebt ab.
const R = 1.0;
const A = (40 * Math.PI) / 180;
const pts = [
  ...line([-0.5, 0, 0], [-0.2, 0, 0], 2).slice(0, -1),
  ...samplePath(8, (t) => new THREE.Vector3(-0.2 + R * Math.sin(t * A), R * (1 - Math.cos(t * A)), 0)),
];
const frames = makeFrames(pts);

export const ramp: PartDef = {
  type: 'ramp',
  name: 'Rampe',
  description: 'Schanze: schnelle Murmeln fliegen ein Stück durch die Luft.',
  icon: '<path d="M3 18h7c5 0 8-3 11-9"/><path d="M3 21h18"/>',
  cells: [[0, 0, 0]],
  buildVisual: (_p, mats) => {
    const g = new THREE.Group();
    g.add(trackMesh(frames, {}, mats));
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.6), mats.accent);
    const end = frames[frames.length - 1];
    lip.position.copy(end.p).addScaledVector(end.up, -0.02);
    lip.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), end.t);
    g.add(lip);
    return g;
  },
  buildPhysics: () => ({ ...trackPhysics(frames), zones: [] }),
};
