import type { Object3D, Vector3 } from 'three';
import type { Materials } from './materials';

/** Horizontale Zellgröße in Welteinheiten. */
export const CELL = 1;
/** Höhe einer Bau-Ebene in Welteinheiten. */
export const LEVEL_H = 0.5;
/** Murmelradius. */
export const MARBLE_R = 0.15;

/** Rinnen-Profil (Innenbreite, Wandhöhe, Materialstärke). */
export const TRACK_W = 0.5;
export const TRACK_H = 0.2;
export const TRACK_T = 0.05;

export type Rot = 0 | 1 | 2 | 3;
export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];
export type PartProps = Record<string, string | number>;

export interface PartInstance {
  id: number;
  type: string;
  x: number;
  /** Ebene (nicht Welthöhe). */
  y: number;
  z: number;
  rot: Rot;
  props: PartProps;
  locked?: boolean;
}

export interface BoxSpec {
  pos: Vec3;
  half: Vec3;
  quat: Quat;
  friction?: number;
  restitution?: number;
  /** Collider mit Tag lassen sich zur Laufzeit an-/abschalten (z. B. Weiche). */
  tag?: string;
}

/** Lokale Achsen-ausgerichtete Box, in der ein Bauteil Verhalten auf Murmeln ausübt. */
export interface ZoneSpec {
  id: string;
  min: Vec3;
  max: Vec3;
}

/**
 * Flacher Boden-Kollisionsstreifen (wenige Dreiecke) für gekrümmte Bahnen. Wird mit
 * FIX_INTERNAL_EDGES angelegt, damit die Murmel an Segmentnähten nicht ausgebremst wird.
 */
export interface StripSpec {
  verts: number[];
  indices: number[];
  friction?: number;
  restitution?: number;
}

export interface PhysicsSpec {
  colliders: BoxSpec[];
  strips?: StripSpec[];
  zones: ZoneSpec[];
}

/** Laufzeit-Schnittstelle, die ein Bauteil in seinem Zonen-Verhalten nutzt. */
export interface ZoneContext {
  zone: string;
  part: PartInstance;
  /** true im ersten Schritt, in dem die Murmel die Zone betritt. */
  entered: boolean;
  /** Position/Geschwindigkeit der Murmel im lokalen Koordinatensystem des Teils (bereits um Rotation bereinigt, relativ zum Anker). */
  localPos: Vector3;
  localVel: Vector3;
  /** Setzt die Geschwindigkeit; mit roll=true auch den passenden Rolldrall (kein Rutschen). */
  setLocalVel(v: Vector3, roll?: boolean): void;
  setLocalPos(p: Vector3): void;
  marble: MarbleHandle;
  dt: number;
  sim: SimApi;
  state: Record<string, number>;
}

export interface MarbleHandle {
  id: number;
  type: string;
  boost: number;
  bounce: number;
  mass: number;
  cooldown: Record<string, number>;
  speed(): number;
}

export interface SimApi {
  emit(ev: SimEvent): void;
  time: number;
  /** Teleport: Murmel an Weltposition mit Weltgeschwindigkeit versetzen. */
  teleport(m: MarbleHandle, worldPos: Vector3, worldVel: Vector3): void;
  partsOfType(type: string): PartInstance[];
  toWorld(part: PartInstance, local: Vector3): Vector3;
  dirToWorld(part: PartInstance, local: Vector3): Vector3;
  setTagEnabled(part: PartInstance, tag: string, enabled: boolean): void;
  markGoal(m: MarbleHandle, part: PartInstance): void;
}

export type SimEvent =
  | { type: 'goal'; marble: number; part: number }
  | { type: 'bell'; note: number; volume: number; part: number }
  | { type: 'boost'; part: number; volume: number }
  | { type: 'teleport'; from: number; to: number }
  | { type: 'bounce'; part: number; volume: number }
  | { type: 'switch'; part: number }
  | { type: 'crystal'; index: number; marble: number }
  | { type: 'impact'; volume: number; marble: number }
  | { type: 'fail'; marble: number; reason: 'fell' | 'stuck' };

export interface PartDef {
  type: string;
  name: string;
  description: string;
  /** SVG-Pfad-Inhalt (viewBox 0 0 24 24, stroke). */
  icon: string;
  /** Belegte Zellen relativ zum Anker (x, Ebene, z). */
  cells: Vec3[];
  defaultProps?: PartProps;
  /** Antippen/Taste T: Eigenschaft weiterschalten (Weiche, Kanal, Ton …). */
  cycleProp?(props: PartProps): PartProps;
  propLabel?(props: PartProps): string;
  /** Darf auch bei fest eingebauten Teilen und während der Simulation umgeschaltet werden. */
  toggleable?: boolean;
  buildVisual(props: PartProps, mats: Materials): Object3D;
  buildPhysics(props: PartProps): PhysicsSpec;
  /** Wird jeden Physikschritt aufgerufen, solange eine Murmel in einer Zone ist. */
  onZone?(ctx: ZoneContext): void;
  /** Initialer Laufzeitzustand bei Simulationsstart. */
  initState?(part: PartInstance, sim: SimApi): Record<string, number>;
  /** Visuelle Animation (Laufband, Leuchten …). */
  animate?(obj: Object3D, props: PartProps, time: number, state?: Record<string, number>): void;
}

export function rotateOffset(x: number, z: number, rot: Rot): [number, number] {
  switch (rot) {
    case 0: return [x, z];
    case 1: return [z, -x];
    case 2: return [-x, -z];
    case 3: return [-z, x];
  }
}

export function partCells(def: PartDef, p: Pick<PartInstance, 'x' | 'y' | 'z' | 'rot'>): Vec3[] {
  return def.cells.map(([cx, cy, cz]) => {
    const [rx, rz] = rotateOffset(cx, cz, p.rot);
    return [p.x + rx, p.y + cy, p.z + rz] as Vec3;
  });
}

export function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}
