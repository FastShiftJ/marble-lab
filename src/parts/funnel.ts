import * as THREE from 'three';
import { quatFromBasis } from './track';
import type { BoxSpec, PartDef } from './types';

// Trichter: fängt Murmeln von oben (Zulauf eine Ebene höher) und lässt sie in die Zelle darunter fallen.
const R_TOP = 0.48;
const R_BOT = 0.2;
const H = 0.5;
const SEG = 16;
const T = 0.025;

function cone(): BoxSpec[] {
  const out: BoxSpec[] = [];
  const dr = R_TOP - R_BOT;
  const len = Math.hypot(dr, H);
  const rMid = (R_TOP + R_BOT) / 2;
  const halfW = rMid * Math.tan(Math.PI / SEG) + 0.03;
  for (let i = 0; i < SEG; i++) {
    const a = (i / SEG) * Math.PI * 2;
    const radial = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const tang = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const d = radial.clone().multiplyScalar(dr).add(new THREE.Vector3(0, H, 0)).normalize();
    const n = new THREE.Vector3().crossVectors(tang, d).normalize();
    const mid = radial.clone().multiplyScalar(rMid).add(new THREE.Vector3(0, H / 2, 0)).addScaledVector(n, -T);
    out.push({ pos: mid.toArray() as BoxSpec['pos'], half: [len / 2 + 0.02, T, halfW + rMid * 0.05], quat: quatFromBasis(d, n, tang), friction: 0.3, restitution: 0.1 });
  }
  return out;
}
const colliders = cone();

export const funnel: PartDef = {
  type: 'funnel',
  name: 'Trichter',
  description: 'Fängt Murmeln von oben auf und lässt sie nach unten durch.',
  icon: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  cells: [[0, 0, 0]],
  buildVisual: (_p, mats) => {
    const g = new THREE.Group();
    const mat = mats.rail.clone();
    mat.side = THREE.DoubleSide;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(R_TOP, R_BOT, H, 40, 1, true), mat);
    c.position.y = H / 2;
    g.add(c);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R_TOP, 0.022, 8, 48), mats.accent);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = H;
    g.add(rim);
    const neck = new THREE.Mesh(new THREE.TorusGeometry(R_BOT + 0.01, 0.018, 8, 32), mats.metal);
    neck.rotation.x = Math.PI / 2;
    g.add(neck);
    return g;
  },
  buildPhysics: () => ({ colliders, zones: [] }),
};
