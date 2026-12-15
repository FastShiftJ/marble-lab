/**
 * Werkzeug zum Entwerfen von Puzzle-Leveln: ein "Schildkröten"-Builder setzt Bauteile entlang der
 * Fahrtrichtung, trennt fest eingebaute Teile von der Referenzlösung und erzeugt das Level-JSON.
 */
import { getPart } from '../src/parts/registry';
import { partCells, rotateOffset, type PartProps, type Rot, type Vec3 } from '../src/parts/types';
import type { MarbleType } from '../src/physics/marbles';

export type Dir = 0 | 1 | 2 | 3; // 0:+X 1:−Z 2:−X 3:+Z  (entspricht der Rotation)
export const FWD: [number, number][] = [[1, 0], [0, -1], [-1, 0], [0, 1]];

export interface BPart { type: string; x: number; y: number; z: number; rot: Rot; props: PartProps; fixed: boolean; solvedProps?: PartProps }

export type CrystalSpec = { t: number; marble?: number } | { at: Vec3 };

export interface LevelSpec {
  id: number;
  name: string;
  hint: string;
  build(b: Builder): void;
  crystals: CrystalSpec[];
  /** Zusätzliche Teile im Inventar über die Lösung hinaus. */
  extra?: Record<string, number>;
  /** Par = Anzahl Lösungsteile + parSlack. */
  parSlack?: number;
  /** Rand (in Zellen) um die Bahn herum: [x, z]. */
  margin?: [number, number];
  /** Extra Höhe über der höchsten Zelle. */
  headroom?: number;
}

function dirOf(dx: number, dz: number): Dir {
  const i = FWD.findIndex(([a, b]) => a === dx && b === dz);
  if (i < 0) throw new Error(`keine Richtung ${dx},${dz}`);
  return i as Dir;
}

export class Builder {
  parts: BPart[] = [];
  x = 0; y = 0; z = 0; d: Dir = 0;
  private fixedMode = true;

  at(x: number, y: number, z: number, d: Dir): this { this.x = x; this.y = y; this.z = z; this.d = d; return this; }
  fix(): this { this.fixedMode = true; return this; }
  sol(): this { this.fixedMode = false; return this; }

  put(type: string, x: number, y: number, z: number, rot: number, props: PartProps = {}, solvedProps?: PartProps): BPart {
    const p: BPart = { type, x, y, z, rot: (((rot % 4) + 4) % 4) as Rot, props, fixed: this.fixedMode, solvedProps };
    this.parts.push(p);
    return p;
  }

  private adv(n = 1): void { this.x += FWD[this.d][0] * n; this.z += FWD[this.d][1] * n; }

  start(marble: MarbleType = 'glass'): this { this.put('start', this.x, this.y, this.z, this.d, { marble }); this.adv(); return this; }
  s(n = 1): this { for (let i = 0; i < n; i++) { this.put('straight', this.x, this.y, this.z, this.d); this.adv(); } return this; }
  down(n = 1): this { for (let i = 0; i < n; i++) { this.put('slope', this.x, this.y, this.z, this.d); this.adv(); this.y -= 1; } return this; }
  boost(): this { this.put('booster', this.x, this.y, this.z, this.d); this.adv(); return this; }
  bell(note: number): this { this.put('bell', this.x, this.y, this.z, this.d, { note }); this.adv(); return this; }
  ramp(): this { this.put('ramp', this.x, this.y, this.z, this.d); this.adv(); return this; }
  tramp(): this { this.put('trampoline', this.x, this.y, this.z, this.d); this.adv(); return this; }
  goal(): this { this.put('goal', this.x, this.y, this.z, this.d); return this; }
  skip(n = 1): this { this.adv(n); return this; }

  /** Kurve in neue Richtung. */
  turn(nd: Dir): this {
    const back: [number, number] = [-FWD[this.d][0], -FWD[this.d][1]];
    const want = new Set([`${back[0]},${back[1]}`, `${FWD[nd][0]},${FWD[nd][1]}`]);
    for (let r = 0; r < 4; r++) {
      const a = rotateOffset(-1, 0, r as Rot);
      const c = rotateOffset(0, 1, r as Rot);
      const got = new Set([`${a[0] + 0},${a[1] + 0}`, `${c[0] + 0},${c[1] + 0}`]);
      if ([...want].every((k) => got.has(k))) {
        this.put('curve', this.x, this.y, this.z, r);
        this.d = nd;
        this.adv();
        return this;
      }
    }
    throw new Error('ungültige Kurve');
  }

  /** Weiche: Zustand im Level (initial) und in der Lösung (solved). */
  sw(initial: number, solved: number): this {
    this.put('switch', this.x, this.y, this.z, this.d, { state: initial }, { state: solved });
    if (solved === 1) {
      const [lx, lz] = rotateOffset(0, 1, this.d as Rot);
      this.d = dirOf(lx, lz);
    }
    this.adv();
    return this;
  }

  loop(): this {
    const r = this.d as Rot;
    this.put('loop', this.x, this.y, this.z, r);
    const [lx, lz] = rotateOffset(0, 1, r);
    this.x += FWD[this.d][0] * 2 + lx;
    this.z += FWD[this.d][1] * 2 + lz;
    return this;
  }

  spiral(): this {
    const r = this.d as Rot;
    this.put('spiral', this.x, this.y, this.z, r);
    const [ex, ez] = rotateOffset(1, 1, r);
    const [dx, dz] = rotateOffset(0, 1, r);
    this.x += ex + dx;
    this.z += ez + dz;
    this.y -= 4;
    this.d = dirOf(dx, dz);
    return this;
  }

  conveyor(): this {
    this.put('conveyor', this.x, this.y, this.z, this.d);
    this.adv(2);
    this.y += 2;
    return this;
  }

  /** Trichter in der aktuellen Zelle eine Ebene tiefer; die Murmel fällt zwei Ebenen tiefer heraus. */
  funnel(): this {
    this.put('funnel', this.x, this.y - 1, this.z, 0);
    this.y -= 2;
    return this;
  }

  tp(channel: number, to: [number, number, number, Dir]): this {
    this.put('teleporter', this.x, this.y, this.z, this.d, { channel });
    const [tx, ty, tz, td] = to;
    this.put('teleporter', tx, ty, tz, td, { channel });
    this.at(tx, ty, tz, td);
    this.adv();
    return this;
  }
}

export interface LevelJson {
  id: number;
  name: string;
  hint: string;
  grid: { w: number; d: number; h: number };
  parts: { type: string; x: number; y: number; z: number; rot?: Rot; props?: PartProps }[];
  inventory: Record<string, number>;
  par: number;
  crystals: Vec3[];
}

/** Normalisiert Koordinaten und erzeugt Level (ohne Kristalle) + Lösung. */
export function assemble(spec: LevelSpec): { level: LevelJson; solution: BPart[]; fixed: BPart[]; shift: [number, number] } {
  const b = new Builder();
  spec.build(b);
  const [mx, mz] = spec.margin ?? [1, 1];
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity, maxY = 0, minY = Infinity;
  for (const p of b.parts) {
    for (const [x, y, z] of partCells(getPart(p.type), p)) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      maxY = Math.max(maxY, y); minY = Math.min(minY, y);
    }
  }
  if (minY < 0) throw new Error(`Level ${spec.id}: Teil unter Ebene 0`);
  const sx = mx - minX;
  const sz = mz - minZ;
  for (const p of b.parts) { p.x += sx; p.z += sz; }
  const fixed = b.parts.filter((p) => p.fixed);
  const solution = b.parts.filter((p) => !p.fixed);
  const inventory: Record<string, number> = {};
  for (const p of solution) inventory[p.type] = (inventory[p.type] ?? 0) + 1;
  for (const [t, n] of Object.entries(spec.extra ?? {})) inventory[t] = (inventory[t] ?? 0) + n;
  const level: LevelJson = {
    id: spec.id,
    name: spec.name,
    hint: spec.hint,
    grid: { w: maxX - minX + 1 + 2 * mx, d: maxZ - minZ + 1 + 2 * mz, h: maxY + 1 + (spec.headroom ?? 2) },
    parts: fixed.map((p) => ({ type: p.type, x: p.x, y: p.y, z: p.z, ...(p.rot ? { rot: p.rot } : {}), ...(Object.keys(p.props).length ? { props: p.props } : {}) })),
    inventory,
    par: solution.length + (spec.parSlack ?? 0),
    crystals: [],
  };
  return { level, solution, fixed, shift: [sx, sz] };
}
