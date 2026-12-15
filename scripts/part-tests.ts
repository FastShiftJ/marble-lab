import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/physics/Simulation';
import type { PartInstance, Rot } from '../src/parts/types';

await RAPIER.init();

type Def = [string, number, number, number, number?, Record<string, string | number>?];
function run(name: string, defs: Def[], maxT = 15, marble = 'glass') {
  const parts: PartInstance[] = defs.map(([type, x, y, z, rot = 0, props = {}], i) => ({ id: i + 1, type, x, y, z, rot: rot as Rot, props: type === 'start' ? { marble, ...props } : props }));
  const sim = new Simulation(parts);
  let maxY = -Infinity, maxV = 0;
  const evs: string[] = [];
  let t = 0;
  for (; t < maxT * 60; t++) {
    sim.step();
    for (const e of sim.takeEvents()) if (e.type !== 'impact') evs.push(`${(t / 60).toFixed(1)}:${e.type}${'reason' in e ? '/' + e.reason : ''}`);
    const m = sim.marbles[0];
    maxY = Math.max(maxY, m.curP.y); maxV = Math.max(maxV, m.speed());
    if (sim.allSettled) break;
  }
  const m = sim.marbles[0];
  console.log(`${sim.allDone ? 'OK  ' : 'FAIL'} ${name.padEnd(22)} t=${(t / 60).toFixed(1)} end=${m.curP.toArray().map((v) => v.toFixed(2)).join(',')} maxY=${maxY.toFixed(2)} maxV=${maxV.toFixed(1)} ${evs.join(' ')}`);
  sim.dispose();
}

const down = (x0: number, y0: number, n: number): Def[] => Array.from({ length: n }, (_, i) => ['slope', x0 + i, y0 - i, 0] as Def);

run('straight+slope', [['start', 0, 1, 0], ['slope', 1, 1, 0], ['straight', 2, 0, 0], ['goal', 3, 0, 0]]);
run('loop', [['start', 0, 6, 0], ...down(1, 6, 6), ['booster', 7, 0, 0], ['loop', 8, 0, 0], ['straight', 10, 0, 1], ['goal', 11, 0, 1]]);
run('loop no boost', [['start', 0, 6, 0], ...down(1, 6, 6), ['straight', 7, 0, 0], ['loop', 8, 0, 0], ['straight', 10, 0, 1], ['goal', 11, 0, 1]]);
run('spiral', [['start', 0, 4, 0], ['spiral', 1, 4, 0], ['goal', 2, 0, 2, 3]]);
run('funnel', [['start', 0, 3, 0], ['straight', 1, 3, 0], ['funnel', 2, 2, 0], ['slope', 2, 1, 0], ['goal', 3, 0, 0]]);
run('switch turn', [['start', 0, 1, 0], ['slope', 1, 1, 0], ['switch', 2, 0, 0, 0, { state: 1 }], ['goal', 2, 0, 1, 3]]);
run('switch straight', [['start', 0, 1, 0], ['slope', 1, 1, 0], ['switch', 2, 0, 0, 0, { state: 0 }], ['goal', 3, 0, 0]]);
run('conveyor', [['start', 0, 1, 0], ['slope', 1, 1, 0], ['conveyor', 2, 0, 0], ['straight', 4, 2, 0], ['slope', 5, 2, 0], ['slope', 6, 1, 0], ['goal', 7, 0, 0]]);
run('trampoline', [['start', 0, 1, 0], ['slope', 1, 1, 0], ['trampoline', 2, 0, 0], ['straight', 3, 0, 0], ['straight', 4, 0, 0], ['goal', 5, 0, 0]]);
run('booster', [['start', 0, 0, 0], ['booster', 1, 0, 0], ['straight', 2, 0, 0], ['straight', 3, 0, 0], ['goal', 4, 0, 0]]);
run('teleporter', [['start', 0, 0, 0], ['teleporter', 1, 0, 0, 0, { channel: 0 }], ['teleporter', 5, 0, 3, 0, { channel: 0 }], ['goal', 6, 0, 3]]);
run('bell', [['start', 0, 1, 0], ['slope', 1, 1, 0], ['bell', 2, 0, 0], ['bell', 3, 0, 0, 0, { note: 3 }], ['goal', 4, 0, 0]]);
run('ramp jump', [['start', 0, 3, 0], ...down(1, 3, 3), ['booster', 4, 0, 0], ['ramp', 5, 0, 0], ['straight', 7, 0, 0], ['straight', 8, 0, 0], ['goal', 9, 0, 0]]);
run('curves', [['start', 0, 2, 0], ['slope', 1, 2, 0], ['curve', 2, 1, 0], ['slope', 2, 1, 1, 3], ['curve', 2, 0, 2, 3], ['goal', 1, 0, 2, 2]]);
for (const mt of ['steel', 'rubber', 'wood']) run('loop ' + mt, [['start', 0, 6, 0], ...down(1, 6, 6), ['booster', 7, 0, 0], ['loop', 8, 0, 0], ['straight', 10, 0, 1], ['goal', 11, 0, 1]], 15, mt);
