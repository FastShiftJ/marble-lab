import type { PartInstance } from '../parts/types';

type P = Omit<PartInstance, 'id'>;
const p = (type: string, x: number, y: number, z: number, rot: 0 | 1 | 2 | 3 = 0, props: PartInstance['props'] = {}): P => ({ type, x, y, z, rot, props });

/** Bahn, die im Hauptmenü im Hintergrund läuft (zwei Murmeln, viele Bauteile). */
export const DEMO_TRACK: P[] = [
  // Glasmurmel: Klangstäbe → Gefälle → Booster → Looping → Teleporter → Ziel
  p('start', 0, 6, 2, 0, { marble: 'glass' }),
  p('straight', 1, 6, 2),
  p('slope', 2, 6, 2),
  p('bell', 3, 5, 2, 0, { note: 0 }),
  p('bell', 4, 5, 2, 0, { note: 2 }),
  p('bell', 5, 5, 2, 0, { note: 4 }),
  p('slope', 6, 5, 2),
  p('slope', 7, 4, 2),
  p('slope', 8, 3, 2),
  p('curve', 9, 2, 2),
  p('slope', 9, 2, 3, 3),
  p('slope', 9, 1, 4, 3),
  p('booster', 9, 0, 5, 3),
  p('loop', 9, 0, 6, 3),
  p('straight', 8, 0, 8, 3),
  p('teleporter', 8, 0, 9, 3, { channel: 0 }),
  p('teleporter', 2, 0, 9, 1, { channel: 0 }),
  p('straight', 2, 0, 8, 1),
  p('goal', 2, 0, 7, 1),
  // Stahlmurmel: Spirale → Gefälle → Ziel
  p('start', 0, 8, 5, 0, { marble: 'steel' }),
  p('spiral', 1, 8, 5),
  p('slope', 2, 4, 7, 3),
  p('slope', 2, 3, 8, 3),
  p('slope', 2, 2, 9, 3),
  p('slope', 2, 1, 10, 3),
  p('goal', 2, 0, 11, 3),
];
