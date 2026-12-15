/**
 * Erzeugt src/levels/levelNN.json aus scripts/levels.ts und verifiziert jede Referenzlösung headless:
 *  - alle Teile passen ins Raster und überlappen nicht
 *  - mit Lösung erreichen alle Murmeln das Ziel und sammeln alle Kristalle ein (3 Sterne möglich)
 *  - nur mit den festen Teilen ist das Level NICHT lösbar
 * Aufruf: npm run levels            (erzeugen + prüfen)
 *         npm run verify-levels     (nur prüfen, Dateien müssen übereinstimmen)
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Track } from '../src/model/Track';
import { getPart } from '../src/parts/registry';
import { LEVEL_H, type PartInstance, type Vec3 } from '../src/parts/types';
import { Simulation } from '../src/physics/Simulation';
import { assemble, type BPart } from './levelkit';
import { SPECS } from './levels';

const checkOnly = process.argv.includes('--check');
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > 0 ? process.argv[onlyArg + 1].split(',').map(Number) : null;
const outDir = join(dirname(fileURLToPath(import.meta.url)), '../src/levels');
await RAPIER.init();

function toInstances(parts: BPart[], solved: boolean): PartInstance[] {
  return parts.map((p, i) => ({
    id: i + 1, type: p.type, x: p.x, y: p.y, z: p.z, rot: p.rot,
    props: { ...(getPart(p.type).defaultProps ?? {}), ...p.props, ...(solved && p.solvedProps ? p.solvedProps : {}) },
  }));
}

interface RunResult { done: boolean; crystals: number; time: number; paths: { t: number; p: [number, number, number] }[][]; doneAt: number[]; reason: string }

function run(parts: PartInstance[], crystals: Vec3[] = [], maxT = 45): RunResult {
  const sim = new Simulation(parts, { crystals });
  const paths: RunResult['paths'] = sim.marbles.map(() => []);
  const doneAt = sim.marbles.map(() => -1);
  let taken = 0;
  let reason = '';
  let t = 0;
  for (; t < maxT * 60; t++) {
    sim.step();
    for (const e of sim.takeEvents()) {
      if (e.type === 'crystal') taken++;
      if (e.type === 'goal') doneAt[e.marble] = sim.time;
      if (e.type === 'fail') reason = `${e.reason} @ ${sim.marbles[e.marble].curP.toArray().map((v) => v.toFixed(2)).join('/')}`;
    }
    sim.marbles.forEach((m, i) => paths[i].push({ t: sim.time, p: [m.curP.x, m.curP.y, m.curP.z] }));
    if (sim.allSettled) break;
  }
  const res = { done: sim.allDone, crystals: taken, time: sim.time, paths, doneAt, reason: reason || (sim.allDone ? '' : 'timeout') };
  sim.dispose();
  return res;
}

let failed = 0;
for (const spec of SPECS) {
  if (only && !only.includes(spec.id)) continue;
  const { level, solution, fixed } = assemble(spec);
  const all = [...fixed, ...solution];

  // Platz & Raster prüfen
  const track = new Track(level.grid);
  for (const p of all) {
    const c = track.check(p.type, p.x, p.y, p.z, p.rot);
    if (!c.ok) throw new Error(`Level ${spec.id}: ${p.type} @ ${p.x},${p.y},${p.z} → ${c.reason}`);
    track.add(p.type, p.x, p.y, p.z, p.rot, p.props);
  }

  // Lösung ohne Kristalle → Trajektorie für Kristall-Positionen
  const base = run(toInstances(all, true));
  if (!base.done) {
    console.log(`✗ Level ${spec.id} ${spec.name}: Lösung erreicht das Ziel nicht (${base.reason})`);
    failed++;
    continue;
  }
  const crystals: Vec3[] = spec.crystals.map((c) => {
    if ('at' in c) return c.at;
    const mi = c.marble ?? 0;
    const path = base.paths[mi];
    const tEnd = base.doneAt[mi] > 0 ? base.doneAt[mi] : base.time;
    const target = tEnd * c.t;
    const s = path.find((q) => q.t >= target) ?? path[path.length - 1];
    const r = (v: number) => Math.round(v * 100) / 100;
    return [r(s.p[0]), r((s.p[1] - 0.25) / LEVEL_H), r(s.p[2])] as Vec3;
  });
  level.crystals = crystals;

  const withC = run(toInstances(all, true), crystals);
  const fixedOnly = run(toInstances(fixed, false), crystals, 20);
  const ok = withC.done && withC.crystals === crystals.length && !fixedOnly.done;
  const inv = Object.entries(level.inventory).map(([k, v]) => `${k}×${v}`).join(' ');
  console.log(`${ok ? '✓' : '✗'} Level ${String(spec.id).padStart(2)} ${spec.name.padEnd(16)} ${withC.time.toFixed(1).padStart(5)}s  Kristalle ${withC.crystals}/${crystals.length}  Par ${level.par}  [${inv}]  Raster ${level.grid.w}×${level.grid.d}×${level.grid.h}${fixedOnly.done ? '  ⚠ ohne eigene Teile lösbar' : ''}${withC.done ? '' : '  ' + withC.reason}`);
  if (!ok) failed++;

  const file = join(outDir, `level${String(spec.id).padStart(2, '0')}.json`);
  const json = JSON.stringify(level, null, 2) + '\n';
  if (checkOnly) {
    let existing = '';
    try { existing = readFileSync(file, 'utf8'); } catch { /* fehlt */ }
    if (existing !== json) {
      console.log(`  ✗ ${file} weicht von der Quelle ab – npm run levels ausführen`);
      failed++;
    }
  } else {
    writeFileSync(file, json);
  }
}
if (failed) {
  console.log(`\n${failed} Problem(e).`);
  process.exit(1);
}
console.log(`\nAlle ${only ? only.length : SPECS.length} Level verifiziert.`);
