import type { GridSize } from '../core/Stage';
import type { PartProps, Rot, Vec3 } from '../parts/types';

export interface LevelPart {
  type: string;
  x: number;
  y: number;
  z: number;
  rot?: Rot;
  props?: PartProps;
}

export interface LevelDef {
  id: number;
  name: string;
  hint: string;
  grid: GridSize;
  /** Fest eingebaute Teile (Start, Ziel, Hindernisse …). */
  parts: LevelPart[];
  /** Verfügbare Bauteile je Typ. */
  inventory: Record<string, number>;
  /** Für den zweiten Stern höchstens so viele eigene Teile verwenden. */
  par: number;
  /** Kristall-Positionen (x, Ebene, z). */
  crystals: Vec3[];
}
