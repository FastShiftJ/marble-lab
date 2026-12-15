import type { Quality } from '../core/Renderer';
import type { PartInstance } from '../parts/types';

const PREFIX = 'marblelab.v1.';

export interface Settings {
  volume: number;
  quality: Quality;
  bloom: boolean;
  shadows: boolean;
  follow: boolean;
  showFps: boolean;
}

export interface LevelProgress {
  stars: number;
  goal: boolean;
  par: boolean;
  crystals: boolean;
  bestParts?: number;
}

export interface SandboxSlot {
  id: string;
  name: string;
  updated: number;
  parts: PartInstance[];
}

const DEFAULT_SETTINGS: Settings = { volume: 0.8, quality: 'auto', bloom: true, shadows: true, follow: false, showFps: false };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Speicher voll oder privat – Spiel läuft trotzdem weiter
  }
}

/** Persistenz in localStorage: Fortschritt, Einstellungen, Sandbox-Bahnen. */
export const Storage = {
  settings(): Settings {
    return { ...DEFAULT_SETTINGS, ...read<Partial<Settings>>('settings', {}) };
  },
  saveSettings(s: Settings): void {
    write('settings', s);
  },

  progress(): Record<number, LevelProgress> {
    return read<Record<number, LevelProgress>>('progress', {});
  },
  /** Speichert ein Ergebnis; behält jeweils das Beste. Gibt true zurück, wenn sich etwas verbessert hat. */
  saveResult(levelId: number, r: LevelProgress): boolean {
    const all = this.progress();
    const old = all[levelId];
    const merged: LevelProgress = old
      ? {
          stars: Math.max(old.stars, r.stars),
          goal: old.goal || r.goal,
          par: old.par || r.par,
          crystals: old.crystals || r.crystals,
          bestParts: Math.min(old.bestParts ?? Infinity, r.bestParts ?? Infinity),
        }
      : r;
    all[levelId] = merged;
    write('progress', all);
    return !old || merged.stars > old.stars;
  },
  totalStars(): number {
    return Object.values(this.progress()).reduce((a, p) => a + p.stars, 0);
  },
  resetProgress(): void {
    write('progress', {});
    localStorage.removeItem(PREFIX + 'puzzleDrafts');
  },

  /** Zwischenstand je Puzzle-Level (eigene Teile), damit man nach dem Verlassen weiterbauen kann. */
  puzzleDraft(levelId: number): PartInstance[] | null {
    return read<Record<number, PartInstance[]>>('puzzleDrafts', {})[levelId] ?? null;
  },
  savePuzzleDraft(levelId: number, parts: PartInstance[]): void {
    const all = read<Record<number, PartInstance[]>>('puzzleDrafts', {});
    all[levelId] = parts;
    write('puzzleDrafts', all);
  },

  slots(): SandboxSlot[] {
    return read<SandboxSlot[]>('slots', []).sort((a, b) => b.updated - a.updated);
  },
  saveSlot(slot: SandboxSlot): void {
    const all = read<SandboxSlot[]>('slots', []).filter((s) => s.id !== slot.id);
    all.push(slot);
    write('slots', all);
  },
  deleteSlot(id: string): void {
    write('slots', read<SandboxSlot[]>('slots', []).filter((s) => s.id !== id));
  },
  autosave(): PartInstance[] | null {
    return read<PartInstance[] | null>('autosave', null);
  },
  saveAutosave(parts: PartInstance[]): void {
    write('autosave', parts);
  },
};
