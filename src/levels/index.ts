import type { LevelDef } from './types';

const modules = import.meta.glob<{ default: LevelDef }>('./level*.json', { eager: true });

/** Alle Level, sortiert nach ID. */
export const LEVELS: LevelDef[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.id - b.id);

export function getLevel(id: number): LevelDef | undefined {
  return LEVELS.find((l) => l.id === id);
}
