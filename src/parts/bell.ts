import * as THREE from 'three';
import { line, makeFrames, trackMesh, trackPhysics } from './track';
import type { PartDef } from './types';

// Klangstab: Xylophon-Taste im Boden – spielt beim Überrollen einen Ton (C-Dur-Pentatonik).
const frames = makeFrames(line([-0.5, 0, 0], [0.5, 0, 0]));
const NOTES = ['C', 'D', 'E', 'G', 'A', 'C²', 'D²', 'E²'];
const note = (p: Record<string, string | number>) => ((Number(p.note) || 0) % 8 + 8) % 8;

export const bell: PartDef = {
  type: 'bell',
  name: 'Klangstab',
  description: 'Spielt einen Ton, wenn die Murmel darüber rollt. Antippen ändert die Tonhöhe.',
  icon: '<path d="M6 8h12M5 12h14M7 16h10"/><path d="M9 4v16M15 4v16"/>',
  cells: [[0, 0, 0]],
  defaultProps: { note: 0 },
  cycleProp: (p) => ({ ...p, note: (note(p) + 1) % 8 }),
  propLabel: (p) => `Ton ${NOTES[note(p)]}`,
  buildVisual: (p, mats) => {
    const g = new THREE.Group();
    g.add(trackMesh(frames, {}, mats));
    const n = note(p);
    const color = new THREE.Color().setHSL(n / 8, 0.85, 0.55);
    const keyMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.2, metalness: 0.5, roughness: 0.25 });
    const key = new THREE.Mesh(new THREE.BoxGeometry(0.14 - n * 0.008, 0.016, 0.56), keyMat);
    key.position.set(0, 0.006, 0);
    key.name = 'key';
    g.add(key);
    // Kleine Glocke am Mast
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), mats.metal);
    post.position.set(0, 0.2, -0.36);
    g.add(post);
    const bellMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.075, 0.09, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xffc53d, metalness: 1, roughness: 0.2, side: THREE.DoubleSide }));
    bellMesh.position.set(0, 0.36, -0.36);
    bellMesh.name = 'bell';
    g.add(bellMesh);
    return g;
  },
  buildPhysics: () => ({
    ...trackPhysics(frames),
    zones: [{ id: 'key', min: [-0.1, -0.02, -0.26], max: [0.1, 0.36, 0.26] }],
  }),
  initState: () => ({ flash: 0 }),
  onZone: (ctx) => {
    if (!ctx.entered) return;
    ctx.state.flash = 1;
    ctx.sim.emit({ type: 'bell', note: note(ctx.part.props), volume: Math.min(1, ctx.marble.speed() / 5), part: ctx.part.id });
  },
  animate: (obj, _p, time, state) => {
    const key = obj.getObjectByName('key') as THREE.Mesh | undefined;
    const b = obj.getObjectByName('bell');
    const f = state?.flash ?? 0;
    if (state) state.flash = f * 0.92;
    if (key) (key.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.2 + f * 5;
    if (b) b.rotation.z = Math.sin(time * 30) * 0.3 * f;
  },
};
