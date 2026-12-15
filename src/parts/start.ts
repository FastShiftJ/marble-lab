import * as THREE from 'three';
import { box, boxMesh, line, makeFrames, trackColliders, trackMesh } from './track';
import { MARBLE_ORDER, MARBLES, isMarbleType } from '../physics/marbles';
import { TRACK_H, TRACK_T, TRACK_W, type PartDef } from './types';

// Leicht abschüssige Startrinne mit Rückwand.
const frames = makeFrames(line([-0.5, 0.07, 0], [0.5, 0, 0], 2));
const back = box([-0.5 + TRACK_T / 2, TRACK_H / 2 + 0.05, 0], [TRACK_T / 2, TRACK_H / 2 + 0.08, TRACK_W / 2 + TRACK_T]);

export const start: PartDef = {
  type: 'start',
  name: 'Start',
  description: 'Hier startet eine Murmel. Antippen wechselt den Murmeltyp.',
  icon: '<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  cells: [[0, 0, 0]],
  defaultProps: { marble: 'glass' },
  cycleProp: (p) => {
    const cur = isMarbleType(p.marble) ? p.marble : 'glass';
    return { ...p, marble: MARBLE_ORDER[(MARBLE_ORDER.indexOf(cur) + 1) % MARBLE_ORDER.length] };
  },
  propLabel: (p) => (isMarbleType(p.marble) ? MARBLES[p.marble].name : 'Glas'),
  buildVisual: (p, mats) => {
    const g = new THREE.Group();
    g.add(trackMesh(frames, {}, mats));
    g.add(boxMesh(back, mats.accent));
    const color = isMarbleType(p.marble) ? MARBLES[p.marble].color : '#7fd6ff';
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 10, 32), mats.glow(color, 2.5));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(-0.24, 0.072, 0);
    g.add(ring);
    return g;
  },
  buildPhysics: () => ({ colliders: [...trackColliders(frames), back], zones: [] }),
};
