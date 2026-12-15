import * as THREE from 'three';
import type { Stage } from '../core/Stage';
import { createMarbleMesh } from '../core/MarbleView';
import { TrackView } from '../core/TrackView';
import { Track } from '../model/Track';
import type { PartInstance } from '../parts/types';
import { Simulation } from '../physics/Simulation';
import { DEMO_TRACK } from './demoTrack';

/** Hintergrund-Bahn im Hauptmenü: Murmeln rollen in Dauerschleife. */
export class MenuDemo {
  private track: Track;
  private view: TrackView;
  private sim: Simulation | null = null;
  private objs: THREE.Object3D[] = [];
  private restartIn = 0.5;

  constructor(private stage: Stage) {
    const grid = { w: 12, d: 12, h: 16 };
    stage.setGrid(grid);
    stage.setLevel(0);
    this.track = new Track(grid);
    this.track.load(DEMO_TRACK.map((p, i) => ({ ...p, id: i + 1 })) as PartInstance[]);
    this.view = new TrackView(this.track, stage.root);
    this.view.setHelpersVisible(false);
  }

  private restart(): void {
    this.clearSim();
    this.sim = new Simulation(this.track.parts);
    for (const m of this.sim.marbles) {
      const o = createMarbleMesh(m.type);
      o.position.copy(m.curP);
      this.stage.scene.add(o);
      this.objs.push(o);
    }
    for (const p of this.track.parts) {
      const st = this.sim.getState(p.id);
      if (st) this.view.states.set(p.id, st);
    }
  }

  private clearSim(): void {
    this.sim?.dispose();
    this.sim = null;
    for (const o of this.objs) this.stage.scene.remove(o);
    this.objs = [];
    this.view.states.clear();
  }

  fixedUpdate(): void {
    if (!this.sim) {
      this.restartIn -= 1 / 60;
      if (this.restartIn <= 0) this.restart();
      return;
    }
    this.sim.step();
    this.sim.takeEvents();
    if (this.sim.allSettled || this.sim.time > 40) {
      this.clearSim();
      this.restartIn = 0.8;
    }
  }

  frame(alpha: number, time: number): void {
    if (this.sim) {
      this.sim.marbles.forEach((m, i) => {
        this.objs[i].position.lerpVectors(m.prevP, m.curP, alpha);
        this.objs[i].quaternion.slerpQuaternions(m.prevQ, m.curQ, alpha);
        this.objs[i].visible = !m.failed;
      });
    }
    this.view.animate(time);
  }

  dispose(): void {
    this.clearSim();
    this.stage.root.remove(this.view.group);
  }
}
