import { line, makeFrames, trackColliders, trackMesh } from './track';
import type { PartDef } from './types';

const frames = makeFrames(line([-0.5, 0, 0], [0.5, 0, 0]));

export const straight: PartDef = {
  type: 'straight',
  name: 'Gerade',
  description: 'Eine gerade Rinne über eine Zelle.',
  icon: '<path d="M3 9h18M3 15h18"/>',
  cells: [[0, 0, 0]],
  buildVisual: (_p, mats) => trackMesh(frames, {}, mats),
  buildPhysics: () => ({ colliders: trackColliders(frames), zones: [] }),
};
