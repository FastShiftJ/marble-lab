import type { GridSize } from '../core/Stage';
import { getPart, hasPart } from '../parts/registry';
import { cellKey, partCells, type PartInstance, type PartProps, type Rot } from '../parts/types';

export type PlaceCheck = { ok: true } | { ok: false; reason: 'bounds' | 'occupied' };

/** Bahnmodell: Liste der Bauteile plus Belegungsraster. */
export class Track {
  parts: PartInstance[] = [];
  private occ = new Map<string, number>();
  private nextId = 1;
  private listeners: (() => void)[] = [];

  constructor(public grid: GridSize) {}

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  private changed(): void {
    this.rebuildOcc();
    for (const fn of this.listeners) fn();
  }

  private rebuildOcc(): void {
    this.occ.clear();
    for (const p of this.parts) {
      for (const [x, y, z] of partCells(getPart(p.type), p)) this.occ.set(cellKey(x, y, z), p.id);
    }
  }

  get(id: number): PartInstance | undefined {
    return this.parts.find((p) => p.id === id);
  }

  partAtCell(x: number, y: number, z: number): PartInstance | undefined {
    const id = this.occ.get(cellKey(x, y, z));
    return id === undefined ? undefined : this.get(id);
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && z >= 0 && y >= 0 && x < this.grid.w && z < this.grid.d && y < this.grid.h;
  }

  check(type: string, x: number, y: number, z: number, rot: Rot, ignoreId?: number): PlaceCheck {
    const def = getPart(type);
    for (const [cx, cy, cz] of partCells(def, { x, y, z, rot })) {
      if (!this.inBounds(cx, cy, cz)) return { ok: false, reason: 'bounds' };
      const o = this.occ.get(cellKey(cx, cy, cz));
      if (o !== undefined && o !== ignoreId) return { ok: false, reason: 'occupied' };
    }
    return { ok: true };
  }

  add(type: string, x: number, y: number, z: number, rot: Rot, props?: PartProps, locked = false): PartInstance {
    const def = getPart(type);
    const p: PartInstance = { id: this.nextId++, type, x, y, z, rot, props: { ...(def.defaultProps ?? {}), ...(props ?? {}) } };
    if (locked) p.locked = true;
    this.parts.push(p);
    this.changed();
    return p;
  }

  remove(id: number): void {
    this.parts = this.parts.filter((p) => p.id !== id);
    this.changed();
  }

  update(id: number, patch: Partial<Omit<PartInstance, 'id'>>): void {
    const p = this.get(id);
    if (!p) return;
    Object.assign(p, patch);
    this.changed();
  }

  clear(keepLocked = true): void {
    this.parts = keepLocked ? this.parts.filter((p) => p.locked) : [];
    this.changed();
  }

  countByType(includeLocked = false): Record<string, number> {
    const out: Record<string, number> = {};
    for (const p of this.parts) {
      if (p.locked && !includeLocked) continue;
      out[p.type] = (out[p.type] ?? 0) + 1;
    }
    return out;
  }

  get placedCount(): number {
    return this.parts.filter((p) => !p.locked).length;
  }

  snapshot(): string {
    return JSON.stringify(this.parts);
  }

  restore(snap: string): void {
    const parts = JSON.parse(snap) as PartInstance[];
    this.load(parts);
  }

  /** Lädt Teile (ungültige Typen werden verworfen), IDs bleiben erhalten. */
  load(parts: PartInstance[]): void {
    this.parts = parts.filter((p) => hasPart(p.type)).map((p) => ({ ...p, props: { ...p.props } }));
    this.nextId = Math.max(0, ...this.parts.map((p) => p.id)) + 1;
    this.changed();
  }
}
