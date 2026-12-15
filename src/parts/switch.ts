import * as THREE from 'three';
import { box, boxMesh, rotBox } from './track';
import { TRACK_H, TRACK_T, type BoxSpec, type PartDef } from './types';

// Weiche: Eintritt −X. Zustand 0 → geradeaus (+X), Zustand 1 → abbiegen (+Z).
const H = TRACK_H;
const T = TRACK_T;
const hy = (H + T) / 2;
const cy = (H - T) / 2;
const W = 0.25; // halbe Innenbreite
const wall = (x: number, z: number, hx: number, hz: number): BoxSpec => box([x, cy, z], [hx, hy, hz], { friction: 0.2, restitution: 0.2 });

const fixed: BoxSpec[] = [
  box([0, -T / 2, 0], [0.5, T / 2, 0.5]),
  wall(0, -(W + T / 2), 0.5, T / 2), // durchgehende Außenwand
  wall(-0.5 + (0.5 - W) / 2, W + T / 2, (0.5 - W) / 2, T / 2), // Einlauf-Innenwand
  wall(-(W + T / 2), 0.5 - (0.5 - W) / 2, T / 2, (0.5 - W) / 2), // Abzweig-Innenwand
  wall(0.5 - (0.5 - W) / 2, W + T / 2, (0.5 - W) / 2, T / 2), // Eckpfosten
  wall(W + T / 2, 0.5 - (0.5 - W) / 2, T / 2, (0.5 - W) / 2),
];

// Klappe geradeaus: schließt den Abzweig
const gateStraight: BoxSpec[] = [{ ...wall(0, W + 0.01, W + 0.02, 0.02), tag: 'straight' }];
// Klappe abbiegen: Bogen wie die Außenwand einer Kurve (Mittelpunkt −0.5/0.5, Radius 0.8)
const gateTurn: BoxSpec[] = [];
{
  const n = 7;
  const r = 0.5 + W + 0.03;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * (Math.PI / 2);
    const a1 = ((i + 1) / n) * (Math.PI / 2);
    const p0 = new THREE.Vector2(-0.5 + r * Math.sin(a0), 0.5 - r * Math.cos(a0));
    const p1 = new THREE.Vector2(-0.5 + r * Math.sin(a1), 0.5 - r * Math.cos(a1));
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const len = p0.distanceTo(p1);
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    gateTurn.push({ ...rotBox([mid.x, cy, mid.y], [len / 2 + 0.01, hy, 0.02], [0, 1, 0], -ang, { friction: 0.2, restitution: 0.2 }), tag: 'turn' });
  }
}

export const switchPart: PartDef = {
  type: 'switch',
  name: 'Weiche',
  description: 'Geradeaus oder abbiegen. Antippen schaltet um – auch während die Murmel rollt.',
  icon: '<path d="M3 12h8c4 0 6-2 6-7M11 12h10"/><circle cx="11" cy="12" r="1.5" fill="currentColor"/>',
  cells: [[0, 0, 0]],
  defaultProps: { state: 0 },
  toggleable: true,
  cycleProp: (p) => ({ ...p, state: Number(p.state) === 1 ? 0 : 1 }),
  propLabel: (p) => (Number(p.state) === 1 ? 'abbiegen' : 'geradeaus'),
  buildVisual: (p, mats) => {
    const g = new THREE.Group();
    const floor = boxMesh(fixed[0], mats.floor);
    g.add(floor);
    for (const b of fixed.slice(1)) g.add(boxMesh(b, mats.rail));
    const turn = Number(p.state) === 1;
    for (const b of turn ? gateTurn : gateStraight) g.add(boxMesh(b, mats.accent));
    // Richtungspfeil
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 3), mats.glowOrange);
    arrow.rotation.z = -Math.PI / 2;
    arrow.position.set(turn ? -0.05 : 0.2, 0.012, turn ? 0.2 : 0);
    if (turn) arrow.rotation.set(Math.PI / 2, 0, 0);
    arrow.scale.set(1, 1, 0.25);
    g.add(arrow);
    return g;
  },
  buildPhysics: () => ({ colliders: [...fixed, ...gateStraight, ...gateTurn], zones: [] }),
  initState: (part, sim) => {
    const turn = Number(part.props.state) === 1;
    sim.setTagEnabled(part, 'straight', !turn);
    sim.setTagEnabled(part, 'turn', turn);
    return { state: turn ? 1 : 0 };
  },
};
