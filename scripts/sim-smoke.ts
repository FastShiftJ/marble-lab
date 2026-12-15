import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/physics/Simulation';
import type { PartInstance } from '../src/parts/types';

await RAPIER.init();
let id = 1;
const P = (type: string, x: number, y: number, z: number, rot = 0, props = {}): PartInstance => ({ id: id++, type, x, y, z, rot: rot as 0, props });
const parts = [P('start', 0, 2, 0), P('straight', 1, 2, 0), P('slope', 2, 2, 0), P('straight', 3, 1, 0), P('curve', 4, 1, 0), P('slope', 4, 1, 1, 3), P('goal', 4, 0, 2)];
const sim = new Simulation(parts);
for (let i = 0; i < 600; i++) {
  sim.step();
  for (const e of sim.takeEvents()) console.log(i, JSON.stringify(e));
  if (i % 30 === 0) { const m = sim.marbles[0]; console.log(i, m.curP.toArray().map(v => v.toFixed(2)).join(','), m.speed().toFixed(2)); }
  if (sim.allSettled) break;
}
