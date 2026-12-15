import RAPIER from '@dimforge/rapier3d-compat';
import { CameraRig } from './core/CameraRig';
import { Loop } from './core/Loop';
import { createMarbleMesh } from './core/MarbleView';
import { Renderer } from './core/Renderer';
import { Stage } from './core/Stage';
import { getMaterials } from './parts/materials';
import { getPart } from './parts/registry';
import type { PartInstance } from './parts/types';
import { Simulation, partQuat, partWorldPos } from './physics/Simulation';

await RAPIER.init();
const host = document.getElementById('stage')!;
host.style.cssText = 'position:fixed;inset:0';
const rig = new CameraRig();
const stage = new Stage();
const renderer = new Renderer(host, stage.scene, rig.camera);
stage.initEnvironment(renderer.gl);
rig.attach(renderer.canvas);
stage.setGrid({ w: 10, d: 6, h: 8 });
rig.frame(stage.center, 10, true);

let id = 1;
const P = (type: string, x: number, y: number, z: number, rot = 0): PartInstance => ({ id: id++, type, x, y, z, rot: rot as 0, props: {} });
const parts = [P('start', 0, 2, 2), P('straight', 1, 2, 2), P('slope', 2, 2, 2), P('straight', 3, 1, 2), P('curve', 4, 1, 2), P('slope', 4, 1, 3, 3), P('goal', 4, 0, 4, 3)];
const mats = getMaterials();
for (const p of parts) {
  const o = getPart(p.type).buildVisual(p.props, mats);
  o.position.copy(partWorldPos(p));
  o.quaternion.copy(partQuat(p.rot));
  stage.root.add(o);
}
let sim = new Simulation(parts);
let meshes = sim.marbles.map((m) => { const o = createMarbleMesh(m.type); stage.scene.add(o); return o; });
const loop = new Loop(() => {
  sim.step();
  sim.takeEvents();
  if (sim.allSettled && sim.time > 1) {
    sim.dispose();
    meshes.forEach((o) => stage.scene.remove(o));
    sim = new Simulation(parts);
    meshes = sim.marbles.map((m) => { const o = createMarbleMesh(m.type); stage.scene.add(o); return o; });
  }
}, (dt, a) => {
  sim.marbles.forEach((m, i) => {
    meshes[i].position.lerpVectors(m.prevP, m.curP, a);
    meshes[i].quaternion.slerpQuaternions(m.prevQ, m.curQ, a);
  });
  rig.update(dt);
  renderer.render(dt);
});
loop.start();
(window as unknown as { __ready: boolean }).__ready = true;
