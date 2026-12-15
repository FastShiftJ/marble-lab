import * as THREE from 'three';
import { line, makeFrames, trackMesh, trackPhysics } from './track';
import { MARBLE_R, type PartDef } from './types';

// Teleporter: Murmel betritt das Portal und erscheint am Partner (gleiche Farbe) wieder – in dessen Pfeilrichtung.
const frames = makeFrames(line([-0.5, 0, 0], [0.5, 0, 0]));
export const TP_COLORS = [0x46e6ff, 0xff4fd8, 0x9dff4a, 0xb08bff];
const TP_NAMES = ['Cyan', 'Magenta', 'Grün', 'Violett'];

const ch = (p: Record<string, string | number>) => ((Number(p.channel) || 0) % 4 + 4) % 4;

export const teleporter: PartDef = {
  type: 'teleporter',
  name: 'Teleporter',
  description: 'Paarweise: gleiche Farbe = verbunden. Antippen wechselt die Farbe.',
  icon: '<ellipse cx="12" cy="12" rx="5" ry="8"/><path d="M2 12h4M18 12h4"/>',
  cells: [[0, 0, 0]],
  defaultProps: { channel: 0 },
  cycleProp: (p) => ({ ...p, channel: (ch(p) + 1) % 4 }),
  propLabel: (p) => TP_NAMES[ch(p)],
  buildVisual: (p, mats) => {
    const g = new THREE.Group();
    const color = TP_COLORS[ch(p)];
    g.add(trackMesh(frames, { floorMat: 2 }, mats, mats.dark));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 12, 48), mats.glow(color, 6));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(0.05, 0.24, 0);
    g.add(ring);
    const discMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, opacity: 0.35,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.28, 40), discMat);
    disc.rotation.y = Math.PI / 2;
    disc.position.copy(ring.position);
    disc.name = 'disc';
    g.add(disc);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.05), mats.dark);
      post.position.set(0.05, 0.1, s * 0.33);
      g.add(post);
    }
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 3), mats.glow(color, 3));
    arrow.rotation.z = -Math.PI / 2;
    arrow.scale.set(1, 1, 0.3);
    arrow.position.set(0.36, 0.01, 0);
    g.add(arrow);
    return g;
  },
  buildPhysics: () => ({
    ...trackPhysics(frames),
    zones: [{ id: 'portal', min: [-0.12, -0.02, -0.26], max: [0.2, 0.5, 0.26] }],
  }),
  onZone: (ctx) => {
    if (!ctx.entered || ctx.marble.cooldown.tp) return;
    const mine = ch(ctx.part.props);
    const partner = ctx.sim.partsOfType('teleporter').find((p) => p.id !== ctx.part.id && ch(p.props) === mine);
    if (!partner) return;
    const speed = Math.max(1.8, ctx.localVel.length());
    const pos = ctx.sim.toWorld(partner, new THREE.Vector3(0.34, MARBLE_R + 0.01, 0));
    const vel = ctx.sim.dirToWorld(partner, new THREE.Vector3(speed, 0, 0));
    ctx.sim.teleport(ctx.marble, pos, vel);
    ctx.marble.cooldown.tp = 0.35;
    ctx.sim.emit({ type: 'teleport', from: ctx.part.id, to: partner.id });
  },
  animate: (obj, _p, time) => {
    const disc = obj.getObjectByName('disc') as THREE.Mesh | undefined;
    if (disc) {
      (disc.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.sin(time * 4) * 0.1;
      disc.scale.setScalar(0.92 + Math.sin(time * 3) * 0.05);
    }
  },
};
