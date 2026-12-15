import * as THREE from 'three';
import { box, rotBox } from './track';
import type { BoxSpec, PartDef } from './types';

const R = 0.44;
const WALL_H = 0.36;
const SEG = 12;
const GAP = 0.62; // halber Öffnungswinkel zur −X-Seite (rad)

function walls(): BoxSpec[] {
  const out: BoxSpec[] = [];
  const segLen = 2 * R * Math.tan(Math.PI / SEG) + 0.02;
  for (let i = 0; i < SEG; i++) {
    const a = (i / SEG) * Math.PI * 2;
    // Winkel zur −X-Achse
    const toNegX = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)));
    if (toNegX < GAP) continue;
    const x = Math.cos(a) * (R + 0.025);
    const z = Math.sin(a) * (R + 0.025);
    out.push(rotBox([x, WALL_H / 2 - 0.03, z], [0.025, WALL_H / 2 + 0.03, segLen / 2], [0, 1, 0], -a, { friction: 0.3, restitution: 0.05 }));
  }
  return out;
}

const floor = box([0, -0.03, 0], [0.5, 0.03, 0.5], { friction: 1, restitution: 0 });
// Auflaufschräge: von außen sanft, von innen eine kleine Kante, die langsame Murmeln im Becher hält
const LIP_ANGLE = 0.32;
const lip = rotBox([-0.43, -0.004, 0], [0.075, 0.02, 0.3], [0, 0, 1], LIP_ANGLE, { friction: 0.6 });
const wallSpecs = walls();

export const goal: PartDef = {
  type: 'goal',
  name: 'Ziel-Becher',
  description: 'Fängt die Murmel auf. Ziel erreicht!',
  icon: '<path d="M5 6h14l-2 13H7z"/><path d="M9 10h6"/>',
  cells: [[0, 0, 0]],
  buildVisual: (_p, mats) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 40), mats.rail);
    base.position.y = -0.03;
    base.receiveShadow = base.castShadow = true;
    g.add(base);
    const thetaStart = (3 * Math.PI) / 2 + GAP;
    const thetaLen = Math.PI * 2 - 2 * GAP;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.025, R + 0.025, WALL_H, 40, 1, true, thetaStart, thetaLen), mats.accent.clone());
    (cup.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    cup.position.y = WALL_H / 2;
    cup.castShadow = cup.receiveShadow = true;
    g.add(cup);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.025, 0.018, 8, 48, thetaLen), mats.glow(0xffb070, 3));
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = Math.PI / 2 - thetaStart - thetaLen;
    rim.position.y = WALL_H;
    g.add(rim);
    const lipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.6), mats.rail);
    lipMesh.position.set(...lip.pos);
    lipMesh.quaternion.set(...lip.quat);
    g.add(lipMesh);
    // Fähnchen
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8), mats.metal);
    pole.position.set(0.3, WALL_H + 0.3, 0.3);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), mats.glowOrange);
    (flag.material as THREE.Material).side = THREE.DoubleSide;
    flag.position.set(0.3 - 0.11, WALL_H + 0.52, 0.3);
    flag.name = 'flag';
    g.add(flag);
    return g;
  },
  buildPhysics: () => ({
    colliders: [floor, lip, ...wallSpecs],
    zones: [{ id: 'cup', min: [-0.34, -0.05, -0.42], max: [0.45, 0.42, 0.42] }],
  }),
  onZone: (ctx) => {
    ctx.sim.markGoal(ctx.marble, ctx.part);
  },
  animate: (obj, _p, time) => {
    const flag = obj.getObjectByName('flag');
    if (flag) flag.rotation.y = Math.sin(time * 3) * 0.25;
  },
};
