import type { PartInstance } from '../parts/types';

type P = Omit<PartInstance, 'id'>;
const p = (type: string, x: number, y: number, z: number, rot: 0 | 1 | 2 | 3 = 0, props: PartInstance['props'] = {}): P => ({ type, x, y, z, rot, props });

/** Bahn, die im Hauptmenü im Hintergrund läuft. */
export const DEMO_TRACK: P[] = [
  p('start', 3, 6, 3, 0, { marble: 'glass' }),
  p('straight', 4, 6, 3),
  p('slope', 5, 6, 3),
  p('slope', 6, 5, 3),
  p('curve', 7, 4, 3),
  p('slope', 7, 4, 4, 3),
  p('slope', 7, 3, 5, 3),
  p('curve', 7, 2, 6, 3),
  p('slope', 6, 2, 6, 2),
  p('straight', 5, 1, 6, 2),
  p('slope', 4, 1, 6, 2),
  p('goal', 3, 0, 6, 2),
];
