import { curve } from './curve';
import { goal } from './goal';
import { slope } from './slope';
import { start } from './start';
import { straight } from './straight';
import type { PartDef } from './types';

/** Reihenfolge = Reihenfolge in der Bauleiste. */
export const PART_LIST: PartDef[] = [start, straight, curve, slope, goal];

const map = new Map(PART_LIST.map((p) => [p.type, p]));

export function getPart(type: string): PartDef {
  const p = map.get(type);
  if (!p) throw new Error(`Unbekanntes Bauteil: ${type}`);
  return p;
}

export function hasPart(type: string): boolean {
  return map.has(type);
}
