import { bell } from './bell';
import { booster } from './booster';
import { conveyor } from './conveyor';
import { curve } from './curve';
import { funnel } from './funnel';
import { goal } from './goal';
import { loop } from './loop';
import { ramp } from './ramp';
import { slope } from './slope';
import { spiral } from './spiral';
import { start } from './start';
import { straight } from './straight';
import { switchPart } from './switch';
import { teleporter } from './teleporter';
import { trampoline } from './trampoline';
import type { PartDef } from './types';

/** Reihenfolge = Reihenfolge in der Bauleiste (Tasten 1–0 für die ersten zehn). */
export const PART_LIST: PartDef[] = [
  start, straight, curve, slope, ramp, booster, switchPart, spiral, loop, goal,
  funnel, conveyor, trampoline, teleporter, bell,
];

const map = new Map(PART_LIST.map((p) => [p.type, p]));

export function getPart(type: string): PartDef {
  const p = map.get(type);
  if (!p) throw new Error(`Unbekanntes Bauteil: ${type}`);
  return p;
}

export function hasPart(type: string): boolean {
  return map.has(type);
}
