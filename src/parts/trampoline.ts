import * as THREE from 'three';
import { box } from './track';
import type { PartDef } from './types';

// Trampolin: katapultiert Murmeln nach oben, die horizontale Geschwindigkeit bleibt erhalten.
const LAUNCH = 6.4;

export const trampoline: PartDef = {
  type: 'trampoline',
  name: 'Trampolin',
  description: 'Schleudert die Murmel hoch in die Luft.',
  icon: '<path d="M4 14c4 3 12 3 16 0"/><path d="M5 14v5M19 14v5M12 3v7M9 6l3-3 3 3"/>',
  cells: [[0, 0, 0]],
  buildVisual: (_p, mats) => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.04, 10, 40), mats.accent);
    frame.rotation.x = Math.PI / 2;
    frame.position.y = -0.01;
    g.add(frame);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.39, 40), mats.rubber);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.001;
    pad.name = 'pad';
    g.add(pad);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.23, 40), mats.glowOrange);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    ring.name = 'ring';
    g.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), mats.dark);
      leg.position.set(Math.cos(a) * 0.4, -0.07, Math.sin(a) * 0.4);
      g.add(leg);
    }
    return g;
  },
  buildPhysics: () => ({
    colliders: [box([0, -0.03, 0], [0.45, 0.03, 0.45], { friction: 0.5, restitution: 0.5 })],
    zones: [{ id: 'pad', min: [-0.44, 0, -0.44], max: [0.44, 0.24, 0.44] }],
  }),
  initState: () => ({ hit: -10 }),
  onZone: (ctx) => {
    if (ctx.marble.cooldown.tramp) return;
    const launch = LAUNCH * ctx.marble.bounce;
    // bereits nach oben unterwegs (z. B. Gummi, das selbst abprallt) → nicht doppelt anstoßen
    if (ctx.localVel.y > launch * 0.7) return;
    const v = ctx.localVel.clone();
    v.y = launch;
    ctx.setLocalVel(v);
    ctx.marble.cooldown.tramp = 0.3;
    ctx.state.hit = ctx.sim.time;
    ctx.state.flash = 1;
    ctx.sim.emit({ type: 'bounce', part: ctx.part.id, volume: 0.8 });
  },
  animate: (obj, _p, _t, state) => {
    const pad = obj.getObjectByName('pad');
    if (!pad || !state) return;
    state.flash = (state.flash ?? 0) * 0.9;
    pad.position.y = 0.001 - (state.flash ?? 0) * 0.06;
    const ring = obj.getObjectByName('ring');
    if (ring) ring.position.y = pad.position.y + 0.003;
  },
};
